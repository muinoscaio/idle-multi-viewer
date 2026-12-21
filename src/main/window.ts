import * as fs from 'node:fs';
import * as path from 'node:path';
import { app, BaseWindow, Menu, screen, WebContentsView } from 'electron';
import { createDefaultConfig } from '../config/defaults';
import { loadConfig, saveConfig } from '../config/store';
import { detectInstallerGameId } from './installer-game';
import {
  CATALOG_TAB,
  LIVES_TAB,
  shortcutFromInput,
  tabForShortcut,
  type ShortcutKeyInput,
} from '../shared/shortcuts';
import {
  formatUniversalCrashNotice,
  formatUniversalGameNotification,
  shouldForwardUniversalAlert,
} from '../shared/discord-bridge';
import { detectSystemLanguage, localizeProfileLabel } from '../shared/i18n';
import { IPC_CHANNELS } from '../shared/ipc';
import type { ActiveSection, LivesConfig } from '../shared/lives';
import type { AppConfig, ViewerStateSnapshot } from '../shared/types';
import { startControlBridge } from './control-bridge';
import { ExtensionManager } from './extensions';
import { HunteraEcoManager } from './huntera-eco';
import { MisterFcEcoManager } from './misterfc-eco';
import { PokeIdleSummaryManager } from './pokeidle-summary';
import { shouldStartMinimized } from './startup';
import { TimerManager } from './timers';
import { registerIpc } from './ipc';
import { LiveDiscoveryService } from './live-discovery';
import { getDefaultLivesConfig, LiveManager } from './lives';
import { ResourceMonitor } from './metrics';
import { setAllowGameNotifications } from './sessions';
import { AppTray } from './tray';
import { AppUpdater } from './updater';
import { PanelManager } from './views';
import { L, setMessageLanguage } from '../shared/messages';

