import type { GameCatalog } from './catalog';
import type { ChangelogPayload } from './changelog';
import type { CpuSaverMode } from './cpu-saver';
import type { InstalledExtensionInfo } from './extensions';
import type { DetectedBrowserProfile } from './external-browser';
import type { HunteraEcoAlertsConfig } from './huntera';
import type { CreateReminderTimerInput } from './timers';
import type {
  ActiveSection,
  OptionalTab,
  LiveLayoutMode,
  LivePlatform,
  LivePlatformFilter,
  LiveSelectionStrategy,
  LoadOnlineLivesResult,
} from './lives';
import type { SystemMetricsSnapshot } from './metrics';
import type { DetectedProfileAccounts } from './profile-accounts';
import type { UpdateSnapshot } from './updater';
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
} from './types';

export const IPC_CHANNELS = {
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
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

export interface IdleViewerApi {
  getState(): Promise<ViewerStateSnapshot>;
  onStateChanged(listener: (state: ViewerStateSnapshot) => void): () => void;
  setActiveSection(section: ActiveSection): Promise<ViewerStateSnapshot>;
  switchGame(gameId: string): Promise<ViewerStateSnapshot>;
  setModalOpen(open: boolean): Promise<ViewerStateSnapshot>;
  setFocusedProfile(profileId: ProfileId | null): Promise<ViewerStateSnapshot>;
  setGameLayout(gameId: string, layoutMode: LayoutMode): Promise<ViewerStateSnapshot>;
  setGameLaunchMode(gameId: string, launchMode: GameLaunchMode): Promise<ViewerStateSnapshot>;
  openGameInExternalBrowser(
    gameId: string,
    profileId?: ProfileId | null,
    normalWindow?: boolean,
  ): Promise<ExternalBrowserLaunchSummary>;
  listBrowserProfiles(): Promise<DetectedBrowserProfile[]>;
  listDetectedProfileAccounts(): Promise<DetectedProfileAccounts[]>;
  reloadPanel(gameId: string, profileId: ProfileId): Promise<void>;
  reloadActiveGame(): Promise<void>;
  hibernateInactiveGames(): Promise<number>;
  unloadGamePanels(gameId: string): Promise<number>;
  unloadInactiveGames(): Promise<number>;
  setGameCpuSaverMode(gameId: string, mode: CpuSaverMode | null): Promise<ViewerStateSnapshot>;
  setGlobalCpuSaverMode(mode: CpuSaverMode): Promise<ViewerStateSnapshot>;
  openProfileAccounts(profileId: string): Promise<ExternalBrowserLaunchSummary>;
  clearProfileSession(profileId: string): Promise<void>;
  setPanelZoom(
    gameId: string,
    profileId: ProfileId,
    zoomFactor: number,
  ): Promise<ViewerStateSnapshot>;
  setGameZoom(gameId: string, zoomFactor: number): Promise<ViewerStateSnapshot>;
  togglePanelMute(gameId: string, profileId: ProfileId): Promise<ViewerStateSnapshot>;
  toggleGlobalMute(): Promise<ViewerStateSnapshot>;
  setMinimizeToTray(enabled: boolean): Promise<ViewerStateSnapshot>;
  setAutoRecoverCrashedTabs(enabled: boolean): Promise<ViewerStateSnapshot>;
  setLaunchAtLogin(enabled: boolean, minimized: boolean): Promise<ViewerStateSnapshot>;
  hideToTray(): Promise<void>;
  setTheme(theme: AppTheme): Promise<ViewerStateSnapshot>;
  setLanguage(language: AppLanguage): Promise<ViewerStateSnapshot>;
  openPanelDevTools(gameId: string, profileId: ProfileId): Promise<void>;
  focusPanelPopup(gameId: string, profileId: ProfileId): Promise<void>;
  recoverPanel(gameId: string, profileId: ProfileId): Promise<void>;
  saveConfig(config: AppConfig): Promise<ViewerStateSnapshot>;
  addGame(game: GameConfig): Promise<ViewerStateSnapshot>;
  updateGame(game: GameConfig): Promise<ViewerStateSnapshot>;
  deleteGame(gameId: string, clearGameData?: boolean): Promise<ViewerStateSnapshot>;
  reorderGames(gameIds: string[]): Promise<ViewerStateSnapshot>;
  updateProfiles(profiles: ProfileConfig[]): Promise<ViewerStateSnapshot>;
  exportConfig(): Promise<{ ok: boolean; path?: string; canceled?: boolean; error?: string }>;
  importConfig(): Promise<{ ok: boolean; state?: ViewerStateSnapshot; canceled?: boolean; error?: string }>;
  livesDiscover(force?: boolean): Promise<ViewerStateSnapshot>;
  livesLoadOnline(gameId?: string): Promise<LoadOnlineLivesResult>;
  livesOpenLogin(platform: LivePlatform): Promise<ViewerStateSnapshot>;
  livesOpenChannel(
    input: string,
    fallbackPlatform?: LivePlatform,
    pin?: boolean,
  ): Promise<ViewerStateSnapshot>;
  livesOpenChannelById(channelId: string): Promise<ViewerStateSnapshot>;
  livesCloseChannel(channelId: string): Promise<ViewerStateSnapshot>;
  livesCloseAll(): Promise<ViewerStateSnapshot>;
  livesSetLayout(layoutMode: LiveLayoutMode): Promise<ViewerStateSnapshot>;
  livesToggleLowQuality(): Promise<ViewerStateSnapshot>;
  livesToggleEco(): Promise<ViewerStateSnapshot>;
  livesHibernateAll(): Promise<{ count: number; state: ViewerStateSnapshot }>;
  livesRestoreHibernated(): Promise<{ count: number; state: ViewerStateSnapshot }>;
  livesSetFocused(channelId: string | null): Promise<ViewerStateSnapshot>;
  livesSetCatalogOpen(open: boolean): Promise<ViewerStateSnapshot>;
  livesToggleMute(channelId: string): Promise<ViewerStateSnapshot>;
  livesMuteAll(): Promise<ViewerStateSnapshot>;
  livesReloadChannel(channelId: string): Promise<void>;
  livesTogglePin(channelId: string): Promise<ViewerStateSnapshot>;
  livesSetSessionProfile(profileId: ProfileId | null): Promise<ViewerStateSnapshot>;
  livesSetMaxOpenStreams(maxOpenStreams: number): Promise<ViewerStateSnapshot>;
  livesSetSelectionStrategy(strategy: LiveSelectionStrategy): Promise<ViewerStateSnapshot>;
  livesSetPlatformFilter(filter: LivePlatformFilter): Promise<ViewerStateSnapshot>;
  livesSetEnabledGames(gameIds: string[] | null): Promise<ViewerStateSnapshot>;
  livesOpenExternal(channelId: string): Promise<void>;
  checkForUpdates(manual?: boolean): Promise<UpdateSnapshot>;
  installUpdate(): Promise<UpdateSnapshot>;
  openUpdateReleasePage(): Promise<void>;
  getChangelog(): Promise<ChangelogPayload>;
  markChangelogSeen(version: string): Promise<ViewerStateSnapshot>;
  installExtensionArchive(): Promise<InstalledExtensionInfo | null>;
  installExtensionFolder(): Promise<InstalledExtensionInfo | null>;
  toggleExtension(slug: string, enabled: boolean): Promise<ViewerStateSnapshot>;
  removeExtension(slug: string): Promise<ViewerStateSnapshot>;
  openExtensionPopup(slug: string, profileId: ProfileId): Promise<void>;
  hunteraToggleEco(profileId: ProfileId, enabled: boolean): Promise<ViewerStateSnapshot>;
  hunteraToggleAllEco(enabled: boolean): Promise<ViewerStateSnapshot>;
  hunteraSelectCharacter(profileId: ProfileId, characterId: string | number): Promise<ViewerStateSnapshot>;
  hunteraReconnectEco(profileId: ProfileId): Promise<ViewerStateSnapshot>;
  hunteraSetAlerts(enabled: boolean): Promise<ViewerStateSnapshot>;
  hunteraUpdateAlertsConfig(
    patch: Partial<HunteraEcoAlertsConfig>,
  ): Promise<ViewerStateSnapshot>;
  hunteraTestDiscordWebhook(
    webhookUrl?: string,
  ): Promise<{ ok: boolean; error?: string }>;
  setTabHidden(tab: OptionalTab, hidden: boolean): Promise<ViewerStateSnapshot>;
  /** A shortcut such as 'Ctrl+1', null for none, or 'default' to go back to the default one. */
  setTabShortcut(tab: string, shortcut: string | null | 'default'): Promise<ViewerStateSnapshot>;
  /** False takes the game off the top bar; it keeps running and opens from the Catalog. */
  setGamePinned(gameId: string, pinned: boolean): Promise<ViewerStateSnapshot>;
  setGameSummary(gameId: string, enabled: boolean): Promise<ViewerStateSnapshot>;
  misterfcToggleEco(profileId: ProfileId, enabled: boolean): Promise<ViewerStateSnapshot>;
  misterfcToggleAllEco(enabled: boolean): Promise<ViewerStateSnapshot>;
  misterfcReconnectEco(profileId: ProfileId): Promise<ViewerStateSnapshot>;
  getGameCatalog(): Promise<GameCatalog>;
  timersAdd(input: CreateReminderTimerInput): Promise<ViewerStateSnapshot>;
  timersToggle(id: string): Promise<ViewerStateSnapshot>;
  timersDelete(id: string): Promise<ViewerStateSnapshot>;
  getMetrics(includeDisk?: boolean): Promise<SystemMetricsSnapshot>;
  onMetricsChanged(listener: (metrics: SystemMetricsSnapshot) => void): () => void;
}

declare global {
  interface Window {
    idleViewer?: IdleViewerApi;
  }
}
