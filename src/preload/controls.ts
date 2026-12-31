import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { GameCatalog } from '../shared/catalog';
import type { ChangelogPayload } from '../shared/changelog';
import type { CpuSaverMode } from '../shared/cpu-saver';
import type { InstalledExtensionInfo } from '../shared/extensions';
import type { DetectedBrowserProfile } from '../shared/external-browser';
import type { DetectedProfileAccounts } from '../shared/profile-accounts';
import type { HunteraEcoAlertsConfig } from '../shared/huntera';
import type { CreateReminderTimerInput } from '../shared/timers';
import type { IPC_CHANNELS as SharedIpcChannels, IdleViewerApi } from '../shared/ipc';
import type {
  ActiveSection,
  OptionalTab,
  LiveLayoutMode,
  LivePlatform,
  LivePlatformFilter,
  LiveSelectionStrategy,
  LoadOnlineLivesResult,
} from '../shared/lives';
import type { SystemMetricsSnapshot } from '../shared/metrics';
import type { UpdateSnapshot } from '../shared/updater';
import type {
  AppConfig,
  AppLanguage,
  AppTheme,
  ExternalBrowserLaunchSummary,
  GameConfig,
  GameLaunchMode,
  LayoutMode,
  ProfileConfig,
  ProfileId,
  ViewerStateSnapshot,
} from '../shared/types';

