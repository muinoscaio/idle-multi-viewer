import type { CpuSaverMode } from './cpu-saver';
import type { InstalledExtensionInfo } from './extensions';
import type { HunteraEcoAlertsConfig, HunteraEcoSnapshot } from './huntera';
import type { MisterFcEcoSnapshot } from './misterfc';
import type { PokeIdleSummarySnapshot } from './pokeidle';
import type { ReminderTimer } from './timers';
import type { AppLanguage } from './i18n';
import type { ActiveSection, LivesConfig, LivesSnapshot, OptionalTab } from './lives';
import type { UpdateSnapshot } from './updater';

export type { AppLanguage };
export type AppTheme = 'dark' | 'light';

export type GameLaunchMode = 'embedded' | 'external';

export interface ExternalBrowserLaunchSummary {
  launched: number;
  browserName: string;
  isolated: boolean;
  message: string;
}

export type DefaultProfileId =
  | 'profile-1'
  | 'profile-2'
  | 'profile-3'
  | 'profile-4';

export type ProfileId = DefaultProfileId | (string & {});

export interface ProfileConfig {
  id: ProfileId;
  label: string;
  partition: string;
  chromeProfileHint?: string;
}

export type LayoutMode =
  | 'grid-2x2'
  | 'three-wide'
  | 'three-centered'
  | 'single-full'
  | 'single-quadrant';

export const LAYOUT_MODES: readonly LayoutMode[] = [
  'grid-2x2',
  'three-wide',
  'three-centered',
  'single-full',
  'single-quadrant',
] as const;

export interface GameConfig {
  id: string;
  name: string;
  url: string;
  profileIds: ProfileId[];
  maxProfiles?: number;
  layoutMode: LayoutMode;
  accentColor?: string;
  /** Keep smooth background FPS (e.g. 30 FPS) for physics/canvas games like Farm Ricochet. */
  keepBackgroundFps?: boolean;
  /** Per-game visual CPU/FPS throttling mode; omitted uses the hub global default. */
  cpuSaverMode?: CpuSaverMode;
  /** 'embedded' runs inside Electron panels; 'external' launches isolated official Chrome/Edge windows. */
  launchMode?: GameLaunchMode;
  /** Automatically load this game in the background when the hub starts. */
  autoOpenOnStart?: boolean;
  /** False keeps the game out of the top bar: it still runs and opens from Meus jogos in the Catalog. */
  pinned?: boolean;
  /** Zoom chosen for all screens of this game. */
  zoomFactor?: number;
  /** Zoom of individual screens, when it differs from the whole game's. */
  zoomByProfile?: Record<string, number>;
}

export interface AppConfig {
  version: 1;
  activeGameId: string;
  profiles: ProfileConfig[];
  games: GameConfig[];
  globalMuted: boolean;
  minimizeToTray?: boolean;
  theme?: AppTheme;
  language?: AppLanguage;
  lives?: LivesConfig;
  hunteraAlerts?: HunteraEcoAlertsConfig;
  autoRecoverCrashedTabs?: boolean;
  launchAtLogin?: boolean;
  launchAtLoginMinimized?: boolean;
  timers?: ReminderTimer[];
  /** Games whose panels are replaced by the all-profiles summary. */
  summaryGameIds?: string[];
  /** Tabs switched off by the user; a hidden tab keeps nothing running. */
  hiddenTabs?: OptionalTab[];
  /**
   * Shortcut set by the user for a tab (a game id, 'lives' or 'catalog'); null means none.
   * Tabs left out keep the default (see resolveTabShortcuts).
   */
  tabShortcuts?: Record<string, string | null>;
  /** Last app version whose in-app changelog the user has seen (auto-opens on upgrade). */
  lastSeenChangelogVersion?: string;
  /** Global default CPU/FPS saver mode applied to embedded games without a per-game override. */
  cpuSaverMode?: CpuSaverMode;
}

export interface PanelRect {
  profileId: ProfileId;
  x: number;
  y: number;
  width: number;
  height: number;
  headerHeight: number;
}

export interface PanelRuntimeState {
  gameId: string;
  profileId: ProfileId;
  title: string;
  url: string;
  isLoading: boolean;
  isCrashed: boolean;
  errorText: string | null;
  isMuted: boolean;
  zoomFactor: number;
  hasPopup: boolean;
}

export interface ViewerStateSnapshot {
  config: AppConfig;
  activeSection: ActiveSection;
  activeGameId: string;
  focusedProfileId: ProfileId | null;
  modalOpen: boolean;
  /** True while the all-profiles summary covers the active game's panels. */
  summaryActive: boolean;
  summaryAvailable: boolean;
  topBarHeight: number;
  panelHeaderHeight: number;
  panelRects: PanelRect[];
  panels: Record<string, PanelRuntimeState>;
  lives: LivesSnapshot;
  update: UpdateSnapshot;
  extensions: InstalledExtensionInfo[];
  hunteraEco: HunteraEcoSnapshot;
  misterfcEco: MisterFcEcoSnapshot;
  pokeIdleSummary: PokeIdleSummarySnapshot;
  timers: ReminderTimer[];
  /** The shortcut that opens each tab, after defaults and the user's choices. */
  tabShortcuts: Record<string, string>;
}
