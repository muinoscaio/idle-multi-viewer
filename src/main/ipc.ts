import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { app, dialog, ipcMain, type IpcMainInvokeEvent, type WebContents } from 'electron';
import { isValidHttpUrl, sanitizeConfigForExport, validateAndNormalizeConfig } from '../config/store';
import { ACCOUNT_RULES_CHECKED_AT, accountLimitFor, GAME_CATALOG, type GameCatalog } from '../shared/catalog';
import { parseChangelogMarkdown, type ChangelogPayload } from '../shared/changelog';
import { isCpuSaverMode } from '../shared/cpu-saver';
import { isHunteraGame } from '../shared/huntera';
import { isMisterFcGame } from '../shared/misterfc';
import {
  CATALOG_TAB,
  isReservedShortcut,
  LIVES_TAB,
  normalizeShortcut,
  resolveConfigShortcuts,
  tabForShortcut,
} from '../shared/shortcuts';
import { applyLaunchAtLogin } from './startup';
import { IPC_CHANNELS, type IpcChannel } from '../shared/ipc';
import {
  isLivePlatformFilter,
  isLiveSelectionStrategy,
  LIVES_PARTITION,
  MAX_OPEN_LIVE_STREAMS,
  OPTIONAL_TABS,
  type ActiveSection,
  type OptionalTab,
  type LiveLayoutMode,
  type LivePlatform,
} from '../shared/lives';
import {
  LAYOUT_MODES,
  type AppConfig,
  type GameConfig,
  type LayoutMode,
  type ProfileConfig,
  type ViewerStateSnapshot,
} from '../shared/types';
import type { ExtensionManager } from './extensions';
import { listInstalledBrowserProfiles } from './external-browser';
import { detectProfileAccounts } from './profile-accounts';
import type { HunteraEcoManager } from './huntera-eco';
import type { LiveManager } from './lives';
import type { ResourceMonitor } from './metrics';
import type { MisterFcEcoManager } from './misterfc-eco';
import type { TimerManager } from './timers';
import type { AppTray } from './tray';
import type { AppUpdater } from './updater';
import type { PanelManager } from './views';
import { localizeProfileLabel } from '../shared/i18n';
import { L } from '../shared/messages';
import { isValidZoom } from '../shared/zoom';