// Sandbox preload scripts can only require("electron"), so keep channel
// literals inline while type-checking against src/shared/ipc.ts.
const IPC_CHANNELS: typeof SharedIpcChannels = {
  getState: 'idle-viewer:get-state',
  onStateChanged: 'idle-viewer:state-changed',
  setActiveSection: 'idle-viewer:set-active-section',
  switchGame: 'idle-viewer:switch-game',
  setModalOpen: 'idle-viewer:set-modal-open',
  setFocusedProfile: 'idle-viewer:set-focused-profile',
  setGameLayout: 'idle-viewer:set-game-layout',
  setGameLaunchMode: 'idle-viewer:set-game-launch-mode',
  openGameExternal: 'idle-viewer:open-game-external',
  listBrowserProfiles: 'idle-viewer:list-browser-profiles',
  listDetectedProfileAccounts: 'idle-viewer:list-detected-profile-accounts',
  reloadPanel: 'idle-viewer:reload-panel',
  reloadActiveGame: 'idle-viewer:reload-active-game',
  hibernateInactiveGames: 'idle-viewer:hibernate-inactive-games',
  unloadGamePanels: 'idle-viewer:unload-game-panels',
  unloadInactiveGames: 'idle-viewer:unload-inactive-games',
  setGameCpuSaverMode: 'idle-viewer:set-game-cpu-saver-mode',
  setGlobalCpuSaverMode: 'idle-viewer:set-global-cpu-saver-mode',
  OPEN_PROFILE_ACCOUNTS: 'viewer:open-profile-accounts',
  CLEAR_PROFILE_SESSION: 'viewer:clear-profile-session',
  setPanelZoom: 'idle-viewer:set-panel-zoom',
  setGameZoom: 'idle-viewer:set-game-zoom',
  togglePanelMute: 'idle-viewer:toggle-panel-mute',
  toggleGlobalMute: 'idle-viewer:toggle-global-mute',
  setMinimizeToTray: 'idle-viewer:set-minimize-to-tray',
  setAutoRecoverCrashedTabs: 'idle-viewer:set-auto-recover-crashed-tabs',
  setLaunchAtLogin: 'idle-viewer:set-launch-at-login',
  hideToTray: 'idle-viewer:hide-to-tray',
  setTheme: 'idle-viewer:set-theme',
  setLanguage: 'idle-viewer:set-language',
  openPanelDevTools: 'idle-viewer:open-panel-devtools',
  focusPanelPopup: 'idle-viewer:focus-panel-popup',
  recoverPanel: 'idle-viewer:recover-panel',
  saveConfig: 'idle-viewer:save-config',
  addGame: 'idle-viewer:add-game',
  updateGame: 'idle-viewer:update-game',
  deleteGame: 'idle-viewer:delete-game',
  reorderGames: 'idle-viewer:reorder-games',
  updateProfiles: 'idle-viewer:update-profiles',
  exportConfig: 'idle-viewer:export-config',
  importConfig: 'idle-viewer:import-config',
  livesDiscover: 'idle-viewer:lives-discover',
  livesLoadOnline: 'idle-viewer:lives-load-online',
  livesOpenLogin: 'idle-viewer:lives-open-login',
  livesOpenChannel: 'idle-viewer:lives-open-channel',
  livesOpenChannelById: 'idle-viewer:lives-open-channel-by-id',
  livesCloseChannel: 'idle-viewer:lives-close-channel',
  livesCloseAll: 'idle-viewer:lives-close-all',
  livesSetLayout: 'idle-viewer:lives-set-layout',
  livesToggleLowQuality: 'idle-viewer:lives-toggle-low-quality',
  livesToggleEco: 'idle-viewer:lives-toggle-eco',
  livesHibernateAll: 'idle-viewer:lives-hibernate-all',
  livesRestoreHibernated: 'idle-viewer:lives-restore-hibernated',
  livesSetFocused: 'idle-viewer:lives-set-focused',
  livesSetCatalogOpen: 'idle-viewer:lives-set-catalog-open',
  livesToggleMute: 'idle-viewer:lives-toggle-mute',
  livesMuteAll: 'idle-viewer:lives-mute-all',
  livesReloadChannel: 'idle-viewer:lives-reload-channel',
  livesTogglePin: 'idle-viewer:lives-toggle-pin',
  livesSetSessionProfile: 'idle-viewer:lives-set-session-profile',
  livesSetMaxOpenStreams: 'idle-viewer:lives-set-max-open-streams',
  livesSetSelectionStrategy: 'idle-viewer:lives-set-selection-strategy',
  livesSetPlatformFilter: 'idle-viewer:lives-set-platform-filter',
  livesSetEnabledGames: 'idle-viewer:lives-set-enabled-games',
  livesOpenExternal: 'idle-viewer:lives-open-external',
  updateCheck: 'idle-viewer:update-check',
  updateInstall: 'idle-viewer:update-install',
  updateOpenRelease: 'idle-viewer:update-open-release',
  getChangelog: 'idle-viewer:get-changelog',
  markChangelogSeen: 'idle-viewer:mark-changelog-seen',
  extInstallArchive: 'idle-viewer:ext-install-archive',
  extInstallFolder: 'idle-viewer:ext-install-folder',
  extToggle: 'idle-viewer:ext-toggle',
  extRemove: 'idle-viewer:ext-remove',
  extOpenPopup: 'idle-viewer:ext-open-popup',
  hunteraToggleEco: 'idle-viewer:huntera-toggle-eco',
  hunteraToggleAllEco: 'idle-viewer:huntera-toggle-all-eco',
  hunteraSelectCharacter: 'idle-viewer:huntera-select-character',
  hunteraReconnectEco: 'idle-viewer:huntera-reconnect-eco',
  hunteraSetAlerts: 'idle-viewer:huntera-set-alerts',
  hunteraUpdateAlertsConfig: 'idle-viewer:huntera-update-alerts-config',
  hunteraTestDiscordWebhook: 'idle-viewer:huntera-test-discord-webhook',
  setTabHidden: 'idle-viewer:set-tab-hidden',
  setTabShortcut: 'idle-viewer:set-tab-shortcut',
  setGamePinned: 'idle-viewer:set-game-pinned',
  setGameSummary: 'idle-viewer:set-game-summary',
  misterfcToggleEco: 'idle-viewer:misterfc-toggle-eco',
  misterfcToggleAllEco: 'idle-viewer:misterfc-toggle-all-eco',
  misterfcReconnectEco: 'idle-viewer:misterfc-reconnect-eco',
  getGameCatalog: 'idle-viewer:get-game-catalog',
  timersAdd: 'idle-viewer:timers-add',
  timersToggle: 'idle-viewer:timers-toggle',
  timersDelete: 'idle-viewer:timers-delete',
  getMetrics: 'idle-viewer:get-metrics',
  onMetricsChanged: 'idle-viewer:metrics-changed',
};