export function createMainWindow(): BaseWindow {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
  }
  const configPath = path.join(app.getPath('userData'), 'config.json');
  const hasExistingConfig = fs.existsSync(configPath);
  const initialConfig = hasExistingConfig ? loadConfig(configPath) : createDefaultConfig(detectInstallerGameId());
  if (!hasExistingConfig) {
    const language = detectSystemLanguage(app.getLocale());
    initialConfig.language = language;
    initialConfig.profiles = initialConfig.profiles.map((profile) => ({
      ...profile,
      label: localizeProfileLabel(profile.label, language),
    }));
  }
  setMessageLanguage(initialConfig.language);
  const windowBg = (theme?: 'dark' | 'light') => (theme === 'light' ? '#f2f5f9' : '#10141c');
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  const window = new BaseWindow({
    width: Math.min(1600, workArea.width),
    height: Math.min(960, workArea.height),
    minWidth: 900,
    minHeight: 600,
    title: 'Idle Multi-Viewer',
    // Electron reopens the window where it was: size, position and maximized or not.
    name: 'main',
    windowStatePersistence: true,
    backgroundColor: windowBg(initialConfig.theme),
    show: false,
  });
  const uiView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, '../preload/controls.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  const controls = uiView.webContents;
  const sizeControls = (bounds: { width: number; height: number } = window.getContentBounds()) => {
    uiView.setBounds({ x: 0, y: 0, width: bounds.width, height: bounds.height });
  };
  window.contentView.addChildView(uiView);
  sizeControls();

  let closing = false;
  let forceQuitting = false;
  let statePending = false;
  let activeSection: ActiveSection = 'games';

  const persistConfig = (config: AppConfig) => {
    const saved = saveConfig(configPath, config);
    setMessageLanguage(saved.language);
    if (!window.isDestroyed()) {
      window.setBackgroundColor(windowBg(saved.theme));
    }
    return saved;
  };
  const discovery = new LiveDiscoveryService();

  let panels!: PanelManager;
  let lives!: LiveManager;
  let updater!: AppUpdater;
  let extensions!: ExtensionManager;
  let hunteraEco!: HunteraEcoManager;
  let misterfcEco!: MisterFcEcoManager;
  let timers!: TimerManager;
  let tray!: AppTray;
  let metrics!: ResourceMonitor;

  const getSnapshot = (): ViewerStateSnapshot => ({
    ...panels.baseSnapshot,
    activeSection,
    lives: lives.snapshot,
    update: updater.snapshot,
    extensions: extensions.snapshot,
    hunteraEco: hunteraEco.snapshot,
    misterfcEco: misterfcEco.snapshot,
    pokeIdleSummary: pokeIdleSummary.snapshot,
    timers: timers.snapshot,
  });

  const emitState = () => {
    if (
      closing ||
      statePending ||
      !panels ||
      !lives ||
      !updater ||
      !extensions ||
      !hunteraEco ||
      !misterfcEco ||
      !timers
    ) {
      return;
    }
    statePending = true;
    queueMicrotask(() => {
      statePending = false;
      if (!closing && !controls.isDestroyed()) {
        controls.send(IPC_CHANNELS.onStateChanged, getSnapshot());
      }
    });
  };

  const setActiveSection = (section: ActiveSection) => {
    if (activeSection === section) return;
    // With no games the Catalog is the only way to add one, so it opens even when hidden.
    const onlyWayIn = section === 'catalog' && panels.currentConfig.games.length === 0;
    if (section !== 'games' && !onlyWayIn && panels.currentConfig.hiddenTabs?.includes(section)) return;
    activeSection = section;
    panels.setSectionActive(section === 'games');
    lives.setActive(section === 'lives');
    emitState();
  };

  const universalAlertCooldowns = new Map<string, number>();

  const pokeIdleSummary = new PokeIdleSummaryManager(
    () => panels.summaryActive && panels.currentConfig.activeGameId === 'pokeidle',
    () => emitState(),
  );

  /** Opens the tab a shortcut belongs to; the same keys work in games, streams and the hub's own bars. */
  const openTabByShortcut = (input: ShortcutKeyInput): boolean => {
    const shortcut = shortcutFromInput(input);
    if (!shortcut) return false;
    const tab = tabForShortcut(panels.baseSnapshot.tabShortcuts, shortcut);
    if (!tab) return false;
    if (tab === LIVES_TAB || tab === CATALOG_TAB) {
      setActiveSection(tab);
    } else {
      setActiveSection('games');
      if (tab !== panels.currentConfig.activeGameId) panels.switchGame(tab);
    }
    return true;
  };

  panels = new PanelManager(
    window,
    initialConfig,
    emitState,
    persistConfig,
    sizeControls,
    (gameId, wc, profileId) => {
      if (gameId === 'pokeidle') {
        discovery.observePokeIdleWebContents(wc);
        pokeIdleSummary.observe(profileId, wc);
      } else if (gameId === 'pokeaway' || gameId === 'pokeafk') {
        discovery.observePartners(gameId, wc);
      }
    },
    (input) => openTabByShortcut(input),
    // With the Streams tab off, the game opens its own stream window as a browser would.
    (gameId, channel, profileId) =>
      !panels.currentConfig.hiddenTabs?.includes('lives') &&
      lives.openChannelFromGame(gameId, channel, profileId),
    (kind, payload) => {
      if (!hunteraEco) return;
      const alertsCfg = hunteraEco.snapshot.alerts;
      if (!alertsCfg.discordWebhookEnabled) return;
      if (kind === 'crash' && !alertsCfg.universalCrashDiscord) return;
      if (kind === 'notification' && !alertsCfg.universalNotificationsDiscord) return;
      const now = Date.now();
      const cooldownMs = kind === 'crash' ? 120_000 : 60_000;
      const key =
        kind === 'crash'
          ? `crash:${payload.gameId}:${payload.profileId}`
          : `notif:${payload.gameId}:${payload.profileId}:${payload.title.toLowerCase()}`;
      if (!shouldForwardUniversalAlert(universalAlertCooldowns, key, now, cooldownMs)) {
        return;
      }
      const formatted =
        kind === 'crash'
          ? formatUniversalCrashNotice({
              gameName: payload.gameName,
              profileLabel: payload.profileLabel,
              reason: payload.title,
              autoRecovering: payload.autoRecovering === true,
            })
          : formatUniversalGameNotification({
              gameName: payload.gameName,
              profileLabel: payload.profileLabel,
              title: payload.title,
              body: payload.body,
            });
      void hunteraEco.sendExternalDiscordNotice(formatted.title, formatted.description);
    },
  );

  lives = new LiveManager(
    window,
    discovery,
    {
      getConfig: () => panels.currentConfig,
      getGameWebContents: (gameId) => panels.getGameWebContents(gameId),
    },
    emitState,
    (updater: (prev: LivesConfig) => LivesConfig) => {
      const current = panels.currentConfig;
      const nextLives = updater(current.lives ?? getDefaultLivesConfig());
      const saved = persistConfig({ ...current, lives: nextLives });
      panels.setConfig(saved);
      return saved;
    },
    () => panels.currentConfig,
    (input) => openTabByShortcut(input),
  );

  const syncTrayUpdateState = () => {
    if (!tray || !updater) return;
    const snap = updater.snapshot;
    const version =
      (snap.status === 'available' || snap.status === 'ready') && snap.latestVersion
        ? snap.latestVersion
        : null;
    tray.setUpdateAvailable(version);
  };

  updater = new AppUpdater(window, () => {
    syncTrayUpdateState();
    emitState();
  });
  updater.startAutoCheck();

  extensions = new ExtensionManager(
    window,
    () => panels.currentConfig.profiles,
    emitState,
  );
  void extensions.syncAllProfiles().catch(() => {});

  hunteraEco = new HunteraEcoManager(
    window,
    () => panels.currentConfig.profiles,
    emitState,
    (profileId) => {
      const hunteraGame = panels.currentConfig.games.find(
        (g) => g.id === 'huntera' || g.url.toLowerCase().includes('huntera.com.br'),
      );
      if (hunteraGame) {
        setActiveSection('games');
        panels.switchGame(hunteraGame.id);
        panels.setFocusedProfile(profileId);
      }
    },
    initialConfig.hunteraAlerts,
    (nextAlerts) => {
      setAllowGameNotifications(
        nextAlerts.discordWebhookEnabled && nextAlerts.universalNotificationsDiscord,
      );
      const saved = persistConfig({ ...panels.currentConfig, hunteraAlerts: nextAlerts });
      panels.setConfig(saved);
    },
  );
  setAllowGameNotifications(
    hunteraEco.snapshot.alerts.discordWebhookEnabled &&
      hunteraEco.snapshot.alerts.universalNotificationsDiscord,
  );

  misterfcEco = new MisterFcEcoManager(
    window,
    () => panels.currentConfig.profiles,
    emitState,
    (profileId) => {
      const mfcGame = panels.currentConfig.games.find(
        (g) => g.id === 'misterfc' || g.url.toLowerCase().includes('misterfc.io'),
      );
      if (mfcGame) {
        setActiveSection('games');
        panels.switchGame(mfcGame.id);
        panels.setFocusedProfile(profileId);
      }
    },
    (title, description) => hunteraEco.sendExternalDiscordNotice(title, description),
  );

  const requestFullQuit = () => {
    forceQuitting = true;
    if (!window.isDestroyed()) {
      window.close();
    } else {
      app.quit();
    }
  };
  app.on('before-quit', () => {
    forceQuitting = true;
  });

  tray = new AppTray(window, {
    getLanguage: () => panels.currentConfig.language ?? 'pt-BR',
    isGlobalMuted: () => panels.currentConfig.globalMuted,
    onToggleGlobalMute: () => {
      panels.toggleGlobalMute(persistConfig);
      tray.refreshMenu();
    },
    onHibernateInactive: () => panels.hibernateInactiveGames(),
    onCheckUpdates: () => {
      void updater.checkForUpdates(true);
    },
    onInstallUpdate: () => {
      void updater.installUpdate();
    },
    onQuit: requestFullQuit,
  });
  syncTrayUpdateState();

  metrics = new ResourceMonitor(
    window,
    app.getPath('userData'),
    (snapshot) => {
      if (!closing && !controls.isDestroyed()) {
        controls.send(IPC_CHANNELS.onMetricsChanged, snapshot);
      }
    },
    {
      getPanelProcessIds: () => panels.getPanelProcessIds(),
      getLiveProcessIds: () => lives.getLiveProcessIds(),
    },
  );
  metrics.start();

  timers = new TimerManager(
    window,
    initialConfig.timers,
    (nextTimers) => {
      const saved = persistConfig({ ...panels.currentConfig, timers: nextTimers });
      panels.setConfig(saved);
    },
    emitState,
    (gameId) => {
      if (panels.currentConfig.games.some((g) => g.id === gameId)) {
        setActiveSection('games');
        panels.switchGame(gameId);
      }
    },
    (title, description) => hunteraEco.sendExternalDiscordNotice(title, description),
    (gameId) => panels.currentConfig.games.find((g) => g.id === gameId)?.name,
  );

  // A hub with no games opens on the Catalog, so the first thing seen is where to pick one.
  if (panels.currentConfig.games.length === 0) setActiveSection('catalog');

  const unregisterIpc = registerIpc(
    controls,
    panels,
    lives,
    updater,
    extensions,
    hunteraEco,
    misterfcEco,
    timers,
    tray,
    metrics,
    getSnapshot,
    setActiveSection,
    persistConfig,
  );

  const stopControlBridge = startControlBridge(panels, app.getPath('userData'), () => ({
    huntera: hunteraEco.snapshot.profiles,
    misterfc: misterfcEco.snapshot.profiles,
    pokeidle: pokeIdleSummary.snapshot.profiles,
  }));
  app.once('before-quit', stopControlBridge);

  controls.setWindowOpenHandler(() => ({ action: 'deny' }));
  controls.on('will-frame-navigate', (event) => event.preventDefault());
  controls.on('will-redirect', (event) => event.preventDefault());
  controls.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      if (!window.isDestroyed()) {
        window.setFullScreen(!window.isFullScreen());
      }
    } else if (
      (input.control || input.meta) &&
      input.shift &&
      input.key.toLowerCase() === 'i'
    ) {
      event.preventDefault();
      controls.toggleDevTools();
    }
  });
  const relayoutTimers = new Set<ReturnType<typeof setTimeout>>();
  const clearRelayoutTimers = () => {
    for (const timer of relayoutTimers) clearTimeout(timer);
    relayoutTimers.clear();
  };
  let lastLayoutWidth = -1;
  let lastLayoutHeight = -1;
  const relayout = (force = false) => {
    if (closing || window.isDestroyed()) return;
    const bounds = window.getContentBounds();
    if (!force && bounds.width === lastLayoutWidth && bounds.height === lastLayoutHeight) {
      return;
    }
    lastLayoutWidth = bounds.width;
    lastLayoutHeight = bounds.height;
    sizeControls(bounds);
    panels.layout();
    lives.layout();
  };
  const scheduleRelayout = (forceNow = true) => {
    relayout(forceNow);
    clearRelayoutTimers();
    for (const delayMs of [60, 180, 420, 900]) {
      const timer = setTimeout(() => {
        relayoutTimers.delete(timer);
        relayout(false);
      }, delayMs);
      relayoutTimers.add(timer);
    }
  };
  controls.on('did-finish-load', () => scheduleRelayout(true));
  window.on('resize', () => scheduleRelayout(true));
  window.on('resized', () => scheduleRelayout(true));
  window.on('show', () => {
    scheduleRelayout(true);
    tray.refreshMenu();
    updater.checkIfStale();
  });
  window.on('restore', () => {
    scheduleRelayout(true);
    updater.checkIfStale();
  });
  window.on('hide', () => {
    tray.refreshMenu();
  });
  window.on('close', (event) => {
    const minimizeToTray = panels.currentConfig.minimizeToTray !== false;
    if (!forceQuitting && minimizeToTray && tray.available) {
      event.preventDefault();
      tray.hideToTray(true);
    }
  });
  window.on('maximize', () => scheduleRelayout(true));
  window.on('unmaximize', () => scheduleRelayout(true));
  window.on('enter-full-screen', () => scheduleRelayout(true));
  window.on('leave-full-screen', () => scheduleRelayout(true));
  const autoOpenTimers = new Set<NodeJS.Timeout>();
  const clearAutoOpenTimers = () => {
    for (const t of autoOpenTimers) clearTimeout(t);
    autoOpenTimers.clear();
  };

  // Periodic light HTTP + V8 code-cache trim to keep RAM steady across multi-day idle sessions
  // without touching cookies, storage, logins or reloading any open game/stream tab.
  const AUTO_MEMORY_TRIM_INTERVAL_MS = 2 * 60 * 60 * 1000;
  const autoMemoryTrimTimer = setInterval(() => {
    if (closing || window.isDestroyed()) return;
    void Promise.all([
      panels.trimMemory().catch(() => 0),
      lives.trimMemory().catch(() => 0),
    ]);
  }, AUTO_MEMORY_TRIM_INTERVAL_MS);
  autoMemoryTrimTimer.unref();

  window.on('closed', () => {
    closing = true;
    clearInterval(autoMemoryTrimTimer);
    clearRelayoutTimers();
    clearAutoOpenTimers();
    stopControlBridge();
    app.removeListener('before-quit', stopControlBridge);
    unregisterIpc();
    metrics.dispose();
    tray.dispose();
    timers.dispose();
    hunteraEco.dispose();
    misterfcEco.dispose();
    pokeIdleSummary.dispose();
    extensions.dispose();
    updater.dispose();
    lives.dispose();
    panels.dispose();
    if (!controls.isDestroyed()) controls.close();
    app.quit();
  });

  void controls.loadFile(path.join(__dirname, '../renderer/index.html')).then(() => {
    if (!window.isDestroyed()) {
      const startHidden =
        shouldStartMinimized() &&
        panels.currentConfig.minimizeToTray !== false &&
        tray.available;
      if (startHidden) {
        tray.hideToTray(false);
      } else {
        window.show();
      }
      scheduleRelayout(true);

      // Stagger auto-open favorite games so startup CPU/RAM stays smooth
      const autoOpenGames = panels.currentConfig.games.filter(
        (g) =>
          g.autoOpenOnStart === true &&
          g.id !== panels.currentConfig.activeGameId &&
          g.launchMode !== 'external',
      );
      autoOpenGames.forEach((g, idx) => {
        const timer = setTimeout(() => {
          autoOpenTimers.delete(timer);
          if (closing || window.isDestroyed()) return;
          panels.ensureGame(g.id);
          emitState();
        }, 900 * (idx + 1));
        autoOpenTimers.add(timer);
      });
    }
  }).catch((error: unknown) => {
    if (closing) return;
    console.error(L`Falha ao carregar os controles do Idle Multi-Viewer`, error);
    window.destroy();
  });
  return window;
}
