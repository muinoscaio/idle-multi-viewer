import * as path from 'node:path';
import { app, BaseWindow, WebContentsView } from 'electron';
import { loadConfig, saveConfig } from '../config/store';
import { IPC_CHANNELS } from '../shared/ipc';
import type { ActiveSection, LivesConfig } from '../shared/lives';
import type { AppConfig, ViewerStateSnapshot } from '../shared/types';
import { startControlBridge } from './control-bridge';
import { registerIpc } from './ipc';
import { LiveDiscoveryService } from './live-discovery';
import { getDefaultLivesConfig, LiveManager } from './lives';
import { AppUpdater } from './updater';
import { PanelManager } from './views';

export function createMainWindow(): BaseWindow {
  const configPath = path.join(app.getPath('userData'), 'config.json');
  const initialConfig = loadConfig(configPath);
  const windowBg = (theme?: 'dark' | 'light') => (theme === 'light' ? '#f2f5f9' : '#10141c');
  const window = new BaseWindow({
    width: 1600,
    height: 960,
    minWidth: 900,
    minHeight: 600,
    title: 'Idle Multi-Viewer',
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
  let statePending = false;
  let activeSection: ActiveSection = 'games';

  const persistConfig = (config: AppConfig) => {
    const saved = saveConfig(configPath, config);
    if (!window.isDestroyed()) {
      window.setBackgroundColor(windowBg(saved.theme));
    }
    return saved;
  };
  const discovery = new LiveDiscoveryService();

  let panels!: PanelManager;
  let lives!: LiveManager;
  let updater!: AppUpdater;

  const getSnapshot = (): ViewerStateSnapshot => ({
    ...panels.baseSnapshot,
    activeSection,
    lives: lives.snapshot,
    update: updater.snapshot,
  });

  const emitState = () => {
    if (closing || statePending || !panels || !lives || !updater) return;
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
    activeSection = section;
    panels.setSectionActive(section === 'games');
    lives.setActive(section === 'lives');
    emitState();
  };

  panels = new PanelManager(
    window,
    initialConfig,
    emitState,
    persistConfig,
    sizeControls,
    (gameId, wc) => {
      if (gameId === 'pokeidle') {
        discovery.observePokeIdleWebContents(wc);
      }
    },
    () => setActiveSection('lives'),
    (gameId, channel) => lives.openChannelFromGame(gameId, channel),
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
    (index) => {
      const targetGame = panels.currentConfig.games[index];
      if (targetGame) {
        setActiveSection('games');
        panels.switchGame(targetGame.id);
      }
    },
  );

  updater = new AppUpdater(window, emitState);
  updater.startAutoCheck();

  const unregisterIpc = registerIpc(
    controls,
    panels,
    lives,
    updater,
    getSnapshot,
    setActiveSection,
    persistConfig,
  );

  const stopControlBridge = startControlBridge(panels, app.getPath('userData'));
  app.once('before-quit', stopControlBridge);

  controls.setWindowOpenHandler(() => ({ action: 'deny' }));
  controls.on('will-frame-navigate', (event) => event.preventDefault());
  controls.on('will-redirect', (event) => event.preventDefault());
  const relayout = () => {
    panels.layout();
    lives.layout();
  };
  controls.on('did-finish-load', relayout);
  window.on('resize', relayout);
  window.on('show', relayout);
  window.on('maximize', relayout);
  window.on('unmaximize', relayout);
  window.on('enter-full-screen', relayout);
  window.on('leave-full-screen', relayout);
  window.on('closed', () => {
    closing = true;
    stopControlBridge();
    app.removeListener('before-quit', stopControlBridge);
    unregisterIpc();
    updater.dispose();
    lives.dispose();
    panels.dispose();
    if (!controls.isDestroyed()) controls.close();
    app.quit();
  });

  void controls.loadFile(path.join(__dirname, '../renderer/index.html')).then(() => {
    if (!window.isDestroyed()) window.show();
  }).catch((error: unknown) => {
    if (closing) return;
    console.error('Falha ao carregar os controles do Idle Multi-Viewer', error);
    window.destroy();
  });
  return window;
}