const api: IdleViewerApi = {
  getState(): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.getState);
  },

  onStateChanged(listener: (state: ViewerStateSnapshot) => void): () => void {
    const handler = (_event: IpcRendererEvent, state: ViewerStateSnapshot) => {
      listener(state);
    };
    ipcRenderer.on(IPC_CHANNELS.onStateChanged, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.onStateChanged, handler);
    };
  },

  setActiveSection(section: ActiveSection): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setActiveSection, section);
  },

  switchGame(gameId: string): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.switchGame, gameId);
  },

  setModalOpen(open: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setModalOpen, open);
  },

  setFocusedProfile(profileId: ProfileId | null): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setFocusedProfile, profileId);
  },

  setGameLayout(gameId: string, layoutMode: LayoutMode): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setGameLayout, gameId, layoutMode);
  },

  setGameLaunchMode(gameId: string, launchMode: GameLaunchMode): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setGameLaunchMode, gameId, launchMode);
  },

  openGameInExternalBrowser(
    gameId: string,
    profileId: ProfileId | null = null,
    normalWindow = false,
  ): Promise<ExternalBrowserLaunchSummary> {
    return ipcRenderer.invoke(IPC_CHANNELS.openGameExternal, gameId, profileId, normalWindow);
  },

  listBrowserProfiles(): Promise<DetectedBrowserProfile[]> {
    return ipcRenderer.invoke(IPC_CHANNELS.listBrowserProfiles);
  },

  listDetectedProfileAccounts(): Promise<DetectedProfileAccounts[]> {
    return ipcRenderer.invoke(IPC_CHANNELS.listDetectedProfileAccounts);
  },

  reloadPanel(gameId: string, profileId: ProfileId): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.reloadPanel, gameId, profileId);
  },

  reloadActiveGame(): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.reloadActiveGame);
  },

  hibernateInactiveGames(): Promise<number> {
    return ipcRenderer.invoke(IPC_CHANNELS.hibernateInactiveGames);
  },

  unloadGamePanels(gameId: string): Promise<number> {
    return ipcRenderer.invoke(IPC_CHANNELS.unloadGamePanels, gameId);
  },

  unloadInactiveGames(): Promise<number> {
    return ipcRenderer.invoke(IPC_CHANNELS.unloadInactiveGames);
  },

  setGameCpuSaverMode(gameId: string, mode: CpuSaverMode | null): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setGameCpuSaverMode, gameId, mode);
  },

  setGlobalCpuSaverMode(mode: CpuSaverMode): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setGlobalCpuSaverMode, mode);
  },

  openProfileAccounts(profileId: string): Promise<ExternalBrowserLaunchSummary> {
    return ipcRenderer.invoke(IPC_CHANNELS.OPEN_PROFILE_ACCOUNTS, profileId);
  },

  clearProfileSession(profileId: string): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.CLEAR_PROFILE_SESSION, profileId);
  },

  setPanelZoom(
    gameId: string,
    profileId: ProfileId,
    zoomFactor: number,
  ): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setPanelZoom, gameId, profileId, zoomFactor);
  },

  setGameZoom(gameId: string, zoomFactor: number): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setGameZoom, gameId, zoomFactor);
  },

  togglePanelMute(gameId: string, profileId: ProfileId): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.togglePanelMute, gameId, profileId);
  },

  toggleGlobalMute(): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.toggleGlobalMute);
  },

  setMinimizeToTray(enabled: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setMinimizeToTray, enabled);
  },

  setAutoRecoverCrashedTabs(enabled: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setAutoRecoverCrashedTabs, enabled);
  },

  setLaunchAtLogin(enabled: boolean, minimized: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setLaunchAtLogin, enabled, minimized);
  },

  hideToTray(): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.hideToTray);
  },

  setTheme(theme: AppTheme): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setTheme, theme);
  },

  setLanguage(language: AppLanguage): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setLanguage, language);
  },

  openPanelDevTools(gameId: string, profileId: ProfileId): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.openPanelDevTools, gameId, profileId);
  },

  focusPanelPopup(gameId: string, profileId: ProfileId): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.focusPanelPopup, gameId, profileId);
  },

  recoverPanel(gameId: string, profileId: ProfileId): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.recoverPanel, gameId, profileId);
  },

  saveConfig(config: AppConfig): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.saveConfig, config);
  },

  addGame(game: GameConfig): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.addGame, game);
  },

  updateGame(game: GameConfig): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.updateGame, game);
  },

  deleteGame(gameId: string, clearGameData = false): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.deleteGame, gameId, clearGameData);
  },

  reorderGames(gameIds: string[]): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.reorderGames, gameIds);
  },

  updateProfiles(profiles: ProfileConfig[]): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.updateProfiles, profiles);
  },

  exportConfig(): Promise<{ ok: boolean; path?: string; canceled?: boolean; error?: string }> {
    return ipcRenderer.invoke(IPC_CHANNELS.exportConfig);
  },

  importConfig(): Promise<{ ok: boolean; state?: ViewerStateSnapshot; canceled?: boolean; error?: string }> {
    return ipcRenderer.invoke(IPC_CHANNELS.importConfig);
  },

  livesDiscover(force?: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesDiscover, force);
  },

  livesLoadOnline(gameId?: string): Promise<LoadOnlineLivesResult> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesLoadOnline, gameId);
  },

  livesOpenLogin(platform: LivePlatform): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesOpenLogin, platform);
  },

  livesOpenChannel(
    input: string,
    fallbackPlatform?: LivePlatform,
    pin?: boolean,
  ): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesOpenChannel, input, fallbackPlatform, pin);
  },

  livesOpenChannelById(channelId: string): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesOpenChannelById, channelId);
  },

  livesCloseChannel(channelId: string): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesCloseChannel, channelId);
  },

  livesCloseAll(): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesCloseAll);
  },

  livesSetLayout(layoutMode: LiveLayoutMode): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesSetLayout, layoutMode);
  },

  livesToggleLowQuality(): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesToggleLowQuality);
  },

  livesToggleEco(): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesToggleEco);
  },

  livesHibernateAll(): Promise<{ count: number; state: ViewerStateSnapshot }> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesHibernateAll);
  },

  livesRestoreHibernated(): Promise<{ count: number; state: ViewerStateSnapshot }> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesRestoreHibernated);
  },

  livesSetFocused(channelId: string | null): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesSetFocused, channelId);
  },

  livesSetCatalogOpen(open: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesSetCatalogOpen, open);
  },

  livesToggleMute(channelId: string): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesToggleMute, channelId);
  },

  livesMuteAll(): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesMuteAll);
  },

  livesReloadChannel(channelId: string): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesReloadChannel, channelId);
  },

  livesTogglePin(channelId: string): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesTogglePin, channelId);
  },

  livesSetSessionProfile(profileId: ProfileId | null): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesSetSessionProfile, profileId);
  },

  livesSetMaxOpenStreams(maxOpenStreams: number): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesSetMaxOpenStreams, maxOpenStreams);
  },

  livesSetSelectionStrategy(strategy: LiveSelectionStrategy): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesSetSelectionStrategy, strategy);
  },

  livesSetPlatformFilter(filter: LivePlatformFilter): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesSetPlatformFilter, filter);
  },

  livesSetEnabledGames(gameIds: string[] | null): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesSetEnabledGames, gameIds);
  },

  livesOpenExternal(channelId: string): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.livesOpenExternal, channelId);
  },

  checkForUpdates(manual = true): Promise<UpdateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.updateCheck, manual);
  },

  installUpdate(): Promise<UpdateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.updateInstall);
  },

  openUpdateReleasePage(): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.updateOpenRelease);
  },

  getChangelog(): Promise<ChangelogPayload> {
    return ipcRenderer.invoke(IPC_CHANNELS.getChangelog);
  },

  markChangelogSeen(version: string): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.markChangelogSeen, version);
  },

  installExtensionArchive(): Promise<InstalledExtensionInfo | null> {
    return ipcRenderer.invoke(IPC_CHANNELS.extInstallArchive);
  },

  installExtensionFolder(): Promise<InstalledExtensionInfo | null> {
    return ipcRenderer.invoke(IPC_CHANNELS.extInstallFolder);
  },

  toggleExtension(slug: string, enabled: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.extToggle, slug, enabled);
  },

  removeExtension(slug: string): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.extRemove, slug);
  },

  openExtensionPopup(slug: string, profileId: ProfileId): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.extOpenPopup, slug, profileId);
  },

  hunteraToggleEco(profileId: ProfileId, enabled: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.hunteraToggleEco, profileId, enabled);
  },

  hunteraToggleAllEco(enabled: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.hunteraToggleAllEco, enabled);
  },

  hunteraSelectCharacter(profileId: ProfileId, characterId: string | number): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.hunteraSelectCharacter, profileId, characterId);
  },

  hunteraReconnectEco(profileId: ProfileId): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.hunteraReconnectEco, profileId);
  },

  hunteraSetAlerts(enabled: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.hunteraSetAlerts, enabled);
  },

  hunteraUpdateAlertsConfig(
    patch: Partial<HunteraEcoAlertsConfig>,
  ): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.hunteraUpdateAlertsConfig, patch);
  },

  hunteraTestDiscordWebhook(
    webhookUrl?: string,
  ): Promise<{ ok: boolean; error?: string }> {
    return ipcRenderer.invoke(IPC_CHANNELS.hunteraTestDiscordWebhook, webhookUrl);
  },

  setTabHidden(tab: OptionalTab, hidden: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setTabHidden, tab, hidden);
  },

  setTabShortcut(tab: string, shortcut: string | null | 'default'): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setTabShortcut, tab, shortcut);
  },

  setGamePinned(gameId: string, pinned: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setGamePinned, gameId, pinned);
  },

  setGameSummary(gameId: string, enabled: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setGameSummary, gameId, enabled);
  },

  misterfcToggleEco(profileId: ProfileId, enabled: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.misterfcToggleEco, profileId, enabled);
  },

  misterfcToggleAllEco(enabled: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.misterfcToggleAllEco, enabled);
  },

  misterfcReconnectEco(profileId: ProfileId): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.misterfcReconnectEco, profileId);
  },

  getGameCatalog(): Promise<GameCatalog> {
    return ipcRenderer.invoke(IPC_CHANNELS.getGameCatalog);
  },

  timersAdd(input: CreateReminderTimerInput): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.timersAdd, input);
  },

  timersToggle(id: string): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.timersToggle, id);
  },

  timersDelete(id: string): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.timersDelete, id);
  },

  getMetrics(includeDisk = false): Promise<SystemMetricsSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.getMetrics, includeDisk);
  },

  onMetricsChanged(listener: (metrics: SystemMetricsSnapshot) => void): () => void {
    const handler = (_event: IpcRendererEvent, metrics: SystemMetricsSnapshot) => {
      listener(metrics);
    };
    ipcRenderer.on(IPC_CHANNELS.onMetricsChanged, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.onMetricsChanged, handler);
    };
  },
};

contextBridge.exposeInMainWorld('idleViewer', api);