function requireValid(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isLayout(value: unknown): value is LayoutMode {
  return LAYOUT_MODES.some((mode) => mode === value);
}

function isLivePlatform(value: unknown): value is LivePlatform {
  return value === 'twitch' || value === 'kick';
}

function isLiveLayout(value: unknown): value is LiveLayoutMode {
  return value === 'hidden' || value === 'mini' || value === 'grid';
}

function isActiveSection(value: unknown): value is ActiveSection {
  return value === 'games' || value === 'lives' || value === 'catalog';
}

function isGame(value: unknown): value is GameConfig {
  return isRecord(value) && isText(value.id) && isText(value.name) && isValidHttpUrl(value.url)
    && Array.isArray(value.profileIds) && value.profileIds.length > 0 && value.profileIds.every(isText)
    && isLayout(value.layoutMode)
    && (value.accentColor === undefined || isText(value.accentColor))
    && (value.keepBackgroundFps === undefined || typeof value.keepBackgroundFps === 'boolean')
    && (value.cpuSaverMode === undefined || isCpuSaverMode(value.cpuSaverMode))
    && (value.launchMode === undefined || value.launchMode === 'embedded' || value.launchMode === 'external')
    && (value.maxProfiles === undefined
      || (typeof value.maxProfiles === 'number' && Number.isSafeInteger(value.maxProfiles) && value.maxProfiles >= 1));
}

function isProfile(value: unknown): value is ProfileConfig {
  return isRecord(value) && isText(value.id) && isText(value.label)
    && typeof value.partition === 'string' && value.partition.trim().startsWith('persist:')
    && value.partition.trim() !== LIVES_PARTITION
    && isText(value.partition.trim().slice('persist:'.length))
    && (value.chromeProfileHint === undefined || isText(value.chromeProfileHint));
}

function validateProfiles(value: unknown): asserts value is ProfileConfig[] {
  requireValid(
    Array.isArray(value) && value.length > 0 && value.length <= 8 && value.every(isProfile),
    L`Perfis inválidos (mínimo 1, máximo 8)`,
  );
  requireValid(new Set(value.map(({ id }) => id.trim())).size === value.length, L`IDs de perfil duplicados`);
  requireValid(
    new Set(value.map(({ partition }) => partition.trim())).size === value.length,
    L`Partições de perfil duplicadas`,
  );
}

function zoom(value: unknown): number {
  requireValid(isValidZoom(value), L`O zoom deve ficar entre 0,25 e 5`);
  return value;
}

type Handler = (...args: unknown[]) => unknown;

export function registerIpc(
  controls: WebContents,
  panels: PanelManager,
  lives: LiveManager,
  updater: AppUpdater,
  extensions: ExtensionManager,
  hunteraEco: HunteraEcoManager,
  misterfcEco: MisterFcEcoManager,
  timers: TimerManager,
  tray: AppTray,
  metrics: ResourceMonitor,
  getSnapshot: () => ViewerStateSnapshot,
  setActiveSection: (section: ActiveSection) => void,
  persist: (config: AppConfig) => AppConfig,
): () => void {
  const channels: IpcChannel[] = [];
  const config = () => panels.currentConfig;
  const handle = (channel: IpcChannel, handler: Handler): void => {
    ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) => {
      requireValid(event.sender === controls && event.senderFrame === controls.mainFrame, L`Origem IPC inválida`);
      return handler(...args);
    });
    channels.push(channel);
  };
  const state = (channel: IpcChannel, handler: Handler): void => {
    handle(channel, async (...args) => {
      await handler(...args);
      return getSnapshot();
    });
  };
  const save = (next: AppConfig): void => panels.setConfig(persist(next));
  const game = (id: unknown): GameConfig => {
    const match = config().games.find((candidate) => candidate.id === id);
    requireValid(match, L`Jogo inválido`);
    return match;
  };
  const profile = (target: GameConfig, id: unknown): string => {
    const match = target.profileIds.find((candidate) => candidate === id);
    requireValid(match, L`Perfil inválido para o jogo`);
    return match;
  };
  const validateGameProfiles = (entry: GameConfig, profiles: ProfileConfig[]): void => {
    const ids = new Set(profiles.map(({ id }) => id.trim()));
    requireValid(entry.profileIds.every((id) => ids.has(id.trim())), L`O jogo contém um perfil inválido`);
  };

  /** Blocks going over a game's account limit, but lets existing excess be kept or reduced. */
  const validateAccountLimit = (entry: GameConfig, currentCount = 0): void => {
    const limit = accountLimitFor(entry.id.trim());
    requireValid(
      limit === undefined || entry.profileIds.length <= Math.max(limit, currentCount),
      L`As regras de ${entry.name} permitem no máximo ${limit} conta(s) por pessoa.`,
    );
  };

  handle(IPC_CHANNELS.getState, () => getSnapshot());
  state(IPC_CHANNELS.setActiveSection, (section) => {
    requireValid(isActiveSection(section), L`Seção inválida`);
    setActiveSection(section);
  });
  state(IPC_CHANNELS.switchGame, (id) => {
    setActiveSection('games');
    save({ ...config(), activeGameId: game(id).id });
  });
  state(IPC_CHANNELS.setModalOpen, (open) => {
    requireValid(typeof open === 'boolean', L`Estado do modal inválido`);
    panels.setModalOpen(open);
    lives.setModalOpen(open);
  });
  state(IPC_CHANNELS.setFocusedProfile, (id) => {
    panels.setFocusedProfile(id === null ? null : profile(game(config().activeGameId), id));
  });
  state(IPC_CHANNELS.setGameLayout, (id, layoutMode) => {
    const target = game(id);
    requireValid(isLayout(layoutMode), L`Layout inválido`);
    const current = config();
    save({ ...current, games: current.games.map((entry) => entry === target ? { ...entry, layoutMode } : entry) });
  });
  state(IPC_CHANNELS.setGameLaunchMode, (id, launchMode) => {
    const target = game(id);
    requireValid(launchMode === 'embedded' || launchMode === 'external', L`Modo de abertura inválido`);
    const current = config();
    save({
      ...current,
      games: current.games.map((entry) => entry === target ? { ...entry, launchMode } : entry),
    });
  });
  handle(IPC_CHANNELS.openGameExternal, (id, pid, normalWindow) => {
    const target = game(id);
    const validProfileId = pid === null || pid === undefined ? null : profile(target, pid);
    return panels.openGameInExternalBrowser(target.id, validProfileId, normalWindow === true);
  });
  handle(IPC_CHANNELS.listBrowserProfiles, () => listInstalledBrowserProfiles());
  handle(IPC_CHANNELS.listDetectedProfileAccounts, () =>
    detectProfileAccounts(path.join(app.getPath('userData'), 'Partitions'), config().profiles));

  const panelAction = (action: (gameId: string, profileId: string) => unknown): Handler => (gameId, profileId) => {
    const target = game(gameId);
    return action(target.id, profile(target, profileId));
  };
  handle(IPC_CHANNELS.reloadPanel, panelAction((id, pid) => panels.reloadPanel(id, pid)));
  handle(IPC_CHANNELS.reloadActiveGame, () => panels.reloadActiveGame());
  handle(IPC_CHANNELS.hibernateInactiveGames, async () => {
    const trimmedProfiles = await panels.trimMemory();
    const trimmedLives = await lives.trimMemory();
    setTimeout(() => {
      void metrics.refresh(true);
    }, 500);
    return trimmedProfiles + trimmedLives;
  });
  handle(IPC_CHANNELS.unloadGamePanels, async (id) => {
    const target = game(id);
    const unloaded = await panels.unloadGame(target.id);
    setTimeout(() => {
      void metrics.refresh(true);
    }, 400);
    return unloaded;
  });
  handle(IPC_CHANNELS.unloadInactiveGames, async () => {
    const unloaded = await panels.hibernateInactiveGames();
    setTimeout(() => {
      void metrics.refresh(true);
    }, 400);
    return unloaded;
  });
  state(IPC_CHANNELS.setGameCpuSaverMode, (id, mode) => {
    const target = game(id);
    requireValid(mode === null || isCpuSaverMode(mode), L`Modo de CPU inválido`);
    const current = config();
    save({
      ...current,
      games: current.games.map((entry) => {
        if (entry !== target) return entry;
        const next: GameConfig = { ...entry };
        if (mode === null) delete next.cpuSaverMode;
        else next.cpuSaverMode = mode;
        return next;
      }),
    });
  });
  state(IPC_CHANNELS.setGlobalCpuSaverMode, (mode) => {
    requireValid(isCpuSaverMode(mode), L`Modo de CPU inválido`);
    save({ ...config(), cpuSaverMode: mode });
  });
  handle(IPC_CHANNELS.OPEN_PROFILE_ACCOUNTS, (id) => {
    requireValid(isText(id), L`Perfil inválido`);
    return panels.openProfileAccounts(id);
  });
  handle(IPC_CHANNELS.CLEAR_PROFILE_SESSION, async (id) => {
    requireValid(isText(id), L`Perfil inválido`);
    await panels.clearProfileSession(id);
    void metrics.refresh(true);
  });
  state(IPC_CHANNELS.setPanelZoom, (id, pid, value) => {
    const target = game(id);
    panels.setPanelZoom(target.id, profile(target, pid), zoom(value));
  });
  state(IPC_CHANNELS.setGameZoom, (id, value) => panels.setGameZoom(game(id).id, zoom(value)));
  state(IPC_CHANNELS.togglePanelMute, panelAction((id, pid) => panels.togglePanelMute(id, pid)));
  state(IPC_CHANNELS.toggleGlobalMute, () => {
    panels.toggleGlobalMute(persist);
    tray.refreshMenu();
  });
  state(IPC_CHANNELS.setMinimizeToTray, (enabled) => {
    requireValid(typeof enabled === 'boolean', L`Valor inválido para bandeja`);
    save({ ...config(), minimizeToTray: enabled });
  });
  state(IPC_CHANNELS.setAutoRecoverCrashedTabs, (enabled) => {
    requireValid(typeof enabled === 'boolean', L`Valor inválido para auto-recuperação`);
    save({ ...config(), autoRecoverCrashedTabs: enabled });
  });
  state(IPC_CHANNELS.setLaunchAtLogin, (enabled, minimized) => {
    requireValid(typeof enabled === 'boolean', L`Preferência de inicialização inválida`);
    const startMinimized = minimized !== false;
    applyLaunchAtLogin(enabled, startMinimized);
    save({ ...config(), launchAtLogin: enabled, launchAtLoginMinimized: startMinimized });
  });
  handle(IPC_CHANNELS.hideToTray, () => {
    tray.hideToTray(true);
  });
  state(IPC_CHANNELS.setTheme, (theme) => {
    requireValid(theme === 'dark' || theme === 'light', L`Tema inválido`);
    save({ ...config(), theme });
  });
  state(IPC_CHANNELS.setLanguage, (language) => {
    requireValid(
      language === 'pt-BR' || language === 'en' || language === 'es',
      L`Idioma inválido`,
    );
    const current = config();
    save({
      ...current,
      language,
      profiles: current.profiles.map((entry) => ({
        ...entry,
        label: localizeProfileLabel(entry.label, language),
      })),
    });
    tray.refreshMenu();
  });
  handle(IPC_CHANNELS.openPanelDevTools, panelAction((id, pid) => panels.openPanelDevTools(id, pid)));
  handle(IPC_CHANNELS.focusPanelPopup, panelAction((id, pid) => panels.focusPanelPopup(id, pid)));
  handle(IPC_CHANNELS.recoverPanel, panelAction((id, pid) => panels.recoverPanel(id, pid)));

  state(IPC_CHANNELS.saveConfig, (value) => {
    requireValid(isRecord(value) && value.version === 1 && typeof value.globalMuted === 'boolean',
      L`Configuração inválida`);
    validateProfiles(value.profiles);
    const games = value.games;
    requireValid(Array.isArray(games) && games.every(isGame), L`Jogos inválidos`);
    const ids = new Set(games.map(({ id }) => id.trim()));
    requireValid(ids.size === games.length, L`IDs de jogo duplicados`);
    requireValid(
      games.length === 0
        ? typeof value.activeGameId === 'string'
        : isText(value.activeGameId) && ids.has(value.activeGameId.trim()),
      L`Jogo ativo inválido`,
    );
    for (const entry of games) validateGameProfiles(entry, value.profiles);
    save(
      validateAndNormalizeConfig({
        ...value,
        minimizeToTray: value.minimizeToTray ?? config().minimizeToTray,
        theme: value.theme ?? config().theme,
        language: value.language ?? config().language,
        lives: value.lives ?? config().lives,
        hunteraAlerts: value.hunteraAlerts ?? config().hunteraAlerts,
        autoRecoverCrashedTabs: value.autoRecoverCrashedTabs ?? config().autoRecoverCrashedTabs,
        launchAtLogin: value.launchAtLogin ?? config().launchAtLogin,
        launchAtLoginMinimized: value.launchAtLoginMinimized ?? config().launchAtLoginMinimized,
        timers: value.timers ?? config().timers,
        summaryGameIds: value.summaryGameIds ?? config().summaryGameIds,
        hiddenTabs: value.hiddenTabs ?? config().hiddenTabs,
        tabShortcuts: value.tabShortcuts ?? config().tabShortcuts,
        cpuSaverMode: value.cpuSaverMode ?? config().cpuSaverMode,
      }),
    );
    syncHunteraEcoProfiles();
  });
  state(IPC_CHANNELS.addGame, (value) => {
    requireValid(isGame(value), L`Jogo inválido`);
    const current = config();
    requireValid(!current.games.some(({ id }) => id === value.id.trim()), L`Já existe um jogo com esse ID`);
    validateGameProfiles(value, current.profiles);
    validateAccountLimit(value);
    save({ ...current, games: [...current.games, value] });
  });
  state(IPC_CHANNELS.updateGame, (value) => {
    requireValid(isGame(value), L`Jogo inválido`);
    const target = game(value.id.trim());
    const current = config();
    validateGameProfiles(value, current.profiles);
    validateAccountLimit(value, target.profileIds.length);
    // The edit form doesn't know about zoom, so saving it must not reset the zoom.
    const { zoomFactor, zoomByProfile, pinned, keepBackgroundFps } = target;
    const updated = { ...value, zoomFactor, zoomByProfile, pinned, keepBackgroundFps };
    save({ ...current, games: current.games.map((entry) => entry === target ? updated : entry) });
    syncHunteraEcoProfiles();
  });
  state(IPC_CHANNELS.deleteGame, async (id, clearGameData) => {
    const target = game(id);
    const current = config();
    save({ ...current, games: current.games.filter((entry) => entry !== target) });
    syncHunteraEcoProfiles();
    if (config().games.length === 0) setActiveSection('catalog');
    if (clearGameData === true) {
      await panels.clearGameOriginData(target.url);
      void metrics.refresh(true);
    }
  });
  state(IPC_CHANNELS.reorderGames, (gameIds) => {
    requireValid(Array.isArray(gameIds) && gameIds.every(isText), L`Ordem de jogos inválida`);
    const current = config();
    const byId = new Map(current.games.map((g) => [g.id, g]));
    const unique = new Set(gameIds);
    requireValid(
      unique.size === current.games.length && gameIds.length === current.games.length && gameIds.every((id) => byId.has(id)),
      L`Lista de jogos para reordenação não corresponde aos jogos cadastrados`,
    );
    save({ ...current, games: gameIds.map((id) => byId.get(id)!) });
  });
  state(IPC_CHANNELS.updateProfiles, async (value) => {
    validateProfiles(value);
    save({ ...config(), profiles: value });
    syncHunteraEcoProfiles();
    await extensions.syncAllProfiles();
  });
  handle(IPC_CHANNELS.exportConfig, async () => {
    const res = await dialog.showSaveDialog({
      title: L`Exportar configuração do Idle Multi-Viewer`,
      defaultPath: 'idle-multi-viewer-config.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    try {
      const safe = sanitizeConfigForExport(config());
      await fs.writeFile(res.filePath, `${JSON.stringify(safe, null, 2)}\n`, 'utf8');
      return { ok: true, path: res.filePath };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : L`Erro ao exportar configuração.` };
    }
  });
  handle(IPC_CHANNELS.importConfig, async () => {
    const res = await dialog.showOpenDialog({
      title: L`Importar configuração do Idle Multi-Viewer`,
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false, canceled: true };
    try {
      const rawText = await fs.readFile(res.filePaths[0], 'utf8');
      const parsed: unknown = JSON.parse(rawText);
      const current = config();
      const normalized = validateAndNormalizeConfig(parsed);
      // Preserve local Discord webhook if imported file had it stripped
      if (current.hunteraAlerts?.discordWebhookUrl && !normalized.hunteraAlerts?.discordWebhookUrl) {
        normalized.hunteraAlerts = {
          ...(normalized.hunteraAlerts ?? current.hunteraAlerts),
          discordWebhookEnabled: current.hunteraAlerts.discordWebhookEnabled,
          discordWebhookUrl: current.hunteraAlerts.discordWebhookUrl,
        };
      }
      save(normalized);
      timers.replaceAll(normalized.timers);
      syncHunteraEcoProfiles();
      await extensions.syncAllProfiles();
      return { ok: true, state: getSnapshot() };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : L`Arquivo de configuração inválido.` };
    }
  });

  // Lives IPC handlers
  state(IPC_CHANNELS.livesDiscover, async (force) => {
    await lives.discoverChannels(force !== false);
  });
  handle(IPC_CHANNELS.livesLoadOnline, (gameId) => {
    const validGameId = isText(gameId) ? game(gameId).id : undefined;
    return lives.loadOnlineLives(validGameId);
  });
  state(IPC_CHANNELS.livesOpenLogin, async (platform) => {
    requireValid(isLivePlatform(platform), L`Plataforma inválida`);
    await lives.openPlatformLogin(platform);
  });
  state(IPC_CHANNELS.livesOpenChannel, (input, fallbackPlatform, pin) => {
    requireValid(isText(input), L`Canal inválido`);
    const platform: LivePlatform = isLivePlatform(fallbackPlatform) ? fallbackPlatform : 'twitch';
    lives.openChannel(input, platform, pin === true);
  });
  state(IPC_CHANNELS.livesOpenChannelById, (channelId) => {
    requireValid(isText(channelId), L`Canal inválido`);
    lives.openChannelById(channelId);
  });
  state(IPC_CHANNELS.livesCloseChannel, (channelId) => {
    requireValid(isText(channelId), L`Canal inválido`);
    lives.closeChannel(channelId);
  });
  state(IPC_CHANNELS.livesCloseAll, () => {
    lives.closeAllChannels();
  });
  state(IPC_CHANNELS.livesSetLayout, (layoutMode) => {
    requireValid(isLiveLayout(layoutMode), L`Modo de layout inválido`);
    lives.setLayoutMode(layoutMode);
  });
  state(IPC_CHANNELS.livesToggleLowQuality, async () => {
    await lives.toggleLowQualityTwitch();
  });
  state(IPC_CHANNELS.livesToggleEco, () => {
    lives.toggleEcoMode();
  });
  handle(IPC_CHANNELS.livesHibernateAll, async () => {
    const count = await lives.hibernateAllChannels();
    setTimeout(() => void metrics.refresh(true), 500);
    return { count, state: getSnapshot() };
  });
  handle(IPC_CHANNELS.livesRestoreHibernated, () => {
    const count = lives.restoreHibernatedChannels();
    return { count, state: getSnapshot() };
  });
  state(IPC_CHANNELS.livesSetFocused, (channelId) => {
    if (channelId !== null) requireValid(isText(channelId), L`Canal inválido`);
    lives.setFocusedChannel(channelId);
  });
  state(IPC_CHANNELS.livesSetCatalogOpen, (open) => {
    requireValid(typeof open === 'boolean', L`Estado do catálogo inválido`);
    lives.setCatalogOpen(open);
  });
  state(IPC_CHANNELS.livesToggleMute, (channelId) => {
    requireValid(isText(channelId), L`Canal inválido`);
    lives.toggleChannelMute(channelId);
  });
  state(IPC_CHANNELS.livesMuteAll, () => {
    lives.muteAllChannels();
  });
  handle(IPC_CHANNELS.livesReloadChannel, (channelId) => {
    requireValid(isText(channelId), L`Canal inválido`);
    lives.reloadChannel(channelId);
  });
  state(IPC_CHANNELS.livesTogglePin, (channelId) => {
    requireValid(isText(channelId), L`Canal inválido`);
    lives.togglePinChannel(channelId);
  });
  state(IPC_CHANNELS.livesSetSessionProfile, async (profileId) => {
    if (profileId !== null) {
      requireValid(
        isText(profileId) && config().profiles.some((p) => p.id === profileId),
        L`Perfil de sessão inválido`,
      );
    }
    await lives.setSessionProfile(profileId === null ? null : profileId);
  });
  state(IPC_CHANNELS.livesSetMaxOpenStreams, (value) => {
    requireValid(
      typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= 1 &&
        value <= MAX_OPEN_LIVE_STREAMS,
      L`Limite de lives inválido`,
    );
    lives.setMaxOpenStreams(value);
  });
  state(IPC_CHANNELS.livesSetSelectionStrategy, (value) => {
    requireValid(isLiveSelectionStrategy(value), L`Modo de escolha de lives inválido`);
    lives.setSelectionStrategy(value);
  });
  state(IPC_CHANNELS.livesSetPlatformFilter, (value) => {
    requireValid(isLivePlatformFilter(value), L`Plataforma de lives inválida`);
    lives.setPlatformFilter(value);
  });
  state(IPC_CHANNELS.livesSetEnabledGames, (value) => {
    requireValid(
      value === null || (Array.isArray(value) && value.every((entry) => isText(entry))),
      L`Filtro de jogos das lives inválido`,
    );
    lives.setEnabledGames(value === null ? null : (value as string[]));
  });
  handle(IPC_CHANNELS.livesOpenExternal, (channelId) => {
    requireValid(isText(channelId), L`Canal inválido`);
    return lives.openChannelExternal(channelId);
  });

  handle(IPC_CHANNELS.updateCheck, (manual) => updater.checkForUpdates(manual !== false));
  handle(IPC_CHANNELS.updateInstall, () => updater.installUpdate());
  handle(IPC_CHANNELS.updateOpenRelease, () => updater.openReleasePage());

  handle(IPC_CHANNELS.getChangelog, async (): Promise<ChangelogPayload> => {
    const candidates = [
      path.join(app.getAppPath(), 'dist', 'CHANGELOG.md'),
      path.join(app.getAppPath(), 'CHANGELOG.md'),
      path.resolve(__dirname, '..', 'CHANGELOG.md'),
      path.resolve(__dirname, '..', '..', 'CHANGELOG.md'),
    ];
    let markdown = '';
    for (const file of candidates) {
      try {
        markdown = await fs.readFile(file, 'utf8');
        if (markdown.trim()) break;
      } catch {
        // try next bundled path
      }
    }
    return {
      currentVersion: app.getVersion(),
      entries: markdown ? parseChangelogMarkdown(markdown) : [],
    };
  });

  state(IPC_CHANNELS.markChangelogSeen, (version) => {
    requireValid(isText(version), L`Versão inválida`);
    const clean = version.trim().replace(/^v/i, '');
    requireValid(/^\d+\.\d+\.\d+$/.test(clean), L`Versão inválida`);
    const current = config();
    if (current.lastSeenChangelogVersion === clean) return;
    save({ ...current, lastSeenChangelogVersion: clean });
  });

  handle(IPC_CHANNELS.extInstallArchive, () => extensions.installFromArchive());
  handle(IPC_CHANNELS.extInstallFolder, () => extensions.installFromFolder());
  state(IPC_CHANNELS.extToggle, async (slug, enabled) => {
    requireValid(isText(slug), L`Extensão inválida`);
    requireValid(typeof enabled === 'boolean', L`Estado de extensão inválido`);
    await extensions.toggleExtension(slug, enabled);
  });
  state(IPC_CHANNELS.extRemove, (slug) => {
    requireValid(isText(slug), L`Extensão inválida`);
    extensions.removeExtension(slug);
  });
  handle(IPC_CHANNELS.extOpenPopup, (slug, profileId) => {
    requireValid(isText(slug), L`Extensão inválida`);
    requireValid(
      isText(profileId) && config().profiles.some((p) => p.id === profileId),
      L`Perfil inválido`,
    );
    return extensions.openExtensionPopup(slug, profileId);
  });

  const findHunteraGame = (): GameConfig | undefined =>
    config().games.find((entry) => isHunteraGame(entry));

  const syncHunteraEcoProfiles = (): void => {
    const current = config();
    const validProfiles = new Set(current.profiles.map((p) => p.id));
    const activeHunteraProfiles = new Set<string>();
    for (const entry of current.games) {
      if (!isHunteraGame(entry) || entry.launchMode === 'external') continue;
      for (const pid of entry.profileIds) {
        if (validProfiles.has(pid)) activeHunteraProfiles.add(pid);
      }
    }
    hunteraEco.pruneRemovedProfiles(activeHunteraProfiles);
  };

  state(IPC_CHANNELS.hunteraToggleEco, async (profileId, enabled) => {
    requireValid(
      isText(profileId) && config().profiles.some((p) => p.id === profileId),
      L`Perfil inválido`,
    );
    requireValid(typeof enabled === 'boolean', L`Estado do Modo Economia inválido`);
    const hunteraGame = findHunteraGame();
    if (enabled) {
      if (hunteraGame) {
        panels.suspendPanel(hunteraGame.id, profileId);
      }
      await hunteraEco.enableEco(profileId);
    } else {
      hunteraEco.disableEco(profileId);
      if (hunteraGame) {
        panels.resumePanel(hunteraGame.id, profileId);
      }
    }
  });

  state(IPC_CHANNELS.hunteraToggleAllEco, async (enabled) => {
    requireValid(typeof enabled === 'boolean', L`Estado do Modo Economia inválido`);
    const hunteraGame = findHunteraGame();
    if (!hunteraGame) return;
    if (enabled) {
      for (const pid of hunteraGame.profileIds) {
        panels.suspendPanel(hunteraGame.id, pid);
      }
      await Promise.allSettled(hunteraGame.profileIds.map((pid) => hunteraEco.enableEco(pid)));
    } else {
      for (const pid of hunteraGame.profileIds) {
        hunteraEco.disableEco(pid);
        panels.resumePanel(hunteraGame.id, pid);
      }
    }
  });

  state(IPC_CHANNELS.hunteraSelectCharacter, async (profileId, characterId) => {
    requireValid(
      isText(profileId) && config().profiles.some((p) => p.id === profileId),
      L`Perfil inválido`,
    );
    const validCharId =
      (typeof characterId === 'string' && characterId.trim().length > 0) ||
      (typeof characterId === 'number' && Number.isSafeInteger(characterId) && characterId > 0);
    requireValid(validCharId, L`Personagem inválido`);
    const hunteraGame = findHunteraGame();
    if (hunteraGame) {
      panels.suspendPanel(hunteraGame.id, profileId);
    }
    await hunteraEco.selectCharacter(profileId, characterId as string | number);
  });

  state(IPC_CHANNELS.hunteraReconnectEco, async (profileId) => {
    requireValid(
      isText(profileId) && config().profiles.some((p) => p.id === profileId),
      L`Perfil inválido`,
    );
    await hunteraEco.reconnect(profileId);
  });

  state(IPC_CHANNELS.hunteraSetAlerts, (enabled) => {
    requireValid(typeof enabled === 'boolean', L`Estado de alertas inválido`);
    hunteraEco.setAlertsEnabled(enabled);
  });

  state(IPC_CHANNELS.hunteraUpdateAlertsConfig, (patch) => {
    requireValid(isRecord(patch), L`Configuração de alertas inválida`);
    hunteraEco.updateAlertsConfig(patch);
  });

  handle(IPC_CHANNELS.hunteraTestDiscordWebhook, (webhookUrl) => {
    requireValid(
      webhookUrl === undefined || typeof webhookUrl === 'string',
      L`URL de webhook inválida`,
    );
    return hunteraEco.testDiscordWebhook(webhookUrl as string | undefined);
  });

  state(IPC_CHANNELS.setGamePinned, (gameId, pinned) => {
    requireValid(typeof pinned === 'boolean', L`Jogo inválido`);
    const target = game(gameId);
    const current = config();
    const updated: GameConfig = { ...target };
    if (pinned) delete updated.pinned;
    else updated.pinned = false;
    save({ ...current, games: current.games.map((entry) => (entry === target ? updated : entry)) });
  });

  state(IPC_CHANNELS.setTabShortcut, (tab, shortcut) => {
    const current = config();
    const tabs = [LIVES_TAB, CATALOG_TAB, ...current.games.map((g) => g.id)];
    requireValid(typeof tab === 'string' && tabs.includes(tab), L`Aba inválida`);
    const next: Record<string, string | null> = { ...(current.tabShortcuts ?? {}) };
    if (shortcut === 'default') {
      delete next[tab];
    } else if (shortcut === null) {
      next[tab] = null;
    } else {
      const normalized = normalizeShortcut(shortcut);
      requireValid(normalized !== null, L`Use Ctrl ou Alt com uma letra ou número, ou uma tecla de F1 a F10`);
      requireValid(!isReservedShortcut(normalized), L`Esse atalho já é usado pelo app ou pelos jogos`);
      // The shortcut moves here: the tab that had it is left without one.
      const holder = tabForShortcut(resolveConfigShortcuts(current), normalized);
      if (holder && holder !== tab) next[holder] = null;
      next[tab] = normalized;
    }
    // Back to the default for one tab can take a shortcut another tab still has: that one keeps it.
    save({ ...current, tabShortcuts: next });
  });

  state(IPC_CHANNELS.setTabHidden, (tab, hidden) => {
    requireValid(OPTIONAL_TABS.includes(tab as OptionalTab), L`Seção inválida`);
    requireValid(typeof hidden === 'boolean', L`Seção inválida`);
    const target = tab as OptionalTab;
    const current = config();
    const tabs = new Set(current.hiddenTabs ?? []);
    if (hidden) tabs.add(target);
    else tabs.delete(target);
    if (hidden && getSnapshot().activeSection === target) setActiveSection('games');
    if (hidden && target === 'lives') lives.closeAllChannels();
    save({ ...current, hiddenTabs: [...tabs] });
  });

  state(IPC_CHANNELS.setGameSummary, (gameId, enabled) => {
    requireValid(typeof enabled === 'boolean', L`Estado do resumo inválido`);
    const target = game(gameId);
    const current = config();
    const ids = new Set(current.summaryGameIds ?? []);
    if (enabled) ids.add(target.id);
    else ids.delete(target.id);
    save({ ...current, summaryGameIds: [...ids] });
    if (enabled) panels.setFocusedProfile(null);
  });

  const findMisterFcGame = (): GameConfig | undefined =>
    config().games.find((entry) => isMisterFcGame(entry));

  state(IPC_CHANNELS.misterfcToggleEco, async (profileId, enabled) => {
    requireValid(
      isText(profileId) && config().profiles.some((p) => p.id === profileId),
      L`Perfil inválido`,
    );
    requireValid(typeof enabled === 'boolean', L`Estado do Modo Economia inválido`);
    const mfcGame = findMisterFcGame();
    if (enabled) {
      if (mfcGame) panels.suspendPanel(mfcGame.id, profileId);
      await misterfcEco.enableEco(profileId);
    } else {
      misterfcEco.disableEco(profileId);
      if (mfcGame) panels.resumePanel(mfcGame.id, profileId);
    }
  });

  state(IPC_CHANNELS.misterfcToggleAllEco, async (enabled) => {
    requireValid(typeof enabled === 'boolean', L`Estado do Modo Economia inválido`);
    const mfcGame = findMisterFcGame();
    if (!mfcGame) return;
    if (enabled) {
      for (const pid of mfcGame.profileIds) {
        panels.suspendPanel(mfcGame.id, pid);
      }
      await Promise.allSettled(mfcGame.profileIds.map((pid) => misterfcEco.enableEco(pid)));
    } else {
      for (const pid of mfcGame.profileIds) {
        misterfcEco.disableEco(pid);
        panels.resumePanel(mfcGame.id, pid);
      }
    }
  });

  state(IPC_CHANNELS.misterfcReconnectEco, async (profileId) => {
    requireValid(
      isText(profileId) && config().profiles.some((p) => p.id === profileId),
      L`Perfil inválido`,
    );
    await misterfcEco.reconnect(profileId);
  });

  handle(
    IPC_CHANNELS.getGameCatalog,
    (): GameCatalog => ({
      games: [...GAME_CATALOG],
      accountRulesCheckedAt: ACCOUNT_RULES_CHECKED_AT,
    }),
  );
  state(IPC_CHANNELS.timersAdd, (input) => {
    requireValid(isRecord(input) && isText(input.label), L`Informe o nome do lembrete`);
    requireValid(
      typeof input.intervalMinutes === 'number' && Number.isFinite(input.intervalMinutes) && input.intervalMinutes >= 1,
      L`Informe um tempo válido em minutos`,
    );
    timers.addTimer({
      label: input.label as string,
      gameId: typeof input.gameId === 'string' && input.gameId.trim() ? input.gameId.trim() : null,
      intervalMinutes: input.intervalMinutes as number,
      recurring: input.recurring === true,
      sendToDiscord: input.sendToDiscord === true,
    });
  });
  state(IPC_CHANNELS.timersToggle, (id) => {
    requireValid(isText(id), L`ID de lembrete inválido`);
    timers.toggleTimer(id as string);
  });
  state(IPC_CHANNELS.timersDelete, (id) => {
    requireValid(isText(id), L`ID de lembrete inválido`);
    timers.deleteTimer(id as string);
  });
  handle(IPC_CHANNELS.getMetrics, (includeDisk) => metrics.refresh(includeDisk === true));

  return () => {
    for (const channel of channels) ipcMain.removeHandler(channel);
  };
}
