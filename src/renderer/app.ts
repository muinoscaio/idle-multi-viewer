import type { GameCatalogEntry } from '../shared/catalog.js';
import type { DetectedBrowserProfile } from '../shared/external-browser.js';
import type { HunteraEcoProfileSnapshot } from '../shared/huntera.js';
import type { MisterFcEcoProfileSnapshot } from '../shared/misterfc.js';
import type { IdleViewerApi } from '../shared/ipc.js';
import type {
  LiveChannel,
  LivePanelRect,
  LivePlatform,
  LivesSnapshot,
} from '../shared/lives.js';
import type { EntityMetrics, SystemMetricsSnapshot } from '../shared/metrics.js';
import type {
  AppLanguage,
  GameConfig,
  GameLaunchMode,
  LayoutMode,
  PanelRect,
  PanelRuntimeState,
  ProfileConfig,
  ProfileId,
  ViewerStateSnapshot,
} from '../shared/types.js';
import {
  applyStaticTranslations,
  getNextLanguage,
  getTranslations,
  type RendererTranslations,
} from './i18n.js';

function isHunteraGame(game: { id: string; url: string } | undefined | null): boolean {
  if (!game) return false;
  if (game.id === 'huntera') return true;
  try {
    const host = new URL(game.url).hostname.toLowerCase();
    return host === 'huntera.com.br' || host.endsWith('.huntera.com.br');
  } catch {
    return false;
  }
}

function isMisterFcGame(game: { id: string; url: string } | undefined | null): boolean {
  if (!game) return false;
  if (game.id === 'misterfc') return true;
  try {
    const host = new URL(game.url).hostname.toLowerCase();
    return host === 'misterfc.io' || host.endsWith('.misterfc.io');
  } catch {
    return false;
  }
}

function formatRemainingUntil(targetMs: number | null | undefined): string {
  if (!targetMs || !Number.isFinite(targetMs)) return '—';
  const diff = Math.max(0, targetMs - Date.now());
  if (diff <= 0) return 'Pronto!';
  const totalMin = Math.ceil(diff / 60_000);
  if (totalMin < 60) return `${totalMin}m`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function formatHunteraCompactNumber(value: number): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}${(abs / 1_000).toFixed(1)}k`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(2)}k`;
  return `${sign}${Math.round(abs)}`;
}

function formatHunteraDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

const GAME_BADGE_LABELS: Record<string, string> = {
  pokeidle: 'PokeIdle',
  farmricochet: 'Farm',
  uoidle: 'UOIdle',
  pokeafk: 'PokeAFK',
  pokehunt: 'PokeHunt',
  pokeaway: 'Poke Away',
  misterfc: 'MisterFC',
  mineidle: 'MineIdle',
  valoridle: 'ValorIdle',
  huntera: 'Huntera',
  manual: 'Manual',
};

const GAME_BADGE_COLORS: Record<string, string> = {
  pokeidle: '#ef4444',
  farmricochet: '#10b981',
  uoidle: '#f59e0b',
  pokeafk: '#3b82f6',
  pokehunt: '#a855f7',
  pokeaway: '#06b6d4',
  misterfc: '#22c55e',
  mineidle: '#f97316',
  valoridle: '#f43f5e',
  huntera: '#eab308',
};

function createGameBadgePill(gid: string): HTMLSpanElement {
  const pill = document.createElement('span');
  pill.className = 'live-game-pill';
  const color = GAME_BADGE_COLORS[gid];
  if (color) {
    pill.style.setProperty('--game-pill-color', color);
    const dot = document.createElement('span');
    dot.className = 'live-game-pill-dot';
    pill.appendChild(dot);
  }
  const text = document.createElement('span');
  text.textContent = GAME_BADGE_LABELS[gid] ?? gid;
  pill.appendChild(text);
  return pill;
}

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2.0;
const ZOOM_STEP = 0.1;

interface GameDraft {
  id: string | null;
  name: string;
  url: string;
  accentColor: string;
  layoutMode: LayoutMode;
  launchMode: GameLaunchMode;
  profileIds: ProfileId[];
  maxProfiles?: number;
  autoOpenOnStart: boolean;
}

function getRequiredElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Elemento obrigatório não encontrado: #${id}`);
  }
  return el as T;
}

function getAllowedLayoutsForCount(count: number): LayoutMode[] {
  if (count <= 1) {
    return ['single-full', 'single-quadrant'];
  }
  if (count === 3) {
    return ['three-wide', 'three-centered', 'grid-2x2'];
  }
  return ['grid-2x2'];
}

function getDefaultLayoutForCount(count: number): LayoutMode {
  if (count <= 1) {
    return 'single-full';
  }
  if (count === 3) {
    return 'three-wide';
  }
  return 'grid-2x2';
}

function clampZoom(zoom: number): number {
  const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
  return Math.round(clamped * 100) / 100;
}

function formatZoomPercent(zoom: number): string {
  return `${Math.round(zoom * 100)}%`;
}

function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${Math.round(mb)} MB`;
  const gb = mb / 1024;
  return gb >= 100 ? `${Math.round(gb)} GB` : `${gb.toFixed(1)} GB`;
}

function formatCpuCompact(cpuPercent: number): string {
  if (!Number.isFinite(cpuPercent) || cpuPercent <= 0) return '0%';
  if (cpuPercent < 10) return `${cpuPercent.toFixed(1)}%`;
  return `${Math.round(cpuPercent)}%`;
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function slugifyGameId(name: string, existingIds: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-game';

  if (!existingIds.has(base)) {
    return base;
  }

  let suffix = 2;
  while (existingIds.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

function findActiveGame(state: ViewerStateSnapshot): GameConfig | undefined {
  return (
    state.config.games.find((game) => game.id === state.activeGameId) ??
    state.config.games[0]
  );
}

function findPanelState(
  state: ViewerStateSnapshot,
  gameId: string,
  profileId: ProfileId,
): PanelRuntimeState | undefined {
  const candidates = [
    state.panels[`${gameId}:${profileId}`],
    state.panels[`${gameId}::${profileId}`],
    state.panels[profileId],
  ];
  for (const candidate of candidates) {
    if (candidate && candidate.gameId === gameId && candidate.profileId === profileId) {
      return candidate;
    }
  }
  return Object.values(state.panels).find(
    (panel) => panel.gameId === gameId && panel.profileId === profileId,
  );
}

function getActiveGameZoom(state: ViewerStateSnapshot, gameId: string): number {
  const zoomValues: number[] = [];
  for (const rect of state.panelRects) {
    const panel = findPanelState(state, gameId, rect.profileId);
    if (panel && Number.isFinite(panel.zoomFactor)) {
      zoomValues.push(panel.zoomFactor);
    }
  }
  if (zoomValues.length === 0) {
    return 1;
  }
  const avg = zoomValues.reduce((sum, z) => sum + z, 0) / zoomValues.length;
  return clampZoom(avg);
}

function createPanelButton(
  label: string,
  title: string,
  extraClass: string | null,
  onClick: () => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = extraClass ? `panel-btn ${extraClass}` : 'panel-btn';
  button.title = title;
  button.textContent = label;
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    onClick();
  });
  return button;
}

class IdleViewerController {
  private readonly api: IdleViewerApi;
  private state: ViewerStateSnapshot | null = null;
  private activeModalTab: 'games' | 'catalog' | 'profiles' | 'extensions' = 'games';
  private draggedGameId: string | null = null;
  private catalogEntries: GameCatalogEntry[] = [];
  private catalogFilter: 'all' | 'br-idle' | 'global-mmo' | 'web3' = 'all';
  private catalogQuery = '';
  private gameDraft: GameDraft | null = null;
  private profileDrafts: ProfileConfig[] = [];
  private detectedBrowserProfiles: DetectedBrowserProfile[] = [];
  private toastEl: HTMLElement | null = null;
  private toastTimer: number | null = null;

  private readonly topBarEl = getRequiredElement<HTMLElement>('top-bar');
  private readonly btnLivesTab = getRequiredElement<HTMLButtonElement>('btn-lives-tab');
  private readonly livesTabBadgeEl = getRequiredElement<HTMLElement>('lives-tab-badge');
  private readonly tabsScrollWrapEl = getRequiredElement<HTMLElement>('tabs-scroll-wrap');
  private readonly btnTabsLeft = getRequiredElement<HTMLButtonElement>('btn-tabs-left');
  private readonly btnTabsRight = getRequiredElement<HTMLButtonElement>('btn-tabs-right');
  private readonly gameTabsEl = getRequiredElement<HTMLElement>('game-tabs');
  private readonly profileTogglesEl = getRequiredElement<HTMLElement>('profile-toggles');
  private readonly btnGameLoadLives = getRequiredElement<HTMLButtonElement>('btn-game-load-lives');
  private readonly gameLoadLivesLabelEl = getRequiredElement<HTMLElement>('game-load-lives-label');
  private readonly btnExitFocus = getRequiredElement<HTMLButtonElement>('btn-exit-focus');
  private readonly dividerGamesActionsEl = getRequiredElement<HTMLElement>('divider-games-actions');
  private readonly dividerGameLivesEl = getRequiredElement<HTMLElement>('divider-game-lives');
  private readonly bottomToastSlotEl = getRequiredElement<HTMLElement>('bottom-toast-slot');
  private readonly btnLayout = getRequiredElement<HTMLButtonElement>('btn-layout');
  private readonly layoutLabelEl = getRequiredElement<HTMLElement>('layout-label');
  private readonly btnReloadAll = getRequiredElement<HTMLButtonElement>('btn-reload-all');
  private readonly btnTabMetrics = getRequiredElement<HTMLButtonElement>('btn-tab-metrics');
  private readonly tabMetricsDotEl = getRequiredElement<HTMLElement>('tab-metrics-dot');
  private readonly tabMetricsTextEl = getRequiredElement<HTMLElement>('tab-metrics-text');
  private readonly btnResourceMonitor = getRequiredElement<HTMLButtonElement>('btn-resource-monitor');
  private readonly metricsRamDotEl = getRequiredElement<HTMLElement>('metrics-ram-dot');
  private readonly metricsCpuTextEl = getRequiredElement<HTMLElement>('metrics-cpu-text');
  private readonly metricsRamTextEl = getRequiredElement<HTMLElement>('metrics-ram-text');
  private readonly metricsDiskTextEl = getRequiredElement<HTMLElement>('metrics-disk-text');
  private readonly metricsModalEl = getRequiredElement<HTMLElement>('metrics-modal');
  private readonly metricsModalBackdropEl = getRequiredElement<HTMLElement>('metrics-modal-backdrop');
  private readonly metricsModalTitleEl = getRequiredElement<HTMLElement>('metrics-modal-title');
  private readonly metricsModalSubtitleEl = getRequiredElement<HTMLElement>('metrics-modal-subtitle');
  private readonly metricsModalSummaryEl = getRequiredElement<HTMLElement>('metrics-modal-summary');
  private readonly metricsModalByTabHeadingEl = getRequiredElement<HTMLElement>('metrics-modal-bytab-heading');
  private readonly metricsModalTabsListEl = getRequiredElement<HTMLElement>('metrics-modal-tabs-list');
  private readonly btnMetricsModalClose = getRequiredElement<HTMLButtonElement>('btn-metrics-modal-close');
  private readonly btnMetricsModalRefresh = getRequiredElement<HTMLButtonElement>('btn-metrics-modal-refresh');
  private readonly btnMetricsModalClearCache = getRequiredElement<HTMLButtonElement>('btn-metrics-modal-clear-cache');
  private readonly btnMetricsModalDone = getRequiredElement<HTMLButtonElement>('btn-metrics-modal-done');
  private metricsModalOpen = false;
  private lastMetrics: SystemMetricsSnapshot | null = null;
  private readonly btnHibernateInactive = getRequiredElement<HTMLButtonElement>('btn-hibernate-inactive');
  private readonly btnHideTray = getRequiredElement<HTMLButtonElement>('btn-hide-tray');
  private readonly btnZoomOut = getRequiredElement<HTMLButtonElement>('btn-zoom-out');
  private readonly zoomLabelEl = getRequiredElement<HTMLButtonElement>('zoom-label');
  private readonly btnZoomIn = getRequiredElement<HTMLButtonElement>('btn-zoom-in');
  private readonly btnGlobalMute = getRequiredElement<HTMLButtonElement>('btn-global-mute');
  private readonly globalMuteIconEl = getRequiredElement<HTMLElement>('global-mute-icon');
  private readonly globalMuteLabelEl = getRequiredElement<HTMLElement>('global-mute-label');
  private readonly livesTopControlsEl = getRequiredElement<HTMLElement>('lives-top-controls');
  private readonly btnTopUpdate = getRequiredElement<HTMLButtonElement>('btn-top-update');
  private readonly topUpdateLabelEl = getRequiredElement<HTMLElement>('top-update-label');
  private readonly btnUpdateApp = getRequiredElement<HTMLButtonElement>('btn-update-app');
  private readonly updateAppIconEl = getRequiredElement<HTMLElement>('update-app-icon');
  private readonly updateAppLabelEl = getRequiredElement<HTMLElement>('update-app-label');
  private lastNotifiedUpdateVersion: string | null = null;
  private lastAppliedLang: AppLanguage | null = null;
  private pendingDeleteGame: GameConfig | null = null;
  private readonly btnLangToggle = getRequiredElement<HTMLButtonElement>('btn-lang-toggle');
  private readonly modalLangSwitcherEl = getRequiredElement<HTMLElement>('modal-lang-switcher');
  private readonly confirmDeleteModalEl = getRequiredElement<HTMLElement>('confirm-delete-modal');
  private readonly confirmDeleteBackdropEl = getRequiredElement<HTMLElement>('confirm-delete-backdrop');
  private readonly confirmDeleteTitleEl = getRequiredElement<HTMLElement>('confirm-delete-title');
  private readonly confirmDeleteMessageEl = getRequiredElement<HTMLElement>('confirm-delete-message');
  private readonly confirmDeleteClearCheckbox = getRequiredElement<HTMLInputElement>('confirm-delete-clear-data');
  private readonly confirmDeleteClearLabelEl = getRequiredElement<HTMLElement>('confirm-delete-clear-label');
  private readonly btnConfirmDeleteClose = getRequiredElement<HTMLButtonElement>('btn-confirm-delete-close');
  private readonly btnConfirmDeleteCancel = getRequiredElement<HTMLButtonElement>('btn-confirm-delete-cancel');
  private readonly btnConfirmDeleteOk = getRequiredElement<HTMLButtonElement>('btn-confirm-delete-ok');
  private readonly btnHunteraEcoAll = getRequiredElement<HTMLButtonElement>('btn-huntera-eco-all');
  private readonly hunteraEcoAllLabelEl = getRequiredElement<HTMLElement>('huntera-eco-all-label');
  private readonly btnHunteraAlertsCfg = getRequiredElement<HTMLButtonElement>('btn-huntera-alerts-cfg');
  private readonly btnGlobalAlerts = getRequiredElement<HTMLButtonElement>('btn-global-alerts');
  private readonly hunteraAlertsCfgLabelEl = getRequiredElement<HTMLElement>('huntera-alerts-cfg-label');
  private readonly hunteraMultiSummaryEl = getRequiredElement<HTMLElement>('huntera-multi-summary');
  private readonly hunteraAlertsModalEl = getRequiredElement<HTMLElement>('huntera-alerts-modal');
  private readonly hunteraAlertsBackdropEl = getRequiredElement<HTMLElement>('huntera-alerts-backdrop');
  private readonly btnHunteraAlertsClose = getRequiredElement<HTMLButtonElement>('btn-huntera-alerts-close');
  private readonly hunteraAlertsFormEl = getRequiredElement<HTMLFormElement>('huntera-alerts-form');
  private readonly haEnabledInput = getRequiredElement<HTMLInputElement>('ha-enabled');
  private readonly haLevelUpInput = getRequiredElement<HTMLInputElement>('ha-levelup');
  private readonly haStaminaInput = getRequiredElement<HTMLInputElement>('ha-stamina');
  private readonly haPreyInput = getRequiredElement<HTMLInputElement>('ha-prey');
  private readonly haImbInput = getRequiredElement<HTMLInputElement>('ha-imb');
  private readonly haSupplyInput = getRequiredElement<HTMLInputElement>('ha-supply');
  private readonly haRareInput = getRequiredElement<HTMLInputElement>('ha-rare');
  private readonly haDiscordEnabledInput = getRequiredElement<HTMLInputElement>('ha-discord-enabled');
  private readonly haDiscordUrlInput = getRequiredElement<HTMLInputElement>('ha-discord-url');
  private readonly haDiscordDigestSelect = getRequiredElement<HTMLSelectElement>('ha-discord-digest');
  private readonly haDiscordCrashInput = getRequiredElement<HTMLInputElement>('ha-discord-crash');
  private readonly haDiscordGameNotifInput = getRequiredElement<HTMLInputElement>('ha-discord-game-notif');
  private readonly btnHaDiscordToggleVis = getRequiredElement<HTMLButtonElement>('btn-ha-discord-toggle-vis');
  private readonly btnHaDiscordTest = getRequiredElement<HTMLButtonElement>('btn-ha-discord-test');
  private readonly haFormErrorEl = getRequiredElement<HTMLElement>('ha-form-error');
  private readonly btnHaCancel = getRequiredElement<HTMLButtonElement>('btn-ha-cancel');
  private hunteraAlertsModalOpen = false;
  private readonly btnTimers = getRequiredElement<HTMLButtonElement>('btn-timers');
  private readonly timersBtnLabelEl = getRequiredElement<HTMLElement>('timers-btn-label');
  private readonly timersModalEl = getRequiredElement<HTMLElement>('timers-modal');
  private readonly timersModalBackdropEl = getRequiredElement<HTMLElement>('timers-modal-backdrop');
  private readonly btnTimersModalClose = getRequiredElement<HTMLButtonElement>('btn-timers-modal-close');
  private readonly timersAddFormEl = getRequiredElement<HTMLFormElement>('timers-add-form');
  private readonly timerLabelInput = getRequiredElement<HTMLInputElement>('timer-label-input');
  private readonly timerGameSelect = getRequiredElement<HTMLSelectElement>('timer-game-select');
  private readonly timerMinutesInput = getRequiredElement<HTMLInputElement>('timer-minutes-input');
  private readonly timersPresetBtnsEl = getRequiredElement<HTMLElement>('timers-preset-btns');
  private readonly timerRecurringInput = getRequiredElement<HTMLInputElement>('timer-recurring-input');
  private readonly timerDiscordInput = getRequiredElement<HTMLInputElement>('timer-discord-input');
  private readonly timersListEl = getRequiredElement<HTMLElement>('timers-list');
  private timersModalOpen = false;
  private readonly btnThemeToggle = getRequiredElement<HTMLButtonElement>('btn-theme-toggle');
  private readonly themeToggleIconEl = getRequiredElement<HTMLElement>('theme-toggle-icon');
  private readonly btnSettings = getRequiredElement<HTMLButtonElement>('btn-settings');
  private readonly panelLayerEl = getRequiredElement<HTMLElement>('panel-headers-layer');
  private readonly externalGamePanelEl = getRequiredElement<HTMLElement>('external-game-panel');
  private readonly externalGameDotEl = getRequiredElement<HTMLElement>('external-game-dot');
  private readonly externalGameNameEl = getRequiredElement<HTMLElement>('external-game-name');
  private readonly externalGameUrlEl = getRequiredElement<HTMLElement>('external-game-url');
  private readonly externalGameDescEl = getRequiredElement<HTMLElement>('external-game-desc');
  private readonly btnExternalLaunchGrid = getRequiredElement<HTMLButtonElement>('btn-external-launch-grid');
  private readonly btnExternalLaunchNormal = getRequiredElement<HTMLButtonElement>('btn-external-launch-normal');
  private readonly btnExternalConfigProfiles = getRequiredElement<HTMLButtonElement>('btn-external-config-profiles');
  private readonly externalGameProfilesEl = getRequiredElement<HTMLElement>('external-game-profiles');
  private readonly btnExternalSwitchEmbedded = getRequiredElement<HTMLButtonElement>('btn-external-switch-embedded');
  private readonly zoomGroupEl = this.btnZoomOut.parentElement as HTMLElement;

  private readonly livesToolbarEl = getRequiredElement<HTMLElement>('lives-toolbar');
  private readonly btnLivesLoadOnline = getRequiredElement<HTMLButtonElement>('btn-lives-load-online');
  private readonly livesLoadLabelEl = getRequiredElement<HTMLElement>('lives-load-label');
  private readonly btnLivesAuthTwitch = getRequiredElement<HTMLButtonElement>('btn-lives-auth-twitch');
  private readonly livesAuthTwitchLabelEl = getRequiredElement<HTMLElement>('lives-auth-twitch-label');
  private readonly btnLivesAuthKick = getRequiredElement<HTMLButtonElement>('btn-lives-auth-kick');
  private readonly livesAuthKickLabelEl = getRequiredElement<HTMLElement>('lives-auth-kick-label');
  private readonly livesSessionSelect = getRequiredElement<HTMLSelectElement>('lives-session-select');
  private readonly livesMaxSelect = getRequiredElement<HTMLSelectElement>('lives-max-select');
  private readonly btnLivesGamesFilter = getRequiredElement<HTMLButtonElement>('btn-lives-games-filter');
  private readonly livesGamesFilterLabelEl = getRequiredElement<HTMLElement>('lives-games-filter-label');
  private readonly livesGamesFilterHeadingEl = getRequiredElement<HTMLElement>('lives-games-filter-heading');
  private readonly livesGamesFilterChipsEl = getRequiredElement<HTMLElement>('lives-games-filter-chips');
  private readonly btnLivesGamesAll = getRequiredElement<HTMLButtonElement>('btn-lives-games-all');
  private readonly btnLivesGamesNone = getRequiredElement<HTMLButtonElement>('btn-lives-games-none');
  private readonly livesGamesModalEl = getRequiredElement<HTMLElement>('lives-games-modal');
  private readonly livesGamesModalBackdropEl = getRequiredElement<HTMLElement>('lives-games-modal-backdrop');
  private readonly btnLivesGamesModalClose = getRequiredElement<HTMLButtonElement>('btn-lives-games-modal-close');
  private readonly btnLivesGamesModalDone = getRequiredElement<HTMLButtonElement>('btn-lives-games-modal-done');
  private readonly btnLivesGamesModalAll = getRequiredElement<HTMLButtonElement>('btn-lives-games-modal-all');
  private readonly btnLivesGamesModalNone = getRequiredElement<HTMLButtonElement>('btn-lives-games-modal-none');
  private readonly livesGamesModalDescEl = getRequiredElement<HTMLElement>('lives-games-modal-desc');
  private readonly livesGamesModalListEl = getRequiredElement<HTMLElement>('lives-games-modal-list');
  private livesGamesModalOpen = false;
  private readonly livesAddForm = getRequiredElement<HTMLFormElement>('lives-add-form');
  private readonly livesAddPlatform = getRequiredElement<HTMLSelectElement>('lives-add-platform');
  private readonly livesAddInput = getRequiredElement<HTMLInputElement>('lives-add-input');
  private readonly btnLivesCatalog = getRequiredElement<HTMLButtonElement>('btn-lives-catalog');
  private readonly livesCatalogLabelEl = getRequiredElement<HTMLElement>('lives-catalog-label');
  private readonly btnLivesModeHidden = getRequiredElement<HTMLButtonElement>('btn-lives-mode-hidden');
  private readonly btnLivesModeMini = getRequiredElement<HTMLButtonElement>('btn-lives-mode-mini');
  private readonly btnLivesModeGrid = getRequiredElement<HTMLButtonElement>('btn-lives-mode-grid');
  private readonly btnLivesEco = getRequiredElement<HTMLButtonElement>('btn-lives-eco');
  private readonly livesEcoLabelEl = getRequiredElement<HTMLElement>('lives-eco-label');
  private readonly btnLivesLowQuality = getRequiredElement<HTMLButtonElement>('btn-lives-low-quality');
  private readonly livesLowQualityLabelEl = getRequiredElement<HTMLElement>('lives-low-quality-label');
  private readonly btnLivesMuteAll = getRequiredElement<HTMLButtonElement>('btn-lives-mute-all');
  private readonly btnLivesHibernate = getRequiredElement<HTMLButtonElement>('btn-lives-hibernate');
  private readonly livesHibernateLabelEl = getRequiredElement<HTMLElement>('lives-hibernate-label');
  private readonly btnLivesCloseAll = getRequiredElement<HTMLButtonElement>('btn-lives-close-all');

  private readonly livesRunningPanelEl = getRequiredElement<HTMLElement>('lives-running-panel');
  private readonly livesRunningTitleEl = getRequiredElement<HTMLElement>('lives-running-title');
  private readonly livesRunningSubtitleEl = getRequiredElement<HTMLElement>('lives-running-subtitle');
  private readonly livesRunningCardsEl = getRequiredElement<HTMLElement>('lives-running-cards');
  private readonly livesEmptyPanelEl = getRequiredElement<HTMLElement>('lives-empty-panel');
  private readonly btnLivesHeroRefresh = getRequiredElement<HTMLButtonElement>('btn-lives-hero-refresh');
  private readonly livesSourcesListEl = getRequiredElement<HTMLElement>('lives-sources-list');
  private readonly livesLastUpdatedEl = getRequiredElement<HTMLElement>('lives-last-updated');
  private readonly livesChannelsGridEl = getRequiredElement<HTMLElement>('lives-channels-grid');
  private isLoadingOnlineLives = false;
  private lastSeenLiveNotificationId = 0;
  private lastRenderedGameId: string | null = null;

  private readonly modalEl = getRequiredElement<HTMLElement>('settings-modal');
  private readonly modalBackdropEl = getRequiredElement<HTMLElement>('modal-backdrop');
  private readonly modalAppVersionEl = getRequiredElement<HTMLElement>('modal-app-version');
  private readonly btnCheckUpdates = getRequiredElement<HTMLButtonElement>('btn-check-updates');
  private readonly btnModalClose = getRequiredElement<HTMLButtonElement>('btn-modal-close');
  private readonly modalTabGames = getRequiredElement<HTMLButtonElement>('modal-tab-games');
  private readonly modalTabCatalog = getRequiredElement<HTMLButtonElement>('modal-tab-catalog');
  private readonly modalTabProfiles = getRequiredElement<HTMLButtonElement>('modal-tab-profiles');
  private readonly modalTabExtensions = getRequiredElement<HTMLButtonElement>('modal-tab-extensions');
  private readonly tabGamesEl = getRequiredElement<HTMLElement>('tab-games');
  private readonly tabCatalogEl = getRequiredElement<HTMLElement>('tab-catalog');
  private readonly catalogFilterPillsEl = getRequiredElement<HTMLElement>('catalog-filter-pills');
  private readonly catalogSearchInput = getRequiredElement<HTMLInputElement>('catalog-search-input');
  private readonly catalogGridEl = getRequiredElement<HTMLElement>('catalog-grid');
  private readonly tabProfilesEl = getRequiredElement<HTMLElement>('tab-profiles');
  private readonly tabExtensionsEl = getRequiredElement<HTMLElement>('tab-extensions');
  private readonly toggleMinimizeTray = getRequiredElement<HTMLInputElement>('toggle-minimize-tray');
  private readonly toggleLaunchLogin = getRequiredElement<HTMLInputElement>('toggle-launch-login');
  private readonly toggleAutoRecover = getRequiredElement<HTMLInputElement>('toggle-auto-recover');
  private readonly selectBgFps = getRequiredElement<HTMLSelectElement>('select-bg-fps');
  private readonly btnExtInstallArchive = getRequiredElement<HTMLButtonElement>('btn-ext-install-archive');
  private readonly btnExtInstallFolder = getRequiredElement<HTMLButtonElement>('btn-ext-install-folder');
  private readonly extensionsListEl = getRequiredElement<HTMLElement>('extensions-list');

  private readonly gamesListEl = getRequiredElement<HTMLElement>('games-list');
  private readonly btnAddGame = getRequiredElement<HTMLButtonElement>('btn-add-game');
  private readonly gameEditorForm = getRequiredElement<HTMLFormElement>('game-editor-form');
  private readonly gameNameInput = getRequiredElement<HTMLInputElement>('game-name-input');
  private readonly gameColorInput = getRequiredElement<HTMLInputElement>('game-color-input');
  private readonly gameColorHexEl = getRequiredElement<HTMLElement>('game-color-hex');
  private readonly gameUrlInput = getRequiredElement<HTMLInputElement>('game-url-input');
  private readonly gameLayoutSelect = getRequiredElement<HTMLSelectElement>('game-layout-select');
  private readonly gameLaunchModeSelect = getRequiredElement<HTMLSelectElement>('game-launch-mode-select');
  private readonly gameAutoOpenInput = getRequiredElement<HTMLInputElement>('game-auto-open-input');
  private readonly gameProfilesSummaryEl = getRequiredElement<HTMLElement>('game-profiles-summary');
  private readonly gameMaxProfilesWarningEl = getRequiredElement<HTMLElement>(
    'game-max-profiles-warning',
  );
  private readonly gameProfilesCheckboxesEl = getRequiredElement<HTMLElement>(
    'game-profiles-checkboxes',
  );
  private readonly gameFormErrorEl = getRequiredElement<HTMLElement>('game-form-error');
  private readonly btnDeleteGame = getRequiredElement<HTMLButtonElement>('btn-delete-game');
  private readonly btnCancelGames = getRequiredElement<HTMLButtonElement>('btn-cancel-games');

  private readonly profilesEditorForm = getRequiredElement<HTMLFormElement>('profiles-editor-form');
  private readonly profilesListEl = getRequiredElement<HTMLElement>('profiles-list');
  private readonly btnAddProfile = getRequiredElement<HTMLButtonElement>('btn-add-profile');
  private readonly btnExportConfig = getRequiredElement<HTMLButtonElement>('btn-export-config');
  private readonly btnImportConfig = getRequiredElement<HTMLButtonElement>('btn-import-config');
  private readonly profilesFormErrorEl = getRequiredElement<HTMLElement>('profiles-form-error');
  private readonly btnCancelProfiles = getRequiredElement<HTMLButtonElement>('btn-cancel-profiles');

  constructor(api: IdleViewerApi) {
    this.api = api;
    this.bindEvents();
  }

  async init(): Promise<void> {
    this.api.onStateChanged((nextState) => {
      this.render(nextState);
    });
    this.api.onMetricsChanged((metrics) => {
      this.renderMetrics(metrics);
    });
    const [initialState, initialMetrics] = await Promise.all([
      this.api.getState(),
      this.api.getMetrics(false).catch(() => null),
    ]);
    this.render(initialState);
    if (initialMetrics) {
      this.renderMetrics(initialMetrics);
    }
  }

  private renderMetrics(metrics: SystemMetricsSnapshot): void {
    this.lastMetrics = metrics;
    const tr = this.tr();
    const appCpu = `${Math.round(metrics.appCpuPercent)}%`;
    const appRam = formatBytesCompact(metrics.appRamBytes);
    const hubDisk = formatBytesCompact(metrics.hubDiskBytes);
    const sysUsed = formatBytesCompact(metrics.systemRamUsedBytes);
    const sysTotal = formatBytesCompact(metrics.systemRamTotalBytes);
    const sysPct =
      metrics.systemRamTotalBytes > 0
        ? Math.round((metrics.systemRamUsedBytes / metrics.systemRamTotalBytes) * 100)
        : 0;
    const diskFree =
      metrics.diskFreeBytes !== null ? formatBytesCompact(metrics.diskFreeBytes) : null;

    this.metricsCpuTextEl.textContent = `CPU ${appCpu}`;
    this.metricsRamTextEl.textContent = `RAM ${appRam}`;
    this.metricsDiskTextEl.textContent =
      metrics.hubDiskBytes > 0 ? tr.metricsDiskShort(hubDisk) : tr.metricsDiskShort('…');

    const appGb = metrics.appRamBytes / (1024 * 1024 * 1024);
    const sysCpu = metrics.systemCpuPercent;
    const isHigh = appGb >= 3.5 || sysPct >= 93 || (sysCpu !== null && sysCpu >= 90);
    const isWarn = !isHigh && (appGb >= 2.0 || sysPct >= 85 || (sysCpu !== null && sysCpu >= 75));
    this.metricsRamDotEl.classList.toggle('is-high', isHigh);
    this.metricsRamDotEl.classList.toggle('is-warn', isWarn);

    this.btnResourceMonitor.title = tr.metricsTooltip({
      appCpu,
      sysCpu,
      appRam,
      procs: metrics.appProcessCount,
      sysUsed,
      sysTotal,
      sysPct,
      hubDisk: metrics.hubDiskBytes > 0 ? hubDisk : '…',
      diskFree,
    });

    this.updatePerTabMetricsUI(metrics);
    if (this.metricsModalOpen) {
      this.renderMetricsModal(metrics);
    }
  }

  private applyEntityMetricsToPill(
    pill: HTMLElement,
    label: string,
    entity: EntityMetrics | undefined,
  ): void {
    const tr = this.tr();
    const dot = pill.querySelector<HTMLElement>('.panel-metrics-dot');
    const text = pill.querySelector<HTMLElement>('.panel-metrics-text');
    const ramBytes = entity?.ramBytes ?? 0;
    const cpuPercent = entity?.cpuPercent ?? 0;
    const active = Boolean(entity && (entity.processCount > 0 || ramBytes > 0));
    const ramStr = formatBytesCompact(ramBytes);
    const cpuStr = formatCpuCompact(cpuPercent);

    pill.classList.toggle('is-idle', !active);
    if (text) {
      text.textContent = active ? `${ramStr} · ${cpuStr}` : '—';
    }
    if (dot) {
      const mb = ramBytes / (1024 * 1024);
      const high = mb >= 800 || cpuPercent >= 35;
      const warn = !high && (mb >= 400 || cpuPercent >= 15);
      dot.classList.toggle('is-high', high);
      dot.classList.toggle('is-warn', warn);
    }
    pill.title = active
      ? tr.panelMetricsTooltip(label, cpuStr, ramStr)
      : `${label} — ${tr.tabMetricsIdleSuffix}`;
  }

  private createPanelMetricsPill(
    label: string,
    entity: EntityMetrics | undefined,
    attrName: 'data-panel-metrics' | 'data-live-metrics',
    attrKey: string,
  ): HTMLSpanElement {
    const pill = document.createElement('span');
    pill.className = 'panel-metrics-pill';
    pill.setAttribute(attrName, attrKey);
    pill.dataset.metricsLabel = label;

    const dot = document.createElement('span');
    dot.className = 'panel-metrics-dot';
    dot.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.className = 'panel-metrics-text';

    pill.append(dot, text);
    this.applyEntityMetricsToPill(pill, label, entity);
    return pill;
  }

  private updatePerTabMetricsUI(metrics: SystemMetricsSnapshot): void {
    const state = this.state;
    if (!state) return;
    const tr = this.tr();

    // 1. Active tab counter in bottom bar
    const isLives = state.activeSection === 'lives';
    const activeGame = findActiveGame(state);
    const activeTabName = isLives
      ? tr.livesTabName
      : (activeGame?.name ?? '');
    const activeEntity: EntityMetrics | undefined = isLives
      ? metrics.lives
      : activeGame
        ? metrics.byGame[activeGame.id]
        : undefined;
    const activeHasProc = Boolean(
      activeEntity && (activeEntity.processCount > 0 || activeEntity.ramBytes > 0),
    );
    const activeRam = formatBytesCompact(activeEntity?.ramBytes ?? 0);
    const activeCpu = formatCpuCompact(activeEntity?.cpuPercent ?? 0);
    const activeAccent = isLives
      ? 'var(--live-color, #ef4444)'
      : (activeGame?.accentColor ?? 'var(--accent)');

    this.tabMetricsDotEl.style.backgroundColor = activeAccent;
    this.btnTabMetrics.classList.toggle('is-idle', !activeHasProc);
    this.tabMetricsTextEl.textContent = activeHasProc
      ? tr.tabMetricsActiveLabel(activeTabName, activeCpu, activeRam)
      : `${activeTabName}: 0 MB`;
    this.btnTabMetrics.title = tr.tabMetricsTooltip(
      activeTabName,
      activeCpu,
      activeRam,
      activeHasProc,
    );

    // 2. Top-bar tab tooltips (Lives + every game tab)
    const openLivesCount = state.lives.openChannelIds.length;
    const livesBaseTip =
      openLivesCount > 0
        ? tr.livesTabTooltipOpen(openLivesCount)
        : tr.livesTabTooltipIdle;
    const livesHasProc = metrics.lives.processCount > 0 || metrics.lives.ramBytes > 0;
    this.btnLivesTab.title = livesHasProc
      ? `${livesBaseTip}\nCPU ${formatCpuCompact(metrics.lives.cpuPercent)} · RAM ${formatBytesCompact(metrics.lives.ramBytes)}`
      : livesBaseTip;

    const tabEls = this.gameTabsEl.querySelectorAll<HTMLElement>('[data-game-tab]');
    tabEls.forEach((tabEl) => {
      const gid = tabEl.dataset.gameTab;
      if (!gid) return;
      const baseTip = tabEl.dataset.baseTitle ?? '';
      const gm = metrics.byGame[gid];
      const hasProc = Boolean(gm && (gm.processCount > 0 || gm.ramBytes > 0));
      tabEl.title = hasProc && gm
        ? `${baseTip}\nCPU ${formatCpuCompact(gm.cpuPercent)} · RAM ${formatBytesCompact(gm.ramBytes)}`
        : `${baseTip}\n${tr.tabMetricsIdleSuffix}`;
    });

    // 3. In-place update of per-panel and per-live pills
    const panelPills = this.panelLayerEl.querySelectorAll<HTMLElement>('[data-panel-metrics]');
    panelPills.forEach((pill) => {
      const key = pill.dataset.panelMetrics;
      if (!key) return;
      this.applyEntityMetricsToPill(
        pill,
        pill.dataset.metricsLabel ?? key,
        metrics.byPanel[key],
      );
    });

    const livePills = document.querySelectorAll<HTMLElement>('[data-live-metrics]');
    livePills.forEach((pill) => {
      const cid = pill.dataset.liveMetrics;
      if (!cid) return;
      this.applyEntityMetricsToPill(
        pill,
        pill.dataset.metricsLabel ?? cid,
        metrics.byLive[cid],
      );
    });
  }

  private async openMetricsModal(): Promise<void> {
    if (!this.state) return;
    this.metricsModalOpen = true;
    this.metricsModalEl.classList.remove('hidden');
    if (this.lastMetrics) {
      this.renderMetricsModal(this.lastMetrics);
    }
    await this.api.setModalOpen(true);
    try {
      const fresh = await this.api.getMetrics(true);
      this.renderMetrics(fresh);
    } catch {
      // keep last cached snapshot if refresh fails
    }
  }

  private async closeMetricsModal(): Promise<void> {
    this.metricsModalOpen = false;
    this.metricsModalEl.classList.add('hidden');
    if (this.state?.modalOpen) {
      await this.api.setModalOpen(false);
    }
  }

  private async openHunteraAlertsModal(): Promise<void> {
    if (!this.state) return;
    const cfg = this.state.hunteraEco?.alerts;
    if (cfg) {
      this.haEnabledInput.checked = cfg.enabled;
      this.haLevelUpInput.checked = cfg.notifyLevelUp;
      this.haStaminaInput.value = String(cfg.staminaThresholdMin);
      this.haPreyInput.value = String(cfg.preyThresholdMin);
      this.haImbInput.value = String(cfg.imbuementThresholdMin);
      this.haSupplyInput.value = String(cfg.lowSupplyThreshold);
      this.haRareInput.value = String(cfg.rareLootMinValue);
      this.haDiscordEnabledInput.checked = cfg.discordWebhookEnabled;
      this.haDiscordUrlInput.value = cfg.discordWebhookUrl;
      this.haDiscordDigestSelect.value = String(cfg.discordDigestIntervalMin ?? 0);
      this.haDiscordCrashInput.checked = cfg.universalCrashDiscord !== false;
      this.haDiscordGameNotifInput.checked = cfg.universalNotificationsDiscord === true;
    }
    this.haDiscordUrlInput.type = 'password';
    this.haFormErrorEl.classList.add('hidden');
    this.haFormErrorEl.textContent = '';
    this.hunteraAlertsModalOpen = true;
    this.hunteraAlertsModalEl.classList.remove('hidden');
    await this.api.setModalOpen(true);
  }

  private async closeHunteraAlertsModal(): Promise<void> {
    this.hunteraAlertsModalOpen = false;
    this.hunteraAlertsModalEl.classList.add('hidden');
    if (this.state?.modalOpen) {
      await this.api.setModalOpen(false);
    }
  }

  private async openTimersModal(): Promise<void> {
    if (!this.state) return;
    this.timersModalOpen = true;
    this.populateTimerGamesSelect(this.state);
    this.renderTimersList(this.state);
    this.timersModalEl.classList.remove('hidden');
    await this.api.setModalOpen(true);
    this.timerLabelInput.focus();
  }

  private async closeTimersModal(): Promise<void> {
    this.timersModalOpen = false;
    this.timersModalEl.classList.add('hidden');
    if (this.state?.modalOpen) {
      await this.api.setModalOpen(false);
    }
  }

  private async openLivesGamesModal(): Promise<void> {
    if (!this.state) return;
    this.livesGamesModalOpen = true;
    this.renderLivesGamesFilter(this.state);
    this.livesGamesModalEl.classList.remove('hidden');
    await this.api.setModalOpen(true);
  }

  private async closeLivesGamesModal(): Promise<void> {
    this.livesGamesModalOpen = false;
    this.livesGamesModalEl.classList.add('hidden');
    if (this.state?.modalOpen) {
      await this.api.setModalOpen(false);
    }
  }

  private getActiveLivesProfileLabel(state: ViewerStateSnapshot): string {
    const pid = state.lives.sessionProfileId;
    if (!pid) return 'Isolada (Lives)';
    return state.config.profiles.find((p) => p.id === pid)?.label ?? pid;
  }

  private toggleLiveEnabledGame(gameId: string): void {
    if (!this.state) return;
    const supported = this.state.lives.supportedGameIds ?? [];
    const current = new Set(this.state.lives.enabledGameIds ?? supported);
    if (current.has(gameId)) {
      current.delete(gameId);
    } else {
      current.add(gameId);
    }
    const next = supported.filter((id) => current.has(id));
    this.runAction(this.api.livesSetEnabledGames(next.length === supported.length ? null : next));
  }

  private renderLivesGamesFilter(state: ViewerStateSnapshot): void {
    const { lives } = state;
    const supported = lives.supportedGameIds ?? [];
    const enabledSet = new Set(lives.enabledGameIds ?? supported);
    const profileLabel = this.getActiveLivesProfileLabel(state);
    const gamesById = new Map(state.config.games.map((g) => [g.id, g]));

    const isFiltered = supported.length > 0 && enabledSet.size < supported.length;
    this.btnLivesGamesFilter.classList.toggle('ctrl-btn--accent', isFiltered);
    this.livesGamesFilterLabelEl.textContent = isFiltered
      ? `Jogos (${enabledSet.size}/${supported.length})`
      : 'Jogos';

    this.livesGamesFilterHeadingEl.textContent = `🎯 Carregar lives de quais jogos (salvo em ${profileLabel}):`;
    this.livesGamesModalDescEl.textContent = `Escolha de quais jogos "Carregar Lives Online" vai buscar e abrir lives. Salvo automaticamente em: ${profileLabel}.`;

    this.livesGamesFilterChipsEl.textContent = '';
    for (const gid of supported) {
      const game = gamesById.get(gid);
      const selected = enabledSet.has(gid);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `live-game-chip${selected ? ' is-selected' : ''}`;
      chip.setAttribute('aria-pressed', String(selected));
      const dot = document.createElement('span');
      dot.className = 'live-game-chip-dot';
      dot.style.backgroundColor = game?.accentColor ?? '#3b82f6';
      const label = document.createElement('span');
      label.textContent = `${selected ? '✓ ' : ''}${game?.name ?? gid}`;
      chip.append(dot, label);
      chip.addEventListener('click', () => this.toggleLiveEnabledGame(gid));
      this.livesGamesFilterChipsEl.appendChild(chip);
    }

    if (this.livesGamesModalOpen) {
      this.livesGamesModalListEl.textContent = '';
      for (const gid of supported) {
        const game = gamesById.get(gid);
        const selected = enabledSet.has(gid);
        const row = document.createElement('label');
        row.className = 'lives-games-modal-row';
        const left = document.createElement('span');
        left.className = 'lives-games-modal-row-left';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = selected;
        cb.addEventListener('change', () => this.toggleLiveEnabledGame(gid));
        const dot = document.createElement('span');
        dot.className = 'live-game-chip-dot';
        dot.style.backgroundColor = game?.accentColor ?? '#3b82f6';
        const name = document.createElement('span');
        name.textContent = game?.name ?? gid;
        left.append(cb, dot, name);
        const src = lives.sources.find((s) => s.gameId === gid);
        const meta = document.createElement('span');
        meta.className = 'live-source-badge';
        meta.textContent = src && src.liveCount > 0 ? `${src.liveCount} ao vivo` : selected ? 'Ativo' : 'Ignorado';
        row.append(left, meta);
        this.livesGamesModalListEl.appendChild(row);
      }
    }
  }

  private populateTimerGamesSelect(state: ViewerStateSnapshot): void {
    const prev = this.timerGameSelect.value;
    this.timerGameSelect.textContent = '';
    const noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = 'Geral (sem jogo vinculado)';
    this.timerGameSelect.appendChild(noneOpt);
    for (const g of state.config.games) {
      const opt = document.createElement('option');
      opt.value = g.id;
      opt.textContent = g.name;
      this.timerGameSelect.appendChild(opt);
    }
    this.timerGameSelect.value = prev || (state.activeSection === 'games' ? state.activeGameId : '');
  }

  private renderTimersButton(state: ViewerStateSnapshot): void {
    const active = (state.timers ?? []).filter((t) => t.enabled);
    if (active.length === 0) {
      this.timersBtnLabelEl.textContent = '';
      this.timersBtnLabelEl.classList.add('hidden');
      this.btnTimers.classList.remove('timers-btn--active');
      return;
    }
    const soonest = active.reduce((best, cur) => (cur.nextFireAt < best.nextFireAt ? cur : best), active[0]);
    const remMs = Math.max(0, soonest.nextFireAt - Date.now());
    this.timersBtnLabelEl.textContent = formatHunteraDurationMs(remMs);
    this.timersBtnLabelEl.classList.remove('hidden');
    this.btnTimers.classList.add('timers-btn--active');
  }

  private renderTimersList(state: ViewerStateSnapshot): void {
    this.timersListEl.textContent = '';
    const items = state.timers ?? [];
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'huntera-empty';
      empty.textContent = 'Nenhum lembrete criado ainda. Use os atalhos acima pra criar alertas de boss, colheita ou drops.';
      this.timersListEl.appendChild(empty);
      return;
    }
    const gameNameById = new Map(state.config.games.map((g) => [g.id, g.name]));
    const now = Date.now();
    for (const timer of items) {
      const row = document.createElement('div');
      row.className = `timer-item${timer.enabled ? '' : ' timer-item--paused'}`;

      const info = document.createElement('div');
      info.className = 'timer-item-info';
      const title = document.createElement('strong');
      title.textContent = timer.label;
      const meta = document.createElement('span');
      meta.className = 'timer-item-meta';
      const parts: string[] = [];
      if (timer.gameId && gameNameById.has(timer.gameId)) {
        parts.push(gameNameById.get(timer.gameId)!);
      }
      parts.push(timer.recurring ? `a cada ${timer.intervalMinutes}m` : `${timer.intervalMinutes}m`);
      if (timer.sendToDiscord) parts.push('Discord');
      if (timer.enabled) {
        parts.push(`faltam ${formatHunteraDurationMs(Math.max(0, timer.nextFireAt - now))}`);
      } else {
        parts.push('pausado / concluído');
      }
      meta.textContent = parts.join(' · ');
      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'timer-item-actions';
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'btn btn-ghost btn-sm';
      toggleBtn.textContent = timer.enabled ? '⏸' : '▶';
      toggleBtn.title = timer.enabled ? 'Pausar' : 'Reiniciar contagem';
      toggleBtn.addEventListener('click', () => {
        this.runAction(this.api.timersToggle(timer.id));
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-sm';
      delBtn.textContent = '✕';
      delBtn.title = 'Remover lembrete';
      delBtn.addEventListener('click', () => {
        this.runAction(this.api.timersDelete(timer.id));
      });
      actions.append(toggleBtn, delBtn);

      row.append(info, actions);
      this.timersListEl.appendChild(row);
    }
  }

  private renderMetricsModal(metrics: SystemMetricsSnapshot): void {
    const state = this.state;
    if (!state) return;
    const tr = this.tr();

    this.metricsModalTitleEl.textContent = tr.metricsModalTitle;
    this.metricsModalSubtitleEl.textContent = tr.metricsModalSubtitle;
    this.metricsModalByTabHeadingEl.textContent = tr.metricsModalByTabHeading;
    this.btnMetricsModalRefresh.textContent = tr.metricsModalRefresh;
    this.btnMetricsModalClearCache.textContent = tr.ramLabel;
    this.btnMetricsModalDone.textContent = tr.metricsModalClose;

    const appCpu = formatCpuCompact(metrics.appCpuPercent);
    const appRam = formatBytesCompact(metrics.appRamBytes);
    const hubDisk = metrics.hubDiskBytes > 0 ? formatBytesCompact(metrics.hubDiskBytes) : '…';
    const sysUsed = formatBytesCompact(metrics.systemRamUsedBytes);
    const sysTotal = formatBytesCompact(metrics.systemRamTotalBytes);
    const sysPct =
      metrics.systemRamTotalBytes > 0
        ? Math.round((metrics.systemRamUsedBytes / metrics.systemRamTotalBytes) * 100)
        : 0;
    const diskFree =
      metrics.diskFreeBytes !== null ? formatBytesCompact(metrics.diskFreeBytes) : null;

    this.metricsModalSummaryEl.textContent = '';
    const summaryCards = [
      {
        label: tr.metricsModalSummaryHub,
        value: `${appRam} · CPU ${appCpu}`,
        sub: tr.metricsModalProcesses(metrics.appProcessCount),
      },
      {
        label: tr.metricsModalSummarySystem,
        value: `${sysUsed} / ${sysTotal} (${sysPct}%)`,
        sub: metrics.systemCpuPercent !== null ? `CPU ${metrics.systemCpuPercent}%` : '—',
      },
      {
        label: tr.metricsModalSummaryDisk,
        value: tr.metricsDiskShort(hubDisk),
        sub: diskFree ? `${diskFree} livres` : '—',
      },
    ];
    for (const card of summaryCards) {
      const el = document.createElement('div');
      el.className = 'metrics-summary-card';
      const lbl = document.createElement('span');
      lbl.className = 'metrics-summary-label';
      lbl.textContent = card.label;
      const val = document.createElement('strong');
      val.className = 'metrics-summary-value';
      val.textContent = card.value;
      const sub = document.createElement('span');
      sub.className = 'metrics-summary-sub';
      sub.textContent = card.sub;
      el.append(lbl, val, sub);
      this.metricsModalSummaryEl.appendChild(el);
    }

    const profileMap = new Map(state.config.profiles.map((p) => [p.id, p]));

    interface TabRowItem {
      id: string;
      name: string;
      color: string;
      isCurrent: boolean;
      ramBytes: number;
      cpuPercent: number;
      processCount: number;
      statusTag: string | null;
      children: Array<{ label: string; ramBytes: number; cpuPercent: number }>;
    }

    const rows: TabRowItem[] = [];

    // Lives tab row
    const liveChildren = state.lives.openChannelIds.map((cid) => {
      const panel = state.lives.panels[cid];
      const lm = metrics.byLive[cid];
      return {
        label: panel?.name ?? cid,
        ramBytes: lm?.ramBytes ?? 0,
        cpuPercent: lm?.cpuPercent ?? 0,
      };
    });
    rows.push({
      id: '__lives__',
      name: tr.livesTabName,
      color: '#ef4444',
      isCurrent: state.activeSection === 'lives',
      ramBytes: metrics.lives.ramBytes,
      cpuPercent: metrics.lives.cpuPercent,
      processCount: metrics.lives.processCount,
      statusTag:
        state.lives.openChannelIds.length === 0 ? tr.metricsModalUnloaded : null,
      children: liveChildren,
    });

    // Game tabs rows
    for (const game of state.config.games) {
      const gm = metrics.byGame[game.id];
      const children: Array<{ label: string; ramBytes: number; cpuPercent: number }> = [];
      for (const pid of game.profileIds) {
        const key = `${game.id}:${pid}`;
        const pm = metrics.byPanel[key];
        if (!pm || (pm.processCount === 0 && pm.ramBytes === 0)) continue;
        const prof = profileMap.get(pid);
        const shortLabel = prof?.label
          ? prof.label.replace(/\s*\([^)]*\)$/, '')
          : pid.replace('profile-', 'P');
        children.push({
          label: shortLabel,
          ramBytes: pm.ramBytes,
          cpuPercent: pm.cpuPercent,
        });
      }
      const isExternal = game.launchMode === 'external';
      const hasProc = Boolean(gm && (gm.processCount > 0 || gm.ramBytes > 0));
      rows.push({
        id: game.id,
        name: game.name,
        color: game.accentColor ?? 'var(--accent)',
        isCurrent: state.activeSection === 'games' && state.activeGameId === game.id,
        ramBytes: gm?.ramBytes ?? 0,
        cpuPercent: gm?.cpuPercent ?? 0,
        processCount: gm?.processCount ?? 0,
        statusTag: isExternal
          ? tr.metricsModalExternal
          : !hasProc
            ? tr.metricsModalUnloaded
            : null,
        children,
      });
    }

    rows.sort((a, b) => {
      if (b.ramBytes !== a.ramBytes) return b.ramBytes - a.ramBytes;
      if (b.cpuPercent !== a.cpuPercent) return b.cpuPercent - a.cpuPercent;
      return a.name.localeCompare(b.name);
    });

    const maxRam = Math.max(
      1,
      metrics.appRamBytes,
      ...rows.map((r) => r.ramBytes),
    );

    this.metricsModalTabsListEl.textContent = '';
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'metrics-tab-row';
      if (row.isCurrent) item.classList.add('is-current');
      if (row.ramBytes === 0 && row.processCount === 0) item.classList.add('is-idle');

      const top = document.createElement('div');
      top.className = 'metrics-tab-row-top';

      const left = document.createElement('div');
      left.className = 'metrics-tab-row-left';

      const dot = document.createElement('span');
      dot.className = 'metrics-tab-dot';
      dot.style.backgroundColor = row.color;

      const nameEl = document.createElement('span');
      nameEl.className = 'metrics-tab-name';
      nameEl.textContent = row.name;

      left.append(dot, nameEl);

      if (row.statusTag) {
        const tag = document.createElement('span');
        tag.className = 'metrics-tab-status';
        tag.textContent = row.statusTag;
        left.appendChild(tag);
      } else if (row.processCount > 0) {
        const procs = document.createElement('span');
        procs.className = 'metrics-tab-status';
        procs.textContent = tr.metricsModalProcesses(row.processCount);
        left.appendChild(procs);
      }

      const right = document.createElement('div');
      right.className = 'metrics-tab-row-stats';
      right.textContent =
        row.ramBytes > 0 || row.processCount > 0
          ? `${formatBytesCompact(row.ramBytes)} · CPU ${formatCpuCompact(row.cpuPercent)}`
          : '0 MB · 0%';

      top.append(left, right);
      item.appendChild(top);

      if (row.ramBytes > 0) {
        const barWrap = document.createElement('div');
        barWrap.className = 'metrics-tab-bar-track';
        const barFill = document.createElement('div');
        barFill.className = 'metrics-tab-bar-fill';
        const pct = Math.min(100, Math.max(2, Math.round((row.ramBytes / maxRam) * 100)));
        barFill.style.width = `${pct}%`;
        barFill.style.backgroundColor = row.color;
        barWrap.appendChild(barFill);
        item.appendChild(barWrap);
      }

      if (row.children.length > 0) {
        const chips = document.createElement('div');
        chips.className = 'metrics-tab-children';
        for (const child of row.children) {
          const chip = document.createElement('span');
          chip.className = 'metrics-child-chip';
          chip.textContent = `${child.label}: ${formatBytesCompact(child.ramBytes)} · ${formatCpuCompact(child.cpuPercent)}`;
          chips.appendChild(chip);
        }
        item.appendChild(chips);
      }

      this.metricsModalTabsListEl.appendChild(item);
    }
  }

  private runAction(promise: Promise<unknown>, fallbackMessage = 'Erro ao executar ação.'): void {
    void promise.catch((error: unknown) => {
      const message =
        error instanceof Error && error.message.trim().length > 0
          ? error.message.trim()
          : fallbackMessage;
      this.showToast(message);
    });
  }

  private showToast(
    message: string,
    kind: 'info' | 'error' = 'error',
    durationMs = 4500,
  ): void {
    if (!this.toastEl) {
      const toast = document.createElement('div');
      toast.className = 'action-toast hidden';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      toast.addEventListener('click', () => {
        this.hideToast();
      });
      this.bottomToastSlotEl.appendChild(toast);
      this.toastEl = toast;
    }

    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }

    this.toastEl.classList.toggle('action-toast--info', kind === 'info');
    this.toastEl.textContent = kind === 'info' ? `✓ ${message}` : `⚠ ${message}`;
    this.toastEl.title = `${message} (clique para dispensar)`;
    this.toastEl.classList.remove('hidden');

    this.toastTimer = window.setTimeout(() => {
      this.hideToast();
    }, durationMs);
  }

  private hideToast(): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (this.toastEl) {
      this.toastEl.classList.add('hidden');
      this.toastEl.textContent = '';
    }
  }

  private bindEvents(): void {
    this.btnExitFocus.addEventListener('click', () => {
      if (this.state?.activeSection === 'lives') {
        this.runAction(this.api.livesSetFocused(null));
      } else {
        this.runAction(this.api.setFocusedProfile(null));
      }
    });

    this.btnLayout.addEventListener('click', () => {
      if (!this.state) return;
      const activeGame = findActiveGame(this.state);
      if (!activeGame) return;
      const allowed = getAllowedLayoutsForCount(activeGame.profileIds.length);
      if (allowed.length <= 1) return;
      const currentIndex = allowed.indexOf(activeGame.layoutMode);
      const nextLayout = allowed[(currentIndex + 1) % allowed.length];
      this.runAction(this.api.setGameLayout(activeGame.id, nextLayout));
    });

    this.btnReloadAll.addEventListener('click', () => {
      this.runAction(this.api.reloadActiveGame());
    });

    this.btnHibernateInactive.addEventListener('click', () => {
      this.runAction(
        this.api.hibernateInactiveGames().then((count) => {
          const tr = this.tr();
          this.showToast(
            count > 0 ? tr.toastRamHibernated(count) : tr.toastRamNone,
            'info',
          );
        }),
      );
    });

    this.btnZoomOut.addEventListener('click', () => {
      this.adjustActiveGameZoom(-ZOOM_STEP);
    });

    this.btnZoomIn.addEventListener('click', () => {
      this.adjustActiveGameZoom(ZOOM_STEP);
    });

    this.zoomLabelEl.addEventListener('click', () => {
      if (!this.state) return;
      const activeGame = findActiveGame(this.state);
      if (!activeGame) return;
      this.runAction(this.api.setGameZoom(activeGame.id, 1));
    });

    this.btnGlobalMute.addEventListener('click', () => {
      this.runAction(this.api.toggleGlobalMute());
    });

    this.btnTabMetrics.addEventListener('click', () => {
      this.runAction(this.openMetricsModal());
    });

    this.btnResourceMonitor.addEventListener('click', () => {
      this.runAction(this.openMetricsModal());
    });

    this.metricsModalBackdropEl.addEventListener('click', () => {
      this.runAction(this.closeMetricsModal());
    });
    this.btnMetricsModalClose.addEventListener('click', () => {
      this.runAction(this.closeMetricsModal());
    });
    this.btnMetricsModalDone.addEventListener('click', () => {
      this.runAction(this.closeMetricsModal());
    });
    this.btnMetricsModalRefresh.addEventListener('click', () => {
      this.runAction(
        this.api.getMetrics(true).then((metrics) => {
          this.renderMetrics(metrics);
        }),
      );
    });
    this.btnMetricsModalClearCache.addEventListener('click', () => {
      this.runAction(
        this.api.hibernateInactiveGames().then(async (count) => {
          const metrics = await this.api.getMetrics(true);
          this.renderMetrics(metrics);
          const tr = this.tr();
          this.showToast(
            count > 0 ? tr.toastRamHibernated(count) : tr.toastRamNone,
            'info',
          );
        }),
      );
    });

    this.btnTimers.addEventListener('click', () => {
      this.runAction(this.openTimersModal());
    });
    this.timersModalBackdropEl.addEventListener('click', () => {
      this.runAction(this.closeTimersModal());
    });
    this.btnTimersModalClose.addEventListener('click', () => {
      this.runAction(this.closeTimersModal());
    });
    this.timersPresetBtnsEl.addEventListener('click', (event) => {
      const btn = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('button[data-min]');
      if (!btn?.dataset.min) return;
      this.timerMinutesInput.value = btn.dataset.min;
    });
    this.timersAddFormEl.addEventListener('submit', (event) => {
      event.preventDefault();
      const label = this.timerLabelInput.value.trim();
      const mins = Number(this.timerMinutesInput.value);
      if (!label || !Number.isFinite(mins) || mins < 1) {
        this.showToast('Informe o nome e os minutos do lembrete.', 'error');
        return;
      }
      this.runAction(
        this.api
          .timersAdd({
            label,
            gameId: this.timerGameSelect.value || null,
            intervalMinutes: mins,
            recurring: this.timerRecurringInput.checked,
            sendToDiscord: this.timerDiscordInput.checked,
          })
          .then((next) => {
            this.timerLabelInput.value = '';
            this.render(next);
            this.showToast(`Lembrete "${label}" criado (${mins} min).`, 'info');
          }),
      );
    });
    window.setInterval(() => {
      if (!this.state) return;
      this.renderTimersButton(this.state);
      if (this.timersModalOpen) {
        this.renderTimersList(this.state);
      }
    }, 1000);

    this.btnHunteraEcoAll.addEventListener('click', () => {
      const state = this.state;
      const activeGame = state?.config.games.find((g) => g.id === state.activeGameId);
      if (!state || !activeGame) return;
      if (isHunteraGame(activeGame)) {
        const allEco = activeGame.profileIds.every(
          (pid) => state.hunteraEco?.profiles[pid]?.enabled === true,
        );
        this.runAction(this.api.hunteraToggleAllEco(!allEco));
      } else if (isMisterFcGame(activeGame)) {
        const allEco = activeGame.profileIds.every(
          (pid) => state.misterfcEco?.profiles[pid]?.enabled === true,
        );
        this.runAction(this.api.misterfcToggleAllEco(!allEco));
      }
    });

    this.btnHunteraAlertsCfg.addEventListener('click', () => {
      this.runAction(this.openHunteraAlertsModal());
    });
    this.btnGlobalAlerts.addEventListener('click', () => {
      this.runAction(this.openHunteraAlertsModal());
    });

    this.hunteraAlertsBackdropEl.addEventListener('click', () => {
      this.runAction(this.closeHunteraAlertsModal());
    });
    this.btnHunteraAlertsClose.addEventListener('click', () => {
      this.runAction(this.closeHunteraAlertsModal());
    });
    this.btnHaCancel.addEventListener('click', () => {
      this.runAction(this.closeHunteraAlertsModal());
    });
    this.btnHaDiscordToggleVis.addEventListener('click', () => {
      this.haDiscordUrlInput.type =
        this.haDiscordUrlInput.type === 'password' ? 'text' : 'password';
    });
    this.btnHaDiscordTest.addEventListener('click', () => {
      const url = this.haDiscordUrlInput.value.trim();
      this.btnHaDiscordTest.disabled = true;
      this.runAction(
        this.api
          .hunteraTestDiscordWebhook(url)
          .then((res) => {
            if (res.ok) {
              this.showToast('Mensagem de teste enviada pro Discord!', 'info');
            } else {
              this.haFormErrorEl.textContent = res.error ?? 'Falha ao testar Webhook.';
              this.haFormErrorEl.classList.remove('hidden');
            }
          })
          .finally(() => {
            this.btnHaDiscordTest.disabled = false;
          }),
      );
    });
    this.hunteraAlertsFormEl.addEventListener('submit', (event) => {
      event.preventDefault();
      this.haFormErrorEl.classList.add('hidden');
      const discordUrl = this.haDiscordUrlInput.value.trim();
      const discordEnabled = this.haDiscordEnabledInput.checked;
      if (discordEnabled && !discordUrl) {
        this.haFormErrorEl.textContent = 'Cole a URL do Webhook do Discord antes de ativar.';
        this.haFormErrorEl.classList.remove('hidden');
        return;
      }
      this.runAction(
        this.api
          .hunteraUpdateAlertsConfig({
            enabled: this.haEnabledInput.checked,
            notifyLevelUp: this.haLevelUpInput.checked,
            staminaThresholdMin: Number(this.haStaminaInput.value) || 60,
            preyThresholdMin: Number(this.haPreyInput.value) || 10,
            imbuementThresholdMin: Number(this.haImbInput.value) || 15,
            lowSupplyThreshold: Number(this.haSupplyInput.value) || 0,
            rareLootMinValue: Number(this.haRareInput.value) || 0,
            discordWebhookEnabled: discordEnabled,
            discordWebhookUrl: discordUrl,
            discordDigestIntervalMin: Number(this.haDiscordDigestSelect.value) || 0,
            universalCrashDiscord: this.haDiscordCrashInput.checked,
            universalNotificationsDiscord: this.haDiscordGameNotifInput.checked,
          })
          .then(async (next) => {
            this.render(next);
            await this.closeHunteraAlertsModal();
            this.showToast('Alertas do Huntera salvos.', 'info');
          })
          .catch((err) => {
            this.haFormErrorEl.textContent =
              err instanceof Error ? err.message : 'Erro ao salvar alertas.';
            this.haFormErrorEl.classList.remove('hidden');
          }),
      );
    });

    this.btnHideTray.addEventListener('click', () => {
      this.runAction(this.api.hideToTray(), 'Erro ao minimizar para a bandeja.');
    });

    this.toggleMinimizeTray.addEventListener('change', () => {
      this.runAction(
        this.api.setMinimizeToTray(this.toggleMinimizeTray.checked).then(() => {
          this.showToast(
            this.toggleMinimizeTray.checked
              ? 'Fechar janela (X) agora minimiza para a bandeja.'
              : 'Fechar janela (X) agora encerra o aplicativo.',
            'info',
          );
        }),
      );
    });
    this.toggleLaunchLogin.addEventListener('change', () => {
      this.runAction(
        this.api.setLaunchAtLogin(this.toggleLaunchLogin.checked, true).then(() => {
          this.showToast(
            this.toggleLaunchLogin.checked
              ? 'Hub configurado para iniciar com o sistema (minimizado na bandeja).'
              : 'Inicialização automática com o sistema desativada.',
            'info',
          );
        }),
      );
    });
    this.toggleAutoRecover.addEventListener('change', () => {
      this.runAction(
        this.api.setAutoRecoverCrashedTabs(this.toggleAutoRecover.checked).then(() => {
          this.showToast(
            this.toggleAutoRecover.checked
              ? 'Auto-recuperação de abas crashadas ativada.'
              : 'Auto-recuperação de abas crashadas desativada.',
            'info',
          );
        }),
      );
    });
    this.selectBgFps.addEventListener('change', () => {
      const fps = Number(this.selectBgFps.value) as 0 | 5 | 15 | 30;
      this.runAction(
        this.api.setBackgroundFps(fps).then(() => {
          this.showToast(
            fps === 0
              ? 'FPS em segundo plano: padrão.'
              : `Modo Leve ativado: ${fps} FPS nas abas em segundo plano.`,
            'info',
          );
        }),
      );
    });

    this.btnExtInstallArchive.addEventListener('click', () => {
      this.runAction(
        this.api.installExtensionArchive().then((installed) => {
          if (installed) {
            this.showToast(`Extensão "${installed.name}" instalada nos perfis!`, 'info');
          }
        }),
        'Erro ao instalar extensão (.crx / .zip).',
      );
    });

    this.btnExtInstallFolder.addEventListener('click', () => {
      this.runAction(
        this.api.installExtensionFolder().then((installed) => {
          if (installed) {
            this.showToast(`Extensão "${installed.name}" instalada nos perfis!`, 'info');
          }
        }),
        'Erro ao instalar pasta de extensão.',
      );
    });

    this.btnTopUpdate.addEventListener('click', () => {
      this.runAction(this.api.installUpdate(), 'Erro ao iniciar atualização.');
    });

    this.btnUpdateApp.addEventListener('click', () => {
      const st = this.state?.update.status;
      if (st === 'available' || st === 'ready') {
        this.runAction(this.api.installUpdate(), 'Erro ao iniciar atualização.');
        return;
      }
      this.runAction(
        this.api.checkForUpdates(true).then((info) => {
          if (info.status === 'available' && info.latestVersion) {
            this.showToast(
              `Nova versão v${info.latestVersion} disponível! Clique novamente para baixar e atualizar.`,
              'info',
            );
          } else if (info.status === 'up-to-date') {
            this.showToast(`Você já está na última versão (v${info.currentVersion}).`, 'info');
          } else if (info.status === 'error' && info.error) {
            this.showToast(info.error, 'error');
          }
        }),
        'Erro ao verificar atualizações.',
      );
    });

    this.btnCheckUpdates.addEventListener('click', () => {
      if (this.state?.update.status === 'available' || this.state?.update.status === 'ready') {
        this.runAction(this.api.installUpdate(), 'Erro ao iniciar atualização.');
        return;
      }
      this.runAction(
        this.api.checkForUpdates(true).then((info) => {
          if (info.status === 'available' && info.latestVersion) {
            this.showToast(
              `Nova versão v${info.latestVersion} disponível! Clique em ⬇ Atualizar na barra inferior.`,
              'info',
            );
          } else if (info.status === 'up-to-date') {
            this.showToast(`Você já está na última versão (v${info.currentVersion}).`, 'info');
          } else if (info.status === 'error' && info.error) {
            this.showToast(info.error, 'error');
          }
        }),
        'Erro ao verificar atualizações.',
      );
    });

    this.btnThemeToggle.addEventListener('click', () => {
      const currentTheme = this.state?.config.theme === 'light' ? 'light' : 'dark';
      const nextTheme = currentTheme === 'light' ? 'dark' : 'light';
      this.runAction(this.api.setTheme(nextTheme), this.tr().errThemeToggle);
    });

    this.btnLangToggle.addEventListener('click', () => {
      const nextLang = getNextLanguage(this.currentLanguage);
      this.changeLanguage(nextLang);
    });

    this.modalLangSwitcherEl
      .querySelectorAll<HTMLButtonElement>('[data-lang-choice]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const choice = btn.dataset.langChoice as AppLanguage | undefined;
          if (choice === 'pt-BR' || choice === 'en' || choice === 'es') {
            this.changeLanguage(choice);
          }
        });
      });

    const cancelDelete = () => {
      this.runAction(this.closeDeleteGameConfirm());
    };
    this.confirmDeleteBackdropEl.addEventListener('click', cancelDelete);
    this.btnConfirmDeleteClose.addEventListener('click', cancelDelete);
    this.btnConfirmDeleteCancel.addEventListener('click', cancelDelete);
    this.btnConfirmDeleteOk.addEventListener('click', () => {
      this.runAction(this.confirmDeletePendingGame());
    });

    this.btnLivesTab.addEventListener('click', () => {
      const firstOpen = this.state?.lives.lastDiscoveredAt === null;
      this.runAction(
        this.api.setActiveSection('lives').then(() => {
          if (firstOpen) {
            return this.api.livesDiscover(false);
          }
          return undefined;
        }),
      );
    });

    this.btnTabsLeft.addEventListener('click', () => {
      this.gameTabsEl.scrollBy({ left: -220, behavior: 'smooth' });
    });

    this.btnTabsRight.addEventListener('click', () => {
      this.gameTabsEl.scrollBy({ left: 220, behavior: 'smooth' });
    });

    this.gameTabsEl.addEventListener('scroll', () => {
      this.updateTabsOverflowState();
    });

    window.addEventListener('resize', () => {
      this.updateTabsOverflowState();
      const activeTab = this.gameTabsEl.querySelector<HTMLElement>('.game-tab.active');
      activeTab?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });

    this.btnSettings.addEventListener('click', () => {
      this.runAction(this.openModal());
    });

    this.btnExternalLaunchGrid.addEventListener('click', () => {
      if (!this.state) return;
      const activeGame = findActiveGame(this.state);
      if (!activeGame) return;
      this.runAction(
        this.api.openGameInExternalBrowser(activeGame.id, null, false).then((res) => {
          this.showToast(res.message, res.isolated ? 'info' : 'error');
        }),
      );
    });

    this.btnExternalLaunchNormal.addEventListener('click', () => {
      if (!this.state) return;
      const activeGame = findActiveGame(this.state);
      if (!activeGame) return;
      const firstProfile = activeGame.profileIds[0] ?? null;
      this.runAction(
        this.api.openGameInExternalBrowser(activeGame.id, firstProfile, true).then((res) => {
          this.showToast(res.message, res.isolated ? 'info' : 'error');
        }),
      );
    });

    this.btnExternalConfigProfiles.addEventListener('click', () => {
      this.runAction(this.openModal('profiles'));
    });

    this.btnExternalSwitchEmbedded.addEventListener('click', () => {
      if (!this.state) return;
      const activeGame = findActiveGame(this.state);
      if (!activeGame) return;
      this.runAction(this.api.setGameLaunchMode(activeGame.id, 'embedded'));
    });

    this.gameLaunchModeSelect.addEventListener('change', () => {
      if (!this.gameDraft) return;
      this.gameDraft.launchMode =
        this.gameLaunchModeSelect.value === 'external' ? 'external' : 'embedded';
    });
    this.gameAutoOpenInput.addEventListener('change', () => {
      if (!this.gameDraft) return;
      this.gameDraft.autoOpenOnStart = this.gameAutoOpenInput.checked;
    });

    const triggerLoadOnlineLives = () => {
      if (this.isLoadingOnlineLives) return;
      this.isLoadingOnlineLives = true;
      this.updateLivesLoadButtonState();
      this.runAction(
        this.api
          .livesLoadOnline()
          .then((result) => {
            if (result.message) {
              this.showToast(result.message, result.openedCount > 0 || result.liveFoundCount > 0 ? 'info' : 'error');
            }
          })
          .finally(() => {
            this.isLoadingOnlineLives = false;
            this.updateLivesLoadButtonState();
          }),
        'Erro ao carregar lives online.',
      );
    };

    this.btnLivesLoadOnline.addEventListener('click', triggerLoadOnlineLives);
    this.btnGameLoadLives.addEventListener('click', () => {
      if (!this.state || this.isLoadingOnlineLives) return;
      const activeGame = findActiveGame(this.state);
      if (!activeGame) return;
      this.isLoadingOnlineLives = true;
      this.updateLivesLoadButtonState();
      this.runAction(
        this.api
          .livesLoadOnline(activeGame.id)
          .then((result) => {
            if (result.message) {
              this.showToast(
                result.message,
                result.openedCount > 0 || result.liveFoundCount > 0 ? 'info' : 'error',
              );
            }
          })
          .finally(() => {
            this.isLoadingOnlineLives = false;
            this.updateLivesLoadButtonState();
          }),
        'Erro ao buscar lives online deste jogo.',
      );
    });
    this.btnLivesHeroRefresh.addEventListener('click', () => {
      this.runAction(this.api.livesDiscover(true), 'Erro ao atualizar lista de lives.');
    });

    this.btnLivesAuthTwitch.addEventListener('click', () => {
      this.runAction(this.api.livesOpenLogin('twitch'), 'Erro ao abrir login da Twitch.');
    });

    this.btnLivesAuthKick.addEventListener('click', () => {
      this.runAction(this.api.livesOpenLogin('kick'), 'Erro ao abrir login da Kick.');
    });

    this.livesSessionSelect.addEventListener('change', () => {
      const value = this.livesSessionSelect.value;
      const nextProfileId = value === '__isolated__' ? null : value;
      this.runAction(
        this.api.livesSetSessionProfile(nextProfileId),
        'Erro ao trocar a sessão das lives.',
      );
    });

    this.livesMaxSelect.addEventListener('change', () => {
      const parsed = Number(this.livesMaxSelect.value);
      if (!Number.isInteger(parsed) || parsed < 1) return;
      this.runAction(
        this.api.livesSetMaxOpenStreams(parsed).then(() => {
          this.showToast(`Limite de lives ajustado para até ${parsed} simultâneas.`, 'info');
        }),
        'Erro ao alterar limite de lives.',
      );
    });

    this.livesAddForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const raw = this.livesAddInput.value.trim();
      if (!raw) return;
      const platform = this.livesAddPlatform.value === 'kick' ? 'kick' : 'twitch';
      this.runAction(
        this.api.livesOpenChannel(raw, platform, false).then(() => {
          this.livesAddInput.value = '';
        }),
        'Canal inválido. Informe o nome ou link da Twitch/Kick.',
      );
    });

    this.btnLivesCatalog.addEventListener('click', () => {
      if (!this.state) return;
      const hasOpenLives = this.state.lives.openChannelIds.length > 0;
      if (!hasOpenLives) {
        this.livesEmptyPanelEl.scrollTo({ top: 0, behavior: 'smooth' });
        this.runAction(this.api.livesDiscover(true));
        return;
      }
      const nextOpen = !this.state.lives.catalogOpen;
      this.runAction(
        this.api.livesSetCatalogOpen(nextOpen).then(() => {
          if (nextOpen) return this.api.livesDiscover(false);
          return undefined;
        }),
      );
    });

    this.btnLivesModeHidden.addEventListener('click', () => {
      this.runAction(this.api.livesSetLayout('hidden'));
    });

    this.btnLivesModeMini.addEventListener('click', () => {
      this.runAction(this.api.livesSetLayout('mini'));
    });

    this.btnLivesModeGrid.addEventListener('click', () => {
      this.runAction(this.api.livesSetLayout('grid'));
    });

    this.btnLivesGamesFilter.addEventListener('click', () => {
      this.runAction(this.openLivesGamesModal());
    });
    this.livesGamesModalBackdropEl.addEventListener('click', () => {
      this.runAction(this.closeLivesGamesModal());
    });
    this.btnLivesGamesModalClose.addEventListener('click', () => {
      this.runAction(this.closeLivesGamesModal());
    });
    this.btnLivesGamesModalDone.addEventListener('click', () => {
      this.runAction(this.closeLivesGamesModal());
    });
    this.btnLivesGamesAll.addEventListener('click', () => {
      this.runAction(this.api.livesSetEnabledGames(null));
    });
    this.btnLivesGamesNone.addEventListener('click', () => {
      this.runAction(this.api.livesSetEnabledGames([]));
    });
    this.btnLivesGamesModalAll.addEventListener('click', () => {
      this.runAction(this.api.livesSetEnabledGames(null));
    });
    this.btnLivesGamesModalNone.addEventListener('click', () => {
      this.runAction(this.api.livesSetEnabledGames([]));
    });

    this.btnLivesEco.addEventListener('click', () => {
      this.runAction(this.api.livesToggleEco());
    });

    this.btnLivesLowQuality.addEventListener('click', () => {
      this.runAction(
        this.api.livesToggleLowQuality().then((next) => {
          this.showToast(
            next.lives.lowQualityTwitch
              ? 'Qualidade econômica 160p ativada para Twitch.'
              : 'Qualidade automática da Twitch restaurada.',
            'info',
          );
        }),
      );
    });

    this.btnLivesMuteAll.addEventListener('click', () => {
      this.runAction(
        this.api.livesMuteAll().then(() => {
          this.showToast('Todas as lives silenciadas no navegador (players ativos).', 'info');
        }),
      );
    });

    this.btnLivesHibernate.addEventListener('click', () => {
      const hibernatedCount = this.state?.lives.hibernatedCount ?? 0;
      const openCount = this.state?.lives.openChannelIds.length ?? 0;
      if (hibernatedCount > 0 && openCount === 0) {
        this.runAction(
          this.api.livesRestoreHibernated().then((res) => {
            this.render(res.state);
          }),
        );
      } else if (openCount > 0) {
        this.runAction(
          this.api.livesHibernateAll().then((res) => {
            this.render(res.state);
          }),
        );
      }
    });

    this.btnLivesCloseAll.addEventListener('click', () => {
      this.runAction(this.api.livesCloseAll());
    });

    this.modalBackdropEl.addEventListener('click', () => {
      this.runAction(this.closeModal());
    });

    this.btnModalClose.addEventListener('click', () => {
      this.runAction(this.closeModal());
    });

    this.btnCancelGames.addEventListener('click', () => {
      this.runAction(this.closeModal());
    });

    this.btnCancelProfiles.addEventListener('click', () => {
      this.runAction(this.closeModal());
    });

    this.modalTabGames.addEventListener('click', () => {
      this.switchModalTab('games');
    });
    this.modalTabCatalog.addEventListener('click', () => {
      this.switchModalTab('catalog');
      this.ensureCatalogLoaded();
    });
    this.catalogFilterPillsEl.addEventListener('click', (event) => {
      const btn = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('button[data-cat-filter]');
      if (!btn) return;
      const val = btn.dataset.catFilter as 'all' | 'br-idle' | 'global-mmo' | 'web3' | undefined;
      if (!val) return;
      this.catalogFilter = val;
      for (const pill of this.catalogFilterPillsEl.querySelectorAll<HTMLButtonElement>('button[data-cat-filter]')) {
        const active = pill.dataset.catFilter === val;
        pill.className = `btn btn-sm ${active ? 'btn-primary' : 'btn-ghost'}`;
      }
      this.renderGameCatalog();
    });
    this.catalogSearchInput.addEventListener('input', () => {
      this.catalogQuery = this.catalogSearchInput.value.trim().toLowerCase();
      this.renderGameCatalog();
    });

    this.modalTabProfiles.addEventListener('click', () => {
      this.switchModalTab('profiles');
    });

    this.modalTabExtensions.addEventListener('click', () => {
      this.switchModalTab('extensions');
    });

    this.btnAddGame.addEventListener('click', () => {
      this.startNewGameDraft();
    });

    this.gameNameInput.addEventListener('input', () => {
      if (this.gameDraft) {
        this.gameDraft.name = this.gameNameInput.value;
      }
    });

    this.gameUrlInput.addEventListener('input', () => {
      if (this.gameDraft) {
        this.gameDraft.url = this.gameUrlInput.value;
      }
    });

    this.gameColorInput.addEventListener('input', () => {
      if (this.gameDraft) {
        this.gameDraft.accentColor = this.gameColorInput.value;
        this.gameColorHexEl.textContent = this.gameColorInput.value;
      }
    });

    this.gameLayoutSelect.addEventListener('change', () => {
      if (this.gameDraft) {
        this.gameDraft.layoutMode = this.gameLayoutSelect.value as LayoutMode;
      }
    });

    this.gameEditorForm.addEventListener('submit', (event) => {
      event.preventDefault();
      this.runAction(this.handleSaveGame());
    });

    this.btnDeleteGame.addEventListener('click', () => {
      this.runAction(this.handleDeleteGame());
    });

    this.profilesEditorForm.addEventListener('submit', (event) => {
      event.preventDefault();
      this.runAction(this.handleSaveProfiles());
    });

    this.btnAddProfile.addEventListener('click', () => {
      if (this.profileDrafts.length >= 8) {
        this.showToast('Limite máximo de 8 perfis atingido.', 'info');
        return;
      }
      let nextNum = this.profileDrafts.length + 1;
      const usedIds = new Set(this.profileDrafts.map((p) => p.id));
      while (usedIds.has(`profile-${nextNum}`)) nextNum += 1;
      this.profileDrafts.push({
        id: `profile-${nextNum}`,
        label: `Perfil ${nextNum}`,
        partition: `persist:profile-${nextNum}`,
      });
      this.renderProfilesEditor();
    });

    this.btnExportConfig.addEventListener('click', () => {
      this.runAction(
        this.api.exportConfig().then((res) => {
          if (res.canceled) return;
          if (res.ok) {
            this.showToast('Configuração exportada com sucesso (sem cookies/webhook).', 'info');
          } else {
            this.showToast(res.error ?? 'Erro ao exportar configuração.', 'error');
          }
        }),
      );
    });

    this.btnImportConfig.addEventListener('click', () => {
      this.runAction(
        this.api.importConfig().then((res) => {
          if (res.canceled) return;
          if (res.ok && res.state) {
            this.render(res.state);
            this.initModalDrafts(res.state);
            this.showToast('Configuração importada e aplicada!', 'info');
          } else {
            this.showToast(res.error ?? 'Arquivo de configuração inválido.', 'error');
          }
        }),
      );
    });

    window.addEventListener('keydown', (event) => {
      this.handleKeyDown(event);
    });
  }

  private adjustActiveGameZoom(delta: number): void {
    if (!this.state) return;
    const activeGame = findActiveGame(this.state);
    if (!activeGame) return;
    const current = getActiveGameZoom(this.state, activeGame.id);
    const next = clampZoom(current + delta);
    this.runAction(this.api.setGameZoom(activeGame.id, next));
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (!this.state) return;

    if (event.key === 'Escape') {
      if (this.pendingDeleteGame) {
        event.preventDefault();
        this.runAction(this.closeDeleteGameConfirm());
      } else if (this.timersModalOpen) {
        event.preventDefault();
        this.runAction(this.closeTimersModal());
      } else if (this.livesGamesModalOpen) {
        event.preventDefault();
        this.runAction(this.closeLivesGamesModal());
      } else if (this.hunteraAlertsModalOpen) {
        event.preventDefault();
        this.runAction(this.closeHunteraAlertsModal());
      } else if (this.metricsModalOpen) {
        event.preventDefault();
        this.runAction(this.closeMetricsModal());
      } else if (this.state.modalOpen) {
        event.preventDefault();
        this.runAction(this.closeModal());
      } else if (this.state.activeSection === 'lives' && this.state.lives.catalogOpen) {
        event.preventDefault();
        this.runAction(this.api.livesSetCatalogOpen(false));
      } else if (this.state.activeSection === 'lives' && this.state.lives.focusedChannelId !== null) {
        event.preventDefault();
        this.runAction(this.api.livesSetFocused(null));
      } else if (this.state.focusedProfileId !== null) {
        event.preventDefault();
        this.runAction(this.api.setFocusedProfile(null));
      }
      return;
    }

    if (this.state.modalOpen) {
      return;
    }

    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key === '0') {
      event.preventDefault();
      this.runAction(this.api.setActiveSection('lives'));
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && /^[1-9]$/.test(event.key)) {
      const index = Number(event.key) - 1;
      const game = this.state.config.games[index];
      if (game) {
        event.preventDefault();
        this.runAction(this.api.switchGame(game.id));
      }
    }
  }

  private get currentLanguage(): AppLanguage {
    const lang = this.state?.config.language;
    return lang === 'en' || lang === 'es' || lang === 'pt-BR' ? lang : 'pt-BR';
  }

  private tr(): RendererTranslations {
    return getTranslations(this.currentLanguage);
  }

  private changeLanguage(nextLang: AppLanguage): void {
    if (nextLang === this.currentLanguage) return;
    const targetTr = getTranslations(nextLang);
    this.runAction(
      this.api.setLanguage(nextLang).then(() => {
        this.showToast(targetTr.toastLanguageChanged(targetTr.langNative), 'info');
      }),
      this.tr().errLanguageToggle,
    );
  }

  private populateDeleteConfirmModal(game: GameConfig): void {
    const tr = this.tr();
    let host = game.url;
    try {
      host = new URL(game.url).hostname;
    } catch {
      // keep raw url fallback
    }
    this.confirmDeleteTitleEl.textContent = tr.confirmDeleteTitle(game.name);
    this.confirmDeleteMessageEl.innerHTML = tr.confirmDeleteBodyHtml(
      game.name,
      game.profileIds.length,
    );
    this.confirmDeleteClearLabelEl.innerHTML = tr.confirmDeleteClearDataHtml(host);
  }

  private async openDeleteGameConfirm(game: GameConfig): Promise<void> {
    if (!this.state) return;
    if (this.state.config.games.length <= 1) {
      this.showToast(this.tr().deleteGameKeepOne);
      return;
    }
    this.metricsModalOpen = false;
    this.metricsModalEl.classList.add('hidden');
    this.pendingDeleteGame = game;
    this.confirmDeleteClearCheckbox.checked = false;
    this.populateDeleteConfirmModal(game);
    this.confirmDeleteModalEl.classList.remove('hidden');
    await this.api.setModalOpen(true);
  }

  private async closeDeleteGameConfirm(): Promise<void> {
    this.pendingDeleteGame = null;
    this.confirmDeleteClearCheckbox.checked = false;
    this.confirmDeleteModalEl.classList.add('hidden');
    if (this.state?.modalOpen) {
      await this.api.setModalOpen(false);
    }
  }

  private async confirmDeletePendingGame(): Promise<void> {
    const target = this.pendingDeleteGame;
    if (!target) return;
    const clearData = this.confirmDeleteClearCheckbox.checked;
    this.pendingDeleteGame = null;
    this.confirmDeleteClearCheckbox.checked = false;
    this.confirmDeleteModalEl.classList.add('hidden');
    try {
      await this.api.deleteGame(target.id, clearData);
      this.showToast(
        clearData
          ? this.tr().toastGameRemovedAndCleared(target.name)
          : this.tr().toastGameRemoved(target.name),
        'info',
      );
    } finally {
      if (this.state?.modalOpen) {
        await this.api.setModalOpen(false);
      }
    }
  }

  private async openModal(initialTab: 'games' | 'profiles' | 'extensions' = 'games'): Promise<void> {
    if (!this.state) return;
    this.metricsModalOpen = false;
    this.metricsModalEl.classList.add('hidden');
    this.activeModalTab = initialTab;
    this.initModalDrafts(this.state);
    this.detectedBrowserProfiles = await this.api.listBrowserProfiles().catch(() => []);
    this.switchModalTab(initialTab);
    this.renderProfilesEditor();
    this.renderExtensionsEditor();
    await this.api.setModalOpen(true);
  }

  private async closeModal(): Promise<void> {
    this.gameDraft = null;
    this.profileDrafts = [];
    this.hideError(this.gameFormErrorEl);
    this.hideError(this.profilesFormErrorEl);
    await this.api.setModalOpen(false);
    this.btnSettings.focus();
  }

  private initModalDrafts(state: ViewerStateSnapshot): void {
    const activeGame = findActiveGame(state);
    if (activeGame) {
      this.loadGameDraft(activeGame);
    } else {
      this.startNewGameDraft();
    }
    this.profileDrafts = state.config.profiles.map((profile) => ({ ...profile }));
    this.renderModalContent();
  }

  private loadGameDraft(game: GameConfig): void {
    this.gameDraft = {
      id: game.id,
      name: game.name,
      url: game.url,
      accentColor: game.accentColor ?? '#3b82f6',
      layoutMode: game.layoutMode,
      launchMode: game.launchMode === 'external' ? 'external' : 'embedded',
      profileIds: [...game.profileIds],
      maxProfiles: game.maxProfiles,
      autoOpenOnStart: game.autoOpenOnStart === true,
    };
    this.hideError(this.gameFormErrorEl);
  }

  private startNewGameDraft(): void {
    const defaultProfile = this.state?.config.profiles[0]?.id ?? 'profile-1';
    this.gameDraft = {
      id: null,
      name: '',
      url: 'https://',
      accentColor: '#3b82f6',
      layoutMode: 'single-full',
      launchMode: 'embedded',
      profileIds: [defaultProfile],
      autoOpenOnStart: false,
    };
    this.hideError(this.gameFormErrorEl);
    this.renderGamesEditor();
    this.gameNameInput.focus();
  }

  private switchModalTab(tab: 'games' | 'catalog' | 'profiles' | 'extensions'): void {
    this.activeModalTab = tab;
    const isGames = tab === 'games';
    const isCatalog = tab === 'catalog';
    const isProfiles = tab === 'profiles';
    const isExtensions = tab === 'extensions';
    this.modalTabGames.classList.toggle('active', isGames);
    this.modalTabGames.setAttribute('aria-selected', String(isGames));
    this.modalTabCatalog.classList.toggle('active', isCatalog);
    this.modalTabCatalog.setAttribute('aria-selected', String(isCatalog));
    this.modalTabProfiles.classList.toggle('active', isProfiles);
    this.modalTabProfiles.setAttribute('aria-selected', String(isProfiles));
    this.modalTabExtensions.classList.toggle('active', isExtensions);
    this.modalTabExtensions.setAttribute('aria-selected', String(isExtensions));
    this.tabGamesEl.classList.toggle('hidden', !isGames);
    this.tabCatalogEl.classList.toggle('hidden', !isCatalog);
    this.tabProfilesEl.classList.toggle('hidden', !isProfiles);
    this.tabExtensionsEl.classList.toggle('hidden', !isExtensions);
    if (isCatalog) {
      this.ensureCatalogLoaded();
    }
  }

  private ensureCatalogLoaded(): void {
    if (this.catalogEntries.length > 0) {
      this.renderGameCatalog();
      return;
    }
    void this.api
      .getGameCatalog()
      .then((items) => {
        this.catalogEntries = items;
        this.renderGameCatalog();
      })
      .catch(() => {});
  }

  private renderGameCatalog(): void {
    const state = this.state;
    this.catalogGridEl.textContent = '';
    if (!state) return;
    const existingIds = new Set(state.config.games.map((g) => g.id));
    const existingHosts = new Set(
      state.config.games
        .map((g) => {
          try {
            return new URL(g.url).hostname.replace(/^www\./, '').toLowerCase();
          } catch {
            return '';
          }
        })
        .filter(Boolean),
    );
    const filtered = this.catalogEntries.filter((entry) => {
      if (this.catalogFilter !== 'all' && entry.category !== this.catalogFilter) return false;
      if (this.catalogQuery) {
        const hay = `${entry.name} ${entry.description} ${entry.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(this.catalogQuery)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'huntera-empty';
      empty.textContent = 'Nenhum jogo encontrado com esse filtro.';
      this.catalogGridEl.appendChild(empty);
      return;
    }

    for (const entry of filtered) {
      const entryHost = (() => {
        try {
          return new URL(entry.url).hostname.replace(/^www\./, '').toLowerCase();
        } catch {
          return '';
        }
      })();
      const installed = existingIds.has(entry.id) || (entryHost !== '' && existingHosts.has(entryHost));

      const card = document.createElement('div');
      card.className = 'catalog-card';

      const head = document.createElement('div');
      head.className = 'catalog-card-head';
      const titleWrap = document.createElement('div');
      titleWrap.className = 'catalog-card-title';
      const dot = document.createElement('span');
      dot.className = 'game-tab-dot';
      dot.style.backgroundColor = entry.accentColor;
      const name = document.createElement('strong');
      name.textContent = entry.name;
      titleWrap.append(dot, name);

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = `btn btn-sm ${installed ? 'btn-ghost' : 'btn-primary'}`;
      actionBtn.disabled = installed;
      actionBtn.textContent = installed ? '✓ Adicionado' : '+ Adicionar';
      if (!installed) {
        actionBtn.addEventListener('click', () => {
          const firstProfileId = state.config.profiles[0]?.id;
          if (!firstProfileId) return;
          const nextGame: GameConfig = {
            id: entry.id,
            name: entry.name,
            url: entry.url,
            profileIds: [firstProfileId],
            layoutMode: 'single-full',
            accentColor: entry.accentColor,
            launchMode: entry.launchMode,
            keepBackgroundFps: entry.keepBackgroundFps,
          };
          this.runAction(
            this.api.addGame(nextGame).then((next) => {
              this.render(next);
              this.renderGameCatalog();
              this.showToast(`${entry.name} adicionado ao hub!`, 'info');
            }),
          );
        });
      }
      head.append(titleWrap, actionBtn);

      const desc = document.createElement('p');
      desc.className = 'catalog-card-desc';
      desc.textContent = entry.description;

      const tagsRow = document.createElement('div');
      tagsRow.className = 'catalog-card-tags';
      for (const tag of entry.tags) {
        const pill = document.createElement('span');
        pill.className = 'huntera-meta-chip';
        pill.textContent = tag;
        tagsRow.appendChild(pill);
      }

      card.append(head, desc, tagsRow);
      this.catalogGridEl.appendChild(card);
    }
  }

  private render(nextState: ViewerStateSnapshot): void {
    const wasModalOpen = this.state?.modalOpen ?? false;
    this.state = nextState;

    if (Number.isFinite(nextState.topBarHeight) && nextState.topBarHeight > 0) {
      this.topBarEl.style.height = `${nextState.topBarHeight}px`;
    }

    if (
      nextState.lives.lastNotification &&
      nextState.lives.lastNotification.id > this.lastSeenLiveNotificationId
    ) {
      this.lastSeenLiveNotificationId = nextState.lives.lastNotification.id;
      this.showToast(
        nextState.lives.lastNotification.message,
        nextState.lives.lastNotification.kind,
      );
    }

    const isLivesSection = nextState.activeSection === 'lives';
    const activeGame = findActiveGame(nextState);
    const activeTheme = nextState.config.theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = activeTheme;

    const activeLang = this.currentLanguage;
    if (this.lastAppliedLang !== activeLang) {
      this.lastAppliedLang = activeLang;
      applyStaticTranslations(document, activeLang);
      if (this.lastMetrics) {
        this.renderMetrics(this.lastMetrics);
      }
      if (this.pendingDeleteGame) {
        this.populateDeleteConfirmModal(this.pendingDeleteGame);
      }
      if (nextState.modalOpen && !this.pendingDeleteGame) {
        this.renderGamesEditor();
        this.renderProfilesEditor();
      }
    }

    this.renderGameTabs(nextState, activeGame);
    this.renderGlobalControls(nextState, activeGame);
    this.renderLivesToolbar(nextState);

    if (isLivesSection) {
      this.externalGamePanelEl.classList.add('hidden');
      this.renderLivesWorkspace(nextState);
    } else {
      this.livesEmptyPanelEl.classList.add('hidden');
      this.livesRunningPanelEl.classList.add('hidden');
      const isExternalGame = activeGame?.launchMode === 'external' && !nextState.modalOpen;
      this.externalGamePanelEl.classList.toggle('hidden', !isExternalGame);
      if (isExternalGame && activeGame) {
        this.renderExternalGameCard(nextState, activeGame);
      }
      this.renderPanelHeaders(nextState, activeGame);
    }

    this.toggleMinimizeTray.checked = nextState.config.minimizeToTray !== false;
    this.toggleLaunchLogin.checked = nextState.config.launchAtLogin === true;
    this.toggleAutoRecover.checked = nextState.config.autoRecoverCrashedTabs !== false;
    this.selectBgFps.value = String(nextState.config.backgroundFps ?? 0);
    const showSettingsModal =
      nextState.modalOpen &&
      !this.pendingDeleteGame &&
      !this.metricsModalOpen &&
      !this.hunteraAlertsModalOpen &&
      !this.timersModalOpen &&
      !this.livesGamesModalOpen;
    this.renderTimersButton(nextState);
    if (this.timersModalOpen) {
      this.renderTimersList(nextState);
    }
    if (this.livesGamesModalOpen || nextState.activeSection === 'lives') {
      this.renderLivesGamesFilter(nextState);
    }
    if (showSettingsModal && !wasModalOpen) {
      if (!this.gameDraft || this.profileDrafts.length === 0) {
        this.initModalDrafts(nextState);
      }
      this.renderExtensionsEditor();
      this.modalEl.classList.remove('hidden');
    } else if (!showSettingsModal && wasModalOpen) {
      this.modalEl.classList.add('hidden');
      if (!this.pendingDeleteGame && !this.metricsModalOpen) {
        this.gameDraft = null;
        this.profileDrafts = [];
      }
    } else if (showSettingsModal) {
      this.renderExtensionsEditor();
      this.modalEl.classList.remove('hidden');
    } else {
      this.modalEl.classList.add('hidden');
    }
    this.confirmDeleteModalEl.classList.toggle('hidden', !this.pendingDeleteGame);
    this.metricsModalEl.classList.toggle('hidden', !this.metricsModalOpen);
    if (this.lastMetrics) {
      this.updatePerTabMetricsUI(this.lastMetrics);
      if (this.metricsModalOpen) {
        this.renderMetricsModal(this.lastMetrics);
      }
    }
  }

  private updateTabsOverflowState(): void {
    const el = this.gameTabsEl;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const hasOverflow = maxScroll > 2;
    const canScrollLeft = hasOverflow && el.scrollLeft > 2;
    const canScrollRight = hasOverflow && el.scrollLeft < maxScroll - 2;
    this.btnTabsLeft.classList.toggle('hidden', !canScrollLeft);
    this.btnTabsRight.classList.toggle('hidden', !canScrollRight);
    this.tabsScrollWrapEl.classList.toggle('has-fade-left', canScrollLeft);
    this.tabsScrollWrapEl.classList.toggle('has-fade-right', canScrollRight);
  }

  private renderGameTabs(
    state: ViewerStateSnapshot,
    activeGame: GameConfig | undefined,
  ): void {
    const tr = this.tr();
    // Fixed Lives tab pinned on the left outside the scrollable games strip
    const openLivesCount = state.lives.openChannelIds.length;
    this.btnLivesTab.classList.toggle('active', state.activeSection === 'lives');
    this.btnLivesTab.classList.toggle('has-open-lives', openLivesCount > 0);
    this.btnLivesTab.title =
      openLivesCount > 0
        ? tr.livesTabTooltipOpen(openLivesCount)
        : tr.livesTabTooltipIdle;
    this.livesTabBadgeEl.textContent = String(openLivesCount);
    this.livesTabBadgeEl.classList.toggle('hidden', openLivesCount === 0);

    const prevScrollLeft = this.gameTabsEl.scrollLeft;
    this.gameTabsEl.textContent = '';

    const canRemoveTab = state.config.games.length > 1;
    let activeTabEl: HTMLElement | null = null;
    state.config.games.forEach((game, index) => {
      const tab = document.createElement('div');
      tab.className = 'game-tab';
      tab.setAttribute('role', 'tab');
      tab.tabIndex = 0;
      tab.dataset.gameTab = game.id;
      const isActive = state.activeSection === 'games' && game.id === activeGame?.id;
      tab.setAttribute('aria-selected', String(isActive));
      if (isActive) {
        tab.classList.add('active');
        activeTabEl = tab;
      }
      if (game.accentColor) {
        tab.style.setProperty('--tab-accent', game.accentColor);
      }
      const shortcutHint = index < 9 ? ` (Ctrl+${index + 1})` : '';
      const baseTitle = tr.gameTabTitle(game.name, game.profileIds.length, shortcutHint);
      tab.dataset.baseTitle = baseTitle;
      tab.title = baseTitle;

      const dot = document.createElement('span');
      dot.className = 'game-tab-dot';

      const name = document.createElement('span');
      name.className = 'game-tab-name';
      name.textContent = game.name;

      const endSlot = document.createElement('span');
      endSlot.className = 'game-tab-end';

      const badge = document.createElement('span');
      badge.className = 'game-tab-badge';
      badge.textContent = String(game.profileIds.length);
      endSlot.appendChild(badge);

      if (canRemoveTab) {
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'game-tab-close';
        closeBtn.textContent = '×';
        closeBtn.title = tr.tabRemoveTitle(game.name);
        closeBtn.setAttribute('aria-label', tr.tabRemoveTitle(game.name));
        closeBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          this.runAction(this.openDeleteGameConfirm(game));
        });
        endSlot.appendChild(closeBtn);
      }

      tab.append(dot, name, endSlot);

      tab.addEventListener('click', () => {
        this.runAction(this.api.switchGame(game.id));
      });
      tab.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          this.runAction(this.api.switchGame(game.id));
        }
      });

      // Drag-and-drop tab reordering
      tab.draggable = true;
      tab.addEventListener('dragstart', (event) => {
        this.draggedGameId = game.id;
        tab.classList.add('is-dragging');
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', game.id);
        }
      });
      tab.addEventListener('dragover', (event) => {
        if (!this.draggedGameId || this.draggedGameId === game.id) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        tab.classList.add('is-drop-target');
      });
      tab.addEventListener('dragleave', () => {
        tab.classList.remove('is-drop-target');
      });
      tab.addEventListener('drop', (event) => {
        event.preventDefault();
        tab.classList.remove('is-drop-target');
        const sourceId = this.draggedGameId;
        this.draggedGameId = null;
        if (!sourceId || sourceId === game.id || !this.state) return;
        const ids = this.state.config.games.map((g) => g.id);
        const fromIdx = ids.indexOf(sourceId);
        const toIdx = ids.indexOf(game.id);
        if (fromIdx < 0 || toIdx < 0) return;
        ids.splice(fromIdx, 1);
        ids.splice(toIdx, 0, sourceId);
        this.runAction(this.api.reorderGames(ids));
      });
      tab.addEventListener('dragend', () => {
        this.draggedGameId = null;
        tab.classList.remove('is-dragging');
        for (const el of this.gameTabsEl.querySelectorAll('.is-drop-target')) {
          el.classList.remove('is-drop-target');
        }
      });

      this.gameTabsEl.appendChild(tab);
    });

    this.gameTabsEl.scrollLeft = prevScrollLeft;
    const currentGameKey = state.activeSection === 'games' ? (activeGame?.id ?? null) : null;
    if (currentGameKey !== this.lastRenderedGameId) {
      this.lastRenderedGameId = currentGameKey;
      if (activeTabEl) {
        const targetTab = activeTabEl as HTMLElement;
        requestAnimationFrame(() => {
          targetTab.scrollIntoView({
            block: 'nearest',
            inline: 'nearest',
          });
          this.updateTabsOverflowState();
        });
      }
    }
    this.updateTabsOverflowState();
  }

  private renderGlobalControls(
    state: ViewerStateSnapshot,
    activeGame: GameConfig | undefined,
  ): void {
    const tr = this.tr();
    const isLives = state.activeSection === 'lives';
    const isLight = state.config.theme === 'light';
    const sunIcon = this.themeToggleIconEl.querySelector('.icon-theme-sun');
    const moonIcon = this.themeToggleIconEl.querySelector('.icon-theme-moon');
    sunIcon?.classList.toggle('hidden', isLight);
    moonIcon?.classList.toggle('hidden', !isLight);
    this.btnThemeToggle.title = isLight
      ? tr.themeToDarkTitle
      : tr.themeToLightTitle;

    const update = state.update;
    this.modalAppVersionEl.textContent = `v${update.currentVersion}`;
    const hasUpdate =
      update.status === 'available' ||
      update.status === 'downloading' ||
      update.status === 'ready';
    this.btnUpdateApp.classList.remove('hidden');
    this.btnUpdateApp.classList.toggle('ctrl-btn--update', hasUpdate);
    this.btnUpdateApp.classList.toggle('ctrl-btn--version', !hasUpdate);
    this.btnUpdateApp.classList.toggle('ctrl-btn--update-pulse', update.status === 'available');
    this.btnUpdateApp.disabled = update.status === 'downloading' || update.status === 'checking';
    this.updateAppIconEl.classList.toggle('hidden', !hasUpdate);

    this.btnTopUpdate.classList.toggle('hidden', !hasUpdate);
    this.btnTopUpdate.disabled = update.status === 'downloading';

    if (update.status === 'checking') {
      this.updateAppLabelEl.textContent = tr.updateChecking;
      this.btnUpdateApp.title = tr.updateCheckingTitle;
    } else if (update.status === 'downloading') {
      this.updateAppLabelEl.textContent = `${update.downloadPercent}%`;
      this.topUpdateLabelEl.textContent = tr.topUpdateDownloading(update.downloadPercent);
      const downloadingTitle = tr.updateDownloadingTitle(
        update.latestVersion ?? '',
        update.downloadPercent,
      );
      this.btnUpdateApp.title = downloadingTitle;
      this.btnTopUpdate.title = downloadingTitle;
    } else if (update.status === 'ready') {
      const ver = update.latestVersion ?? '';
      this.updateAppLabelEl.textContent = tr.updateInstall(ver);
      this.topUpdateLabelEl.textContent = tr.topUpdateInstall(ver);
      this.btnUpdateApp.title = tr.updateInstallTitle;
      this.btnTopUpdate.title = tr.updateInstallTitle;
    } else if (update.status === 'available' && update.latestVersion) {
      this.updateAppLabelEl.textContent = tr.updateAvailable(update.latestVersion);
      this.topUpdateLabelEl.textContent = tr.topUpdateAvailable(update.latestVersion);
      const availableTitle = tr.updateAvailableTitle(update.latestVersion);
      this.btnUpdateApp.title = availableTitle;
      this.btnTopUpdate.title = availableTitle;
      if (this.lastNotifiedUpdateVersion !== update.latestVersion) {
        this.lastNotifiedUpdateVersion = update.latestVersion;
        this.showToast(tr.updateAvailableToast(update.latestVersion), 'info', 9000);
      }
    } else {
      this.updateAppLabelEl.textContent = `v${update.currentVersion}`;
      this.btnUpdateApp.title = tr.updateCurrentTitle(update.currentVersion);
    }
    this.btnCheckUpdates.disabled = update.status === 'checking' || update.status === 'downloading';
    this.btnCheckUpdates.textContent =
      update.status === 'checking'
        ? tr.checkUpdatesChecking
        : update.status === 'downloading'
          ? tr.checkUpdatesDownloading(update.downloadPercent)
          : update.status === 'available' && update.latestVersion
            ? tr.checkUpdatesAvailable(update.latestVersion)
            : tr.checkUpdatesBtn;

    const supportsGameLives =
      !isLives &&
      activeGame !== undefined &&
      (activeGame.id === 'pokeidle' ||
        activeGame.id === 'farmricochet' ||
        activeGame.id === 'uoidle' ||
        activeGame.id === 'pokeaway' ||
        activeGame.id === 'misterfc' ||
        activeGame.id === 'mineidle');
    const isHunteraActive = !isLives && isHunteraGame(activeGame);
    const isMisterFcActive = !isLives && isMisterFcGame(activeGame);
    const supportsNativeEco = isHunteraActive || isMisterFcActive;
    this.profileTogglesEl.classList.toggle('hidden', isLives);
    this.btnGameLoadLives.classList.toggle('hidden', !supportsGameLives);
    this.btnHunteraEcoAll.classList.toggle('hidden', !supportsNativeEco);
    const globalDiscordOn = Boolean(state.hunteraEco?.alerts?.discordWebhookEnabled);
    this.btnGlobalAlerts.classList.toggle('ctrl-btn--discord-on', globalDiscordOn);
    this.btnHunteraAlertsCfg.classList.toggle('hidden', !isHunteraActive);
    this.dividerGameLivesEl.classList.toggle('hidden', !supportsGameLives && !supportsNativeEco);
    if (supportsGameLives && activeGame) {
      this.btnGameLoadLives.title = tr.gameLivesBtnTitle(activeGame.name);
    }
    if (isHunteraActive && activeGame) {
      const allEco =
        activeGame.profileIds.length > 0 &&
        activeGame.profileIds.every((pid) => state.hunteraEco?.profiles[pid]?.enabled === true);
      this.hunteraEcoAllLabelEl.textContent = allEco
        ? tr.hunteraEcoAllExitBtn
        : tr.hunteraEcoAllBtn;
      this.btnHunteraEcoAll.classList.toggle('ctrl-btn--eco-active', allEco);

      const discordOn = state.hunteraEco?.alerts.discordWebhookEnabled === true;
      this.hunteraAlertsCfgLabelEl.textContent = discordOn
        ? '🔔 Discord ON'
        : tr.hunteraEcoAlertsCfgBtn;
      this.btnHunteraAlertsCfg.classList.toggle('ctrl-btn--discord-on', discordOn);

      const ecoConnected = activeGame.profileIds
        .map((pid) => state.hunteraEco?.profiles[pid])
        .filter((p): p is HunteraEcoProfileSnapshot => Boolean(p && p.enabled && p.status === 'connected'));
      if (ecoConnected.length >= 2) {
        const totalXpH = ecoConnected.reduce((s, p) => s + p.analyzer.xpPerHour, 0);
        const totalProfitH = ecoConnected.reduce((s, p) => s + p.analyzer.profitPerHour, 0);
        const sign = totalProfitH >= 0 ? '+' : '';
        this.hunteraMultiSummaryEl.textContent = `⚡ ${ecoConnected.length}× Eco · ${formatHunteraCompactNumber(totalXpH)} XP/h · ${sign}${formatHunteraCompactNumber(totalProfitH)} gp/h`;
        this.hunteraMultiSummaryEl.classList.remove('hidden');
      } else {
        this.hunteraMultiSummaryEl.classList.add('hidden');
      }
    } else if (isMisterFcActive && activeGame) {
      const allEco =
        activeGame.profileIds.length > 0 &&
        activeGame.profileIds.every((pid) => state.misterfcEco?.profiles[pid]?.enabled === true);
      this.hunteraEcoAllLabelEl.textContent = allEco
        ? tr.hunteraEcoAllExitBtn
        : tr.hunteraEcoAllBtn;
      this.btnHunteraEcoAll.classList.toggle('ctrl-btn--eco-active', allEco);

      const mfcConnected = activeGame.profileIds
        .map((pid) => state.misterfcEco?.profiles[pid])
        .filter((p): p is MisterFcEcoProfileSnapshot => Boolean(p && p.enabled && p.status === 'connected'));
      if (mfcConnected.length >= 2) {
        const totalCoins = mfcConnected.reduce((s, p) => s + p.wallet.coins, 0);
        const totalTrain = mfcConnected.reduce((s, p) => s + p.training.used, 0);
        this.hunteraMultiSummaryEl.textContent = `⚡ ${mfcConnected.length}× Eco · ${formatHunteraCompactNumber(totalCoins)} Coins · ${totalTrain} em treino`;
        this.hunteraMultiSummaryEl.classList.remove('hidden');
      } else {
        this.hunteraMultiSummaryEl.classList.add('hidden');
      }
    } else {
      this.hunteraMultiSummaryEl.classList.add('hidden');
    }
    const hasFocus = isLives
      ? state.lives.focusedChannelId !== null
      : state.focusedProfileId !== null;
    this.btnExitFocus.classList.toggle('hidden', !hasFocus);
    this.dividerGamesActionsEl.classList.toggle('hidden', isLives);
    this.btnLayout.classList.toggle('hidden', isLives || hasFocus);
    const isExternalGame = !isLives && activeGame?.launchMode === 'external';
    this.btnReloadAll.classList.toggle('hidden', isLives || isExternalGame);
    this.zoomGroupEl.classList.toggle('hidden', isLives || isExternalGame);
    this.btnGlobalMute.classList.toggle('hidden', isLives);
    this.livesTopControlsEl.classList.toggle('hidden', !isLives);

    if (isLives) return;

    this.renderProfileToggles(state, activeGame);

    if (activeGame) {
      const allowedLayouts = getAllowedLayoutsForCount(activeGame.profileIds.length);
      const layoutInfo = tr.layouts[activeGame.layoutMode] ?? {
        short: activeGame.layoutMode,
        full: activeGame.layoutMode,
      };
      this.layoutLabelEl.textContent = layoutInfo.short;
      this.btnLayout.disabled = allowedLayouts.length <= 1;
      this.btnLayout.title =
        allowedLayouts.length > 1
          ? tr.layoutTitleSwitch(layoutInfo.full)
          : tr.layoutTitleFixed(layoutInfo.full);

      const zoom = getActiveGameZoom(state, activeGame.id);
      this.zoomLabelEl.textContent = formatZoomPercent(zoom);
      this.btnZoomOut.disabled = zoom <= ZOOM_MIN;
      this.btnZoomIn.disabled = zoom >= ZOOM_MAX;
    } else {
      this.btnLayout.disabled = true;
      this.zoomLabelEl.textContent = '100%';
    }

    const muted = state.config.globalMuted;
    this.btnGlobalMute.classList.toggle('ctrl-btn--muted', muted);
    const soundOnIcon = this.globalMuteIconEl.querySelector('.icon-sound-on');
    const soundOffIcon = this.globalMuteIconEl.querySelector('.icon-sound-off');
    soundOnIcon?.classList.toggle('hidden', muted);
    soundOffIcon?.classList.toggle('hidden', !muted);
    this.globalMuteLabelEl.textContent = muted ? tr.mutedLabel : tr.soundLabel;
    this.btnGlobalMute.title = muted
      ? tr.globalMuteTitleOn
      : tr.globalMuteTitleOff;
  }

  private renderProfileToggles(
    state: ViewerStateSnapshot,
    activeGame: GameConfig | undefined,
  ): void {
    this.profileTogglesEl.textContent = '';
    if (!activeGame) return;

    const activeIds = new Set(activeGame.profileIds);
    const maxAllowed = activeGame.maxProfiles ?? 4;

    state.config.profiles.forEach((profile, index) => {
      const isOn = activeIds.has(profile.id);
      const isLastOn = isOn && activeGame.profileIds.length <= 1;
      const reachedMax = !isOn && activeGame.profileIds.length >= maxAllowed;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = isOn ? 'profile-toggle-btn is-active' : 'profile-toggle-btn';
      btn.textContent = `P${index + 1}`;
      btn.disabled = isLastOn || reachedMax;
      btn.setAttribute('aria-pressed', String(isOn));
      btn.title = isLastOn
        ? this.tr().profileToggleLastTitle(profile.label)
        : reachedMax
          ? this.tr().profileToggleMaxTitle(profile.label, maxAllowed)
          : isOn
            ? this.tr().profileToggleOffTitle(profile.label, activeGame.name)
            : this.tr().profileToggleOnTitle(profile.label, activeGame.name);

      btn.addEventListener('click', () => {
        this.toggleProfileInActiveGame(activeGame, profile.id);
      });
      this.profileTogglesEl.appendChild(btn);
    });
  }

  private toggleProfileInActiveGame(game: GameConfig, profileId: ProfileId): void {
    if (!this.state) return;
    const isCurrentlyOn = game.profileIds.includes(profileId);
    let nextProfileIds: ProfileId[];

    if (isCurrentlyOn) {
      if (game.profileIds.length <= 1) {
        this.showToast(this.tr().toastKeepOneProfile);
        return;
      }
      nextProfileIds = game.profileIds.filter((id) => id !== profileId);
    } else {
      const maxAllowed = game.maxProfiles ?? 4;
      if (game.profileIds.length >= maxAllowed) {
        this.showToast(this.tr().toastMaxProfiles(maxAllowed));
        return;
      }
      const order = new Map(this.state.config.profiles.map((p, idx) => [p.id, idx]));
      nextProfileIds = [...game.profileIds, profileId].sort(
        (a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99),
      );
    }

    const allowedLayouts = getAllowedLayoutsForCount(nextProfileIds.length);
    const nextLayout = allowedLayouts.includes(game.layoutMode)
      ? game.layoutMode
      : getDefaultLayoutForCount(nextProfileIds.length);

    this.runAction(
      this.api.updateGame({
        ...game,
        profileIds: nextProfileIds,
        layoutMode: nextLayout,
      }),
    );
  }

  private updateLivesLoadButtonState(): void {
    const tr = this.tr();
    const busy = this.isLoadingOnlineLives || Boolean(this.state?.lives.isDiscovering);
    this.btnLivesLoadOnline.disabled = busy;
    this.btnGameLoadLives.disabled = busy;
    this.livesLoadLabelEl.textContent = busy
      ? tr.livesLoadOnlineSearching
      : tr.livesLoadOnline;
    this.gameLoadLivesLabelEl.textContent = busy ? tr.gameLivesSearching : tr.gameLivesBtn;
  }

  private renderLivesToolbar(state: ViewerStateSnapshot): void {
    const tr = this.tr();
    const isLives = state.activeSection === 'lives';
    this.livesToolbarEl.classList.toggle('hidden', !isLives);
    if (!isLives) return;

    const { lives } = state;
    this.updateLivesLoadButtonState();

    const twitchAuthed = lives.auth.twitch === 'authenticated';
    this.btnLivesAuthTwitch.classList.toggle('is-auth', twitchAuthed);
    this.livesAuthTwitchLabelEl.textContent = twitchAuthed ? 'Twitch ✓' : tr.livesTwitchLogin;

    const kickAuthed = lives.auth.kick === 'authenticated';
    this.btnLivesAuthKick.classList.toggle('is-auth', kickAuthed);
    this.livesAuthKickLabelEl.textContent = kickAuthed ? 'Kick ✓' : tr.livesKickLogin;

    const selectedSessionValue = lives.sessionProfileId ?? '__isolated__';
    const desiredOptions: Array<{ value: string; label: string }> = [
      ...state.config.profiles.map((profile, idx) => ({
        value: profile.id,
        label: tr.livesSessionProfile(idx + 1),
      })),
      { value: '__isolated__', label: tr.livesSessionIsolated },
    ];
    const currentSignature = [...this.livesSessionSelect.options]
      .map((opt) => `${opt.value}:${opt.textContent}`)
      .join('|');
    const nextSignature = desiredOptions.map((o) => `${o.value}:${o.label}`).join('|');
    if (currentSignature !== nextSignature) {
      this.livesSessionSelect.textContent = '';
      for (const optData of desiredOptions) {
        const opt = document.createElement('option');
        opt.value = optData.value;
        opt.textContent = optData.label;
        this.livesSessionSelect.appendChild(opt);
      }
    }
    if (this.livesSessionSelect.value !== selectedSessionValue) {
      this.livesSessionSelect.value = selectedSessionValue;
    }

    const presetMaxValues = [2, 4, 6, 8, 10, 12];
    const nearestMax =
      presetMaxValues.find((v) => v >= lives.maxOpenStreams) ?? 12;
    if (this.livesMaxSelect.value !== String(nearestMax)) {
      this.livesMaxSelect.value = String(nearestMax);
    }

    const liveNowCount = lives.discoveredChannels.filter((c) => c.live === true).length;
    const hasOpenLives = lives.openChannelIds.length > 0;
    const showingCatalog = !hasOpenLives || lives.catalogOpen;
    const showingBackToLives = lives.catalogOpen && hasOpenLives;
    this.btnLivesCatalog.classList.toggle('ctrl-btn--accent', showingCatalog);
    this.btnLivesCatalog.disabled = false;
    this.livesCatalogLabelEl.textContent = showingBackToLives
      ? tr.livesBackToLives
      : liveNowCount > 0
        ? tr.livesChannelsLiveBtn(liveNowCount)
        : tr.livesChannelsBtn;

    this.btnLivesModeHidden.classList.toggle('is-active', lives.layoutMode === 'hidden');
    this.btnLivesModeMini.classList.toggle('is-active', lives.layoutMode === 'mini');
    this.btnLivesModeGrid.classList.toggle('is-active', lives.layoutMode === 'grid');

    const ecoOn = lives.ecoMode !== false;
    this.btnLivesEco.classList.toggle('ctrl-btn--eco-on', ecoOn);
    this.livesEcoLabelEl.textContent = ecoOn ? '⚡ Eco ✓' : '⚡ Eco';

    this.btnLivesLowQuality.classList.toggle('ctrl-btn--eco-on', lives.lowQualityTwitch);
    this.livesLowQualityLabelEl.textContent = lives.lowQualityTwitch ? '160p ✓' : 'Auto';

    const hibernatedCount = lives.hibernatedCount ?? 0;
    const canRestore = hibernatedCount > 0 && lives.openChannelIds.length === 0;
    this.btnLivesHibernate.disabled = !canRestore && lives.openChannelIds.length === 0;
    this.btnLivesHibernate.classList.toggle('ctrl-btn--accent', canRestore);
    this.livesHibernateLabelEl.textContent = canRestore
      ? `▶ Restaurar (${hibernatedCount})`
      : '💤 0 MB';

    this.btnLivesCloseAll.disabled = lives.openChannelIds.length === 0;
    this.btnLivesMuteAll.disabled = lives.openChannelIds.length === 0;
  }

  private renderLivesWorkspace(state: ViewerStateSnapshot): void {
    const { lives } = state;
    const hasOpen = lives.openChannelIds.length > 0;
    const showCatalog = (!hasOpen || lives.catalogOpen) && !state.modalOpen;
    this.panelLayerEl.textContent = '';

    if (showCatalog || state.modalOpen) {
      this.livesRunningPanelEl.classList.add('hidden');
      this.livesEmptyPanelEl.classList.toggle('hidden', state.modalOpen);
      if (!state.modalOpen) {
        this.renderLivesDiscoveryPanel(lives);
      }
      return;
    }

    this.livesEmptyPanelEl.classList.add('hidden');

    const showRunningBackdrop =
      lives.focusedChannelId === null &&
      (lives.layoutMode === 'hidden' || lives.layoutMode === 'mini');
    this.livesRunningPanelEl.classList.toggle('hidden', !showRunningBackdrop);
    this.livesRunningPanelEl.classList.toggle('is-mini-bg', lives.layoutMode === 'mini');
    if (showRunningBackdrop) {
      this.renderLivesRunningCards(lives);
    }

    for (const rect of lives.panelRects) {
      this.panelLayerEl.appendChild(this.buildLivePanelCell(lives, rect));
    }
  }

  private describePlayerStatus(panel: LivesSnapshot['panels'][string] | undefined): {
    label: string;
    className: string;
  } {
    const tr = this.tr();
    if (!panel) return { label: tr.livesStatusLoading, className: 'live-player-badge--muted' };
    if (panel.isCrashed || panel.errorText) {
      return { label: tr.livesStatusError, className: 'live-player-badge--warn' };
    }
    if (panel.playerStatus === 'playing') {
      return {
        label: panel.isMuted ? tr.livesStatusPlayingMuted : tr.livesStatusPlayingSound,
        className: 'live-player-badge--playing',
      };
    }
    if (panel.playerStatus === 'player-muted') {
      return {
        label: tr.livesStatusPlayerMuted,
        className: 'live-player-badge--warn',
      };
    }
    if (panel.playerStatus === 'paused') {
      return {
        label: tr.livesStatusPaused,
        className: 'live-player-badge--warn',
      };
    }
    return {
      label: panel.isMuted ? tr.livesStatusLoadingMuted : tr.livesStatusLoading,
      className: 'live-player-badge--muted',
    };
  }

  private renderLivesRunningCards(lives: LivesSnapshot): void {
    const tr = this.tr();
    const isHiddenMode = lives.layoutMode === 'hidden';
    this.livesRunningTitleEl.textContent = isHiddenMode
      ? tr.livesRunningHiddenTitle(lives.openChannelIds.length)
      : tr.livesRunningMiniTitle(lives.openChannelIds.length);
    this.livesRunningSubtitleEl.textContent = isHiddenMode
      ? tr.livesRunningHiddenSubtitle
      : tr.livesRunningMiniSubtitle;

    this.livesRunningCardsEl.textContent = '';
    for (const channelId of lives.openChannelIds) {
      const panel = lives.panels[channelId];
      if (!panel) continue;

      const card = document.createElement('div');
      card.className = 'live-running-card';

      const top = document.createElement('div');
      top.className = 'live-running-card-top';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'live-running-card-title';

      const plat = document.createElement('span');
      plat.className = `live-platform-pill live-platform-pill--${panel.platform}`;
      plat.textContent = panel.platform === 'twitch' ? 'Twitch' : 'Kick';

      const name = document.createElement('span');
      name.className = 'live-channel-name';
      name.textContent = panel.name;

      titleWrap.append(plat, name);
      for (const gid of panel.gameIds) {
        titleWrap.appendChild(createGameBadgePill(gid));
      }

      top.appendChild(titleWrap);

      const statusRow = document.createElement('div');
      statusRow.className = 'live-running-card-status-row';
      const statusInfo = this.describePlayerStatus(panel);
      const statusBadge = document.createElement('span');
      statusBadge.className = `live-player-badge ${statusInfo.className}`;
      statusBadge.textContent = statusInfo.label;
      const liveCardMetricsPill = this.createPanelMetricsPill(
        panel.name,
        this.lastMetrics?.byLive[channelId],
        'data-live-metrics',
        channelId,
      );
      statusRow.append(statusBadge, liveCardMetricsPill);

      const actions = document.createElement('div');
      actions.className = 'live-running-card-actions';

      const focusBtn = document.createElement('button');
      focusBtn.type = 'button';
      focusBtn.className = 'btn btn-live-cta';
      focusBtn.textContent = '⛶ Ver / Chat';
      focusBtn.addEventListener('click', () => {
        this.runAction(this.api.livesSetFocused(channelId));
      });

      const muteBtn = createPanelButton(
        panel.isMuted ? '🔇' : '🔊',
        panel.isMuted ? 'Ativar áudio no app' : 'Silenciar no navegador',
        panel.isMuted ? 'panel-btn--muted' : null,
        () => this.runAction(this.api.livesToggleMute(channelId)),
      );

      const pinBtn = createPanelButton(
        '📌',
        panel.pinned ? 'Desafixar' : 'Fixar favorito',
        panel.pinned ? 'panel-btn--pin is-pinned' : 'panel-btn--pin',
        () => this.runAction(this.api.livesTogglePin(channelId)),
      );

      const reloadBtn = createPanelButton('↻', 'Recarregar', null, () =>
        this.runAction(this.api.livesReloadChannel(channelId)),
      );

      const externalBtn = createPanelButton('↗', 'Abrir no navegador padrão (Chrome/Edge)', null, () =>
        this.runAction(this.api.livesOpenExternal(channelId), 'Erro ao abrir no navegador.'),
      );

      const closeBtn = createPanelButton('✕', 'Fechar live', 'panel-btn--close', () =>
        this.runAction(this.api.livesCloseChannel(channelId)),
      );

      actions.append(focusBtn, muteBtn, pinBtn, reloadBtn, externalBtn, closeBtn);
      card.append(top, statusRow, actions);
      this.livesRunningCardsEl.appendChild(card);
    }
  }

  private renderLivesDiscoveryPanel(lives: LivesSnapshot): void {
    this.livesSourcesListEl.textContent = '';
    if (lives.sources.length === 0) {
      const activeIds = new Set((this.state?.config.games ?? []).map((g) => g.id));
      const defaults = [
        { id: 'pokeidle', name: 'PokeIdle', msg: 'Clique em "Carregar Lives Online" para detectar parceiros ao vivo.' },
        { id: 'farmricochet', name: 'Farm Ricochet', msg: 'Usa sua sessão logada do jogo para listar canais da Twitch e Kick.' },
        { id: 'uoidle', name: 'UOIdle', msg: 'Detecta lives oficiais na Kick e na Twitch.' },
        { id: 'pokeaway', name: 'Poke Away', msg: 'Detecta parceiros ao vivo na Twitch e na Kick pela aba aberta do jogo.' },
        { id: 'misterfc', name: 'MisterFC', msg: 'Detecta streamers parceiros oficiais na Twitch pela aba aberta do jogo.' },
        { id: 'mineidle', name: 'MineIdle', msg: 'Monitora os canais parceiros oficiais na Twitch e na Kick.' },
      ].filter((item) => activeIds.size === 0 || activeIds.has(item.id));
      for (const item of defaults) {
        const card = document.createElement('div');
        card.className = 'live-source-card';
        const top = document.createElement('div');
        top.className = 'live-source-card-top';
        const name = document.createElement('span');
        name.className = 'live-source-name';
        name.textContent = item.name;
        const badge = document.createElement('span');
        badge.className = 'live-source-badge';
        badge.textContent = 'Pronto';
        top.append(name, badge);
        const msg = document.createElement('div');
        msg.className = 'live-source-msg';
        msg.textContent = item.msg;
        card.append(top, msg);
        this.livesSourcesListEl.appendChild(card);
      }
    } else {
      for (const src of lives.sources) {
        const card = document.createElement('div');
        card.className = 'live-source-card';
        const top = document.createElement('div');
        top.className = 'live-source-card-top';
        const name = document.createElement('span');
        name.className = 'live-source-name';
        name.textContent = src.gameName;
        const badge = document.createElement('span');
        badge.className =
          src.liveCount > 0
            ? 'live-source-badge is-live'
            : src.status === 'ok'
              ? 'live-source-badge'
              : 'live-source-badge is-warn';
        badge.textContent =
          src.liveCount > 0
            ? `${src.liveCount} ao vivo`
            : src.status === 'ok'
              ? `${src.totalCount} parceiro(s)`
              : src.status === 'auth-required'
                ? 'Login no jogo'
                : src.status === 'waiting-game'
                  ? 'Abrir jogo'
                  : 'Indisponível';
        top.append(name, badge);
        const msg = document.createElement('div');
        msg.className = 'live-source-msg';
        msg.textContent = src.message ?? '';
        card.append(top, msg);
        this.livesSourcesListEl.appendChild(card);
      }
    }

    if (lives.lastDiscoveredAt) {
      const timeStr = new Date(lives.lastDiscoveredAt).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      this.livesLastUpdatedEl.textContent = `Última verificação: ${timeStr}`;
    } else {
      this.livesLastUpdatedEl.textContent = '';
    }

    this.livesChannelsGridEl.textContent = '';
    if (lives.discoveredChannels.length === 0) {
      const note = document.createElement('div');
      note.className = 'live-empty-note';
      note.textContent =
        'Nenhum canal carregado ainda. Clique em "Carregar Lives Online" acima ou adicione qualquer canal da Twitch/Kick na barra superior.';
      this.livesChannelsGridEl.appendChild(note);
      return;
    }

    for (const channel of lives.discoveredChannels) {
      this.livesChannelsGridEl.appendChild(this.buildDiscoveredChannelCard(channel));
    }
  }

  private buildDiscoveredChannelCard(channel: LiveChannel): HTMLElement {
    const realGames = channel.gameIds.filter((gid) => gid !== 'manual');
    const isMultiGame = realGames.length >= 2;
    const card = document.createElement('div');
    card.className = 'live-channel-card';
    if (channel.live === true) card.classList.add('is-live');
    if (isMultiGame) card.classList.add('is-multi-game');

    const top = document.createElement('div');
    top.className = 'live-channel-card-top';

    const name = document.createElement('span');
    name.className = 'live-channel-name';
    name.textContent = channel.name;
    name.title = channel.url;

    const plat = document.createElement('span');
    plat.className = `live-platform-pill live-platform-pill--${channel.platform}`;
    plat.textContent = channel.platform === 'twitch' ? 'Twitch' : 'Kick';

    top.append(name, plat);

    const meta = document.createElement('div');
    meta.className = 'live-channel-meta';

    if (channel.live === true) {
      const livePill = document.createElement('span');
      livePill.className = 'live-status-pill live-status-pill--online';
      livePill.textContent =
        typeof channel.viewers === 'number' ? `AO VIVO · ${channel.viewers}` : 'AO VIVO';
      meta.appendChild(livePill);
    } else if (channel.live === false) {
      const offPill = document.createElement('span');
      offPill.className = 'live-status-pill live-status-pill--offline';
      offPill.textContent = 'Offline';
      meta.appendChild(offPill);
    }

    if (isMultiGame) {
      const multiPill = document.createElement('span');
      multiPill.className = 'live-multi-game-pill';
      multiPill.textContent = `★ ${realGames.length} jogos`;
      multiPill.title = `Parceiro em ${realGames.length} jogos ao mesmo tempo`;
      meta.appendChild(multiPill);
    }

    for (const gid of channel.gameIds) {
      meta.appendChild(createGameBadgePill(gid));
    }

    const actions = document.createElement('div');
    actions.className = 'live-channel-actions';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = channel.live === true ? 'btn btn-live-cta' : 'btn btn-secondary';
    openBtn.textContent = 'Abrir Live';
    openBtn.addEventListener('click', () => {
      this.runAction(this.api.livesOpenChannelById(channel.id));
    });

    const externalBtn = document.createElement('button');
    externalBtn.type = 'button';
    externalBtn.className = 'panel-btn';
    externalBtn.textContent = '↗';
    externalBtn.title = 'Abrir no navegador padrão (Chrome/Edge)';
    externalBtn.addEventListener('click', () => {
      this.runAction(this.api.livesOpenExternal(channel.id), 'Erro ao abrir no navegador.');
    });

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = channel.pinned ? 'panel-btn panel-btn--pin is-pinned' : 'panel-btn panel-btn--pin';
    pinBtn.textContent = '📌';
    pinBtn.title = channel.pinned ? 'Remover dos favoritos' : 'Fixar nos favoritos';
    pinBtn.addEventListener('click', () => {
      this.runAction(this.api.livesTogglePin(channel.id));
    });

    actions.append(openBtn, externalBtn, pinBtn);
    card.append(top, meta, actions);
    return card;
  }

  private buildLivePanelCell(lives: LivesSnapshot, rect: LivePanelRect): HTMLElement {
    const panel = lives.panels[rect.channelId];
    const isFocused = lives.focusedChannelId === rect.channelId;
    const hasError = Boolean(panel?.isCrashed || panel?.errorText);
    const platform: LivePlatform = panel?.platform ?? 'twitch';

    const cell = document.createElement('div');
    cell.className = 'panel-cell';
    if (isFocused) cell.classList.add('panel-cell--focused');
    if (hasError) cell.classList.add('panel-cell--error');
    if (rect.width < 340) cell.classList.add('panel-cell--compact-live');
    cell.style.setProperty('--panel-accent', platform === 'twitch' ? '#9146ff' : '#53fc18');
    cell.style.left = `${rect.x}px`;
    cell.style.top = `${rect.y}px`;
    cell.style.width = `${rect.width}px`;
    cell.style.height = `${rect.height}px`;

    const header = document.createElement('div');
    header.className = hasError ? 'panel-header panel-header--error' : 'panel-header';
    header.style.height = `${rect.headerHeight}px`;

    const left = document.createElement('div');
    left.className = 'panel-header-left';

    const platPill = document.createElement('span');
    platPill.className = `live-platform-pill live-platform-pill--${platform}`;
    platPill.textContent = platform === 'twitch' ? 'Twitch' : 'Kick';

    const nameEl = document.createElement('span');
    nameEl.className = 'panel-profile-name';
    nameEl.textContent = panel?.name ?? rect.channelId;
    nameEl.title = panel?.url ?? '';

    left.append(platPill, nameEl);

    for (const gid of panel?.gameIds ?? []) {
      left.appendChild(createGameBadgePill(gid));
    }

    if (panel?.playerStatus === 'paused' || panel?.playerStatus === 'player-muted') {
      const warnPill = document.createElement('span');
      warnPill.className = 'panel-muted-pill';
      warnPill.textContent =
        panel.playerStatus === 'paused' ? '⚠ Pausado' : '⚠ Mudo no site';
      warnPill.title = 'Clique em ⛶ para verificar ou despausar o player';
      left.appendChild(warnPill);
    } else if (panel?.isMuted) {
      const mutedPill = document.createElement('span');
      mutedPill.className = 'panel-muted-pill';
      mutedPill.textContent =
        panel.playerStatus === 'playing' ? '🟢 Mudo no app' : '🔇 App mudo';
      mutedPill.title = 'Silenciado no navegador (o player continua rodando sem mutar o site)';
      left.appendChild(mutedPill);
    }

    const actions = document.createElement('div');
    actions.className = 'panel-actions';

    actions.appendChild(
      this.createPanelMetricsPill(
        panel?.name ?? rect.channelId,
        this.lastMetrics?.byLive[rect.channelId],
        'data-live-metrics',
        rect.channelId,
      ),
    );

    actions.appendChild(
      createPanelButton(
        '📌',
        panel?.pinned ? 'Desafixar canal' : 'Fixar canal nos favoritos',
        panel?.pinned ? 'panel-btn--pin panel-btn--secondary is-pinned' : 'panel-btn--pin panel-btn--secondary',
        () => {
          this.runAction(this.api.livesTogglePin(rect.channelId));
        },
      ),
    );

    actions.appendChild(
      createPanelButton(
        panel?.isMuted ? '🔇' : '🔊',
        panel?.isMuted
          ? 'Ativar áudio desta live no app'
          : 'Silenciar esta live no navegador (mantém o player rodando)',
        panel?.isMuted ? 'panel-btn--muted' : null,
        () => {
          this.runAction(this.api.livesToggleMute(rect.channelId));
        },
      ),
    );

    actions.appendChild(
      createPanelButton('↻', 'Recarregar esta live', 'panel-btn--secondary', () => {
        this.runAction(this.api.livesReloadChannel(rect.channelId));
      }),
    );

    actions.appendChild(
      createPanelButton('↗', 'Abrir no navegador padrão (Chrome/Edge)', 'panel-btn--secondary', () => {
        this.runAction(this.api.livesOpenExternal(rect.channelId), 'Erro ao abrir no navegador.');
      }),
    );

    actions.appendChild(
      createPanelButton(
        isFocused ? '⤢' : '⛶',
        isFocused ? 'Sair da Tela Cheia (Esc)' : 'Assistir em Tela Cheia / Interagir no chat',
        isFocused ? 'panel-btn--active' : null,
        () => {
          this.runAction(this.api.livesSetFocused(isFocused ? null : rect.channelId));
        },
      ),
    );

    actions.appendChild(
      createPanelButton('✕', 'Fechar esta live e liberar RAM', 'panel-btn--close', () => {
        this.runAction(this.api.livesCloseChannel(rect.channelId));
      }),
    );

    header.append(left, actions);
    cell.appendChild(header);
    return cell;
  }

  private renderExternalGameCard(state: ViewerStateSnapshot, game: GameConfig): void {
    const tr = this.tr();
    this.externalGameDotEl.style.backgroundColor = game.accentColor ?? 'var(--accent)';
    this.externalGameNameEl.textContent = game.name;
    this.externalGameUrlEl.textContent = game.url;
    this.externalGameDescEl.textContent =
      game.id === 'farmricochet'
        ? tr.externalDescFarm
        : tr.externalDescGeneric;

    const count = game.profileIds.length;
    const layoutInfo = tr.layouts[game.layoutMode]?.short ?? game.layoutMode;
    this.btnExternalLaunchGrid.textContent =
      count <= 1
        ? tr.externalLaunchSingle(game.profileIds[0]?.replace('profile-', 'P') ?? 'P1')
        : tr.externalLaunchGrid(layoutInfo, count);

    const profileMap = new Map(state.config.profiles.map((p) => [p.id, p]));
    this.externalGameProfilesEl.textContent = '';
    for (const pid of game.profileIds) {
      const prof = profileMap.get(pid);
      const shortTag = pid.replace('profile-', 'P');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-secondary btn-sm';
      const browserHint = prof?.chromeProfileHint ? ` · ${prof.chromeProfileHint}` : '';
      btn.textContent = tr.externalOpenOnly(shortTag, browserHint);
      btn.title = prof
        ? tr.externalOpenOnlyTitle(game.name, prof.label, prof.chromeProfileHint ?? '')
        : tr.externalOpenOnly(shortTag, '');
      btn.addEventListener('click', () => {
        this.runAction(
          this.api.openGameInExternalBrowser(game.id, pid, false).then((res) => {
            this.showToast(res.message, res.isolated ? 'info' : 'error');
          }),
        );
      });
      this.externalGameProfilesEl.appendChild(btn);
    }
  }

  private renderPanelHeaders(
    state: ViewerStateSnapshot,
    activeGame: GameConfig | undefined,
  ): void {
    const savedScrolls = new Map<string, number>();
    this.panelLayerEl
      .querySelectorAll<HTMLElement>('.huntera-eco-body[data-eco-profile]')
      .forEach((el) => {
        const pid = el.dataset.ecoProfile;
        if (pid) savedScrolls.set(pid, el.scrollTop);
      });

    this.panelLayerEl.textContent = '';
    if (!activeGame) return;

    const profilesById = new Map(
      state.config.profiles.map((profile) => [profile.id, profile]),
    );

    for (const rect of state.panelRects) {
      const cell = this.buildPanelCell(state, activeGame, rect, profilesById);
      this.panelLayerEl.appendChild(cell);
    }

    if (savedScrolls.size > 0) {
      this.panelLayerEl
        .querySelectorAll<HTMLElement>('.huntera-eco-body[data-eco-profile]')
        .forEach((el) => {
          const pid = el.dataset.ecoProfile;
          if (pid && savedScrolls.has(pid)) {
            el.scrollTop = savedScrolls.get(pid) ?? 0;
          }
        });
    }
  }

  private buildPanelCell(
    state: ViewerStateSnapshot,
    activeGame: GameConfig,
    rect: PanelRect,
    profilesById: Map<ProfileId, ProfileConfig>,
  ): HTMLElement {
    const panel = findPanelState(state, activeGame.id, rect.profileId);
    const profile = profilesById.get(rect.profileId);
    const isFocused = state.focusedProfileId === rect.profileId;
    const isHuntera = isHunteraGame(activeGame);
    const isMisterFc = isMisterFcGame(activeGame);
    const eco = isHuntera ? state.hunteraEco?.profiles[rect.profileId] : undefined;
    const mfcEco = isMisterFc ? state.misterfcEco?.profiles[rect.profileId] : undefined;
    const isEcoActive = Boolean(eco?.enabled || mfcEco?.enabled);
    const ecoError =
      (Boolean(eco?.enabled) &&
        (eco?.status === 'error' ||
          eco?.status === 'auth-required' ||
          eco?.status === 'challenge-required' ||
          eco?.status === 'superseded')) ||
      (Boolean(mfcEco?.enabled) &&
        (mfcEco?.status === 'error' ||
          mfcEco?.status === 'auth-required' ||
          mfcEco?.status === 'superseded'));
    const hasError = isEcoActive ? ecoError : Boolean(panel?.isCrashed || panel?.errorText);

    const cell = document.createElement('div');
    cell.className = 'panel-cell';
    if (isFocused) {
      cell.classList.add('panel-cell--focused');
    }
    if (hasError) {
      cell.classList.add('panel-cell--error');
    }
    if (isEcoActive) {
      cell.classList.add('panel-cell--eco');
    }
    if (activeGame.accentColor) {
      cell.style.setProperty('--panel-accent', activeGame.accentColor);
    }
    cell.style.left = `${rect.x}px`;
    cell.style.top = `${rect.y}px`;
    cell.style.width = `${rect.width}px`;
    cell.style.height = `${rect.height}px`;

    const header = document.createElement('div');
    header.className = hasError ? 'panel-header panel-header--error' : 'panel-header';
    header.style.height = `${rect.headerHeight}px`;

    const left = document.createElement('div');
    left.className = 'panel-header-left';

    const tr = this.tr();
    const dot = document.createElement('span');
    dot.className = 'status-dot';
    if (isEcoActive) {
      if (ecoError) {
        dot.classList.add('status-dot--error');
        dot.title = eco?.errorMessage ?? mfcEco?.errorMessage ?? tr.hunteraEcoError;
      } else if (
        eco?.status === 'connecting' ||
        eco?.status === 'select-character' ||
        mfcEco?.status === 'connecting'
      ) {
        dot.classList.add('status-dot--loading');
        dot.title = tr.hunteraEcoConnecting;
      } else {
        dot.classList.add('status-dot--ok');
        dot.title = tr.hunteraEcoConnected;
      }
    } else if (hasError) {
      dot.classList.add('status-dot--error');
      dot.title = panel?.errorText ?? tr.panelStatusError;
    } else if (panel?.isLoading) {
      dot.classList.add('status-dot--loading');
      dot.title = tr.panelStatusLoading;
    } else {
      dot.classList.add('status-dot--ok');
      dot.title = tr.panelStatusConnected;
    }

    const profileLabel = document.createElement('span');
    profileLabel.className = 'panel-profile-name';
    profileLabel.textContent = profile?.label ?? rect.profileId;
    profileLabel.title = profile?.chromeProfileHint
      ? `${profile.label} (${profile.chromeProfileHint})`
      : profile?.label ?? rect.profileId;

    left.append(dot, profileLabel);

    if (isEcoActive && eco) {
      const sep = document.createElement('span');
      sep.className = 'panel-separator';
      sep.textContent = '•';

      const title = document.createElement('span');
      title.className = 'panel-title';
      const parts: string[] = [];
      if (eco.characterName) {
        parts.push(eco.level ? `${eco.characterName} (Lv ${eco.level})` : eco.characterName);
      } else {
        parts.push('Huntera Eco');
      }
      if (eco.huntName) parts.push(eco.huntName);
      if (eco.latencyMs !== null) parts.push(`${eco.latencyMs}ms`);
      title.textContent = parts.join(' · ');
      title.title = title.textContent;
      left.append(sep, title);
    } else if (isEcoActive && mfcEco) {
      const sep = document.createElement('span');
      sep.className = 'panel-separator';
      sep.textContent = '•';

      const title = document.createElement('span');
      title.className = 'panel-title';
      const parts: string[] = [];
      if (mfcEco.clubName) {
        parts.push(mfcEco.clubTag ? `${mfcEco.clubName} [${mfcEco.clubTag}]` : mfcEco.clubName);
      } else {
        parts.push('MisterFC Eco');
      }
      if (mfcEco.trial.active && mfcEco.trial.area) parts.push(`Várzea: ${mfcEco.trial.area}`);
      if (mfcEco.latencyMs !== null) parts.push(`${mfcEco.latencyMs}ms`);
      title.textContent = parts.join(' · ');
      title.title = title.textContent;
      left.append(sep, title);
    } else if (hasError) {
      const errorBadge = document.createElement('span');
      errorBadge.className = 'panel-error-badge';
      errorBadge.textContent =
        panel?.errorText ?? (panel?.isCrashed ? tr.panelCrashed : tr.panelLoadError);
      errorBadge.title = errorBadge.textContent;
      left.appendChild(errorBadge);
    } else {
      const sep = document.createElement('span');
      sep.className = 'panel-separator';
      sep.textContent = '•';

      const title = document.createElement('span');
      title.className = 'panel-title';
      title.textContent = panel?.title || activeGame.url;
      title.title = panel?.url || activeGame.url;

      left.append(sep, title);
    }

    const actions = document.createElement('div');
    actions.className = 'panel-actions';

    if (isHuntera) {
      actions.appendChild(
        createPanelButton(
          isEcoActive ? tr.hunteraEcoExitBtn : tr.hunteraEcoBtn,
          isEcoActive ? tr.hunteraEcoExitBtnTitle : tr.hunteraEcoBtnTitle,
          isEcoActive ? 'panel-btn--eco-on' : 'panel-btn--eco',
          () => {
            this.runAction(this.api.hunteraToggleEco(rect.profileId, !isEcoActive));
          },
        ),
      );
    } else if (isMisterFc) {
      actions.appendChild(
        createPanelButton(
          isEcoActive ? tr.hunteraEcoExitBtn : tr.hunteraEcoBtn,
          isEcoActive
            ? 'Sair do Modo Economia e reabrir o navegador completo do MisterFC'
            : 'Modo Economia (0 MB): fecha o Chromium e acompanha clube, CT, várzea, obras e liga via WebSocket somente leitura',
          isEcoActive ? 'panel-btn--eco-on' : 'panel-btn--eco',
          () => {
            this.runAction(this.api.misterfcToggleEco(rect.profileId, !isEcoActive));
          },
        ),
      );
    }

    if (!isEcoActive) {
      const panelKey = `${activeGame.id}:${rect.profileId}`;
      const panelMetricsLabel = `${profile?.label ?? rect.profileId} (${activeGame.name})`;
      actions.appendChild(
        this.createPanelMetricsPill(
          panelMetricsLabel,
          this.lastMetrics?.byPanel[panelKey],
          'data-panel-metrics',
          panelKey,
        ),
      );

      if (hasError) {
        actions.appendChild(
          createPanelButton(
            tr.panelRecover,
            tr.panelRecoverTitle,
            'panel-btn--recover',
            () => {
              this.runAction(this.api.recoverPanel(activeGame.id, rect.profileId));
            },
          ),
        );
      }

      if (panel?.hasPopup) {
        actions.appendChild(
          createPanelButton(
            tr.panelPopup,
            tr.panelPopupTitle,
            'panel-btn--popup',
            () => {
              this.runAction(this.api.focusPanelPopup(activeGame.id, rect.profileId));
            },
          ),
        );
      }

      const panelZoom = clampZoom(panel?.zoomFactor ?? 1);
      const zoomGroup = document.createElement('div');
      zoomGroup.className = 'panel-zoom-group';

      const zoomOutBtn = createPanelButton('−', tr.panelZoomOutTitle, null, () => {
        this.runAction(
          this.api.setPanelZoom(
            activeGame.id,
            rect.profileId,
            clampZoom(panelZoom - ZOOM_STEP),
          ),
        );
      });
      const zoomPctBtn = createPanelButton(
        formatZoomPercent(panelZoom),
        tr.panelZoomResetTitle,
        'panel-zoom-pct',
        () => {
          this.runAction(this.api.setPanelZoom(activeGame.id, rect.profileId, 1));
        },
      );
      const zoomInBtn = createPanelButton('+', tr.panelZoomInTitle, null, () => {
        this.runAction(
          this.api.setPanelZoom(
            activeGame.id,
            rect.profileId,
            clampZoom(panelZoom + ZOOM_STEP),
          ),
        );
      });
      zoomGroup.append(zoomOutBtn, zoomPctBtn, zoomInBtn);
      actions.appendChild(zoomGroup);

      const isPanelMuted = Boolean(panel?.isMuted);
      const isEffectivelyMuted = isPanelMuted || state.config.globalMuted;
      actions.appendChild(
        createPanelButton(
          isEffectivelyMuted ? '🔇' : '🔊',
          isPanelMuted
            ? tr.panelUnmuteTitle
            : state.config.globalMuted
              ? tr.panelMuteGlobalTitle
              : tr.panelMuteTitle,
          isEffectivelyMuted ? 'panel-btn--muted' : null,
          () => {
            this.runAction(this.api.togglePanelMute(activeGame.id, rect.profileId));
          },
        ),
      );

      actions.appendChild(
        createPanelButton('↻', tr.panelReloadTitle, null, () => {
          this.runAction(this.api.reloadPanel(activeGame.id, rect.profileId));
        }),
      );

      actions.appendChild(
        createPanelButton(
          '↗',
          tr.panelOpenExternalTitle,
          null,
          () => {
            this.runAction(
              this.api.openProfileAccounts(rect.profileId).then((res) => {
                this.showToast(res.message, res.isolated ? 'info' : 'error');
              }),
            );
          },
        ),
      );
    }

    actions.appendChild(
      createPanelButton(
        isFocused ? '⤢' : '⛶',
        isFocused ? tr.panelRestoreGridTitle : tr.panelMaximizeTitle,
        isFocused ? 'panel-btn--active' : null,
        () => {
          this.runAction(
            this.api.setFocusedProfile(isFocused ? null : rect.profileId),
          );
        },
      ),
    );

    if (!isEcoActive) {
      actions.appendChild(
        createPanelButton('</>', tr.panelDevToolsTitle, null, () => {
          this.runAction(this.api.openPanelDevTools(activeGame.id, rect.profileId));
        }),
      );
    }

    if (activeGame.profileIds.length > 1) {
      actions.appendChild(
        createPanelButton(
          '✕',
          tr.panelCloseProfileTitle(profile?.label ?? rect.profileId),
          'panel-btn--close',
          () => {
            this.toggleProfileInActiveGame(activeGame, rect.profileId);
          },
        ),
      );
    }

    header.append(left, actions);
    cell.appendChild(header);

    if (isEcoActive && eco) {
      cell.appendChild(this.buildHunteraEcoBody(state, eco, rect));
    } else if (isEcoActive && mfcEco) {
      cell.appendChild(this.buildMisterFcEcoBody(state, mfcEco, rect));
    }

    return cell;
  }

  private buildMisterFcEcoBody(
    state: ViewerStateSnapshot,
    eco: MisterFcEcoProfileSnapshot,
    rect: PanelRect,
  ): HTMLElement {
    const body = document.createElement('div');
    body.className = 'huntera-eco-body';
    body.dataset.misterfcEcoProfile = eco.profileId;
    body.style.height = `${Math.max(0, rect.height - rect.headerHeight)}px`;

    const toolbar = document.createElement('div');
    toolbar.className = 'huntera-eco-toolbar';

    const statusBadge = document.createElement('span');
    statusBadge.className = 'huntera-eco-badge';
    if (eco.status === 'connected') {
      statusBadge.classList.add('huntera-eco-badge--ok');
      statusBadge.textContent = eco.trial.active
        ? `⚽ Várzea ativa: ${eco.trial.area ?? 'Em campo'}`
        : `⚡ Conectado · Sede`;
    } else if (eco.status === 'connecting') {
      statusBadge.classList.add('huntera-eco-badge--warn');
      statusBadge.textContent = '⏳ Conectando ao MisterFC...';
    } else {
      statusBadge.classList.add('huntera-eco-badge--err');
      statusBadge.textContent =
        eco.status === 'auth-required'
          ? 'Login necessário'
          : eco.status === 'superseded'
            ? 'Aberto em outra aba'
            : 'Erro de conexão';
    }

    const ramTag = document.createElement('span');
    ramTag.className = 'huntera-eco-ram-tag';
    const onlineTxt = eco.playersOnline !== null ? ` · ${eco.playersOnline.toLocaleString('pt-BR')} online` : '';
    ramTag.textContent = `Navegador suspenso (~0 MB) · somente leitura${onlineTxt}`;

    const toolsRight = document.createElement('div');
    toolsRight.className = 'huntera-eco-toolbar-actions';

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'btn btn-sm btn-ghost';
    refreshBtn.textContent = '↻ Atualizar';
    refreshBtn.addEventListener('click', () => {
      this.runAction(this.api.misterfcReconnectEco(eco.profileId));
    });

    const cfgAlertsBtn = document.createElement('button');
    cfgAlertsBtn.type = 'button';
    cfgAlertsBtn.className = `btn btn-sm ${state.hunteraEco?.alerts.discordWebhookEnabled ? 'btn-primary' : 'btn-ghost'}`;
    cfgAlertsBtn.textContent = state.hunteraEco?.alerts.discordWebhookEnabled ? '🔔 Discord ON' : '🔔 Discord';
    cfgAlertsBtn.addEventListener('click', () => {
      this.runAction(this.openHunteraAlertsModal());
    });

    toolsRight.append(refreshBtn, cfgAlertsBtn);
    toolbar.append(statusBadge, ramTag, toolsRight);
    body.appendChild(toolbar);

    if (eco.status === 'auth-required' || eco.status === 'superseded' || eco.status === 'error') {
      const notice = document.createElement('div');
      notice.className = 'huntera-eco-notice huntera-eco-notice--err';
      const msg = document.createElement('p');
      msg.textContent = eco.errorMessage ?? 'Não foi possível manter a sessão em Modo Eco.';
      const row = document.createElement('div');
      row.className = 'huntera-eco-notice-actions';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn btn-primary btn-sm';
      openBtn.textContent = '▶ Abrir navegador do jogo';
      openBtn.addEventListener('click', () => {
        this.runAction(this.api.misterfcToggleEco(eco.profileId, false));
      });
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn-secondary btn-sm';
      retryBtn.textContent = '↻ Reconectar';
      retryBtn.addEventListener('click', () => {
        this.runAction(this.api.misterfcReconnectEco(eco.profileId));
      });
      row.append(openBtn, retryBtn);
      notice.append(msg, row);
      body.appendChild(notice);
    }

    const grid = document.createElement('div');
    grid.className = 'huntera-eco-grid';

    // Card 1: Clube & Carteira
    const clubCard = document.createElement('section');
    clubCard.className = 'huntera-eco-card';
    const clubHead = document.createElement('div');
    clubHead.className = 'huntera-card-head';
    const clubTitle = document.createElement('strong');
    clubTitle.textContent = eco.clubName
      ? `${eco.clubName}${eco.clubTag ? ` [${eco.clubTag}]` : ''}`
      : 'Clube MisterFC';
    const clubBadge = document.createElement('span');
    clubBadge.className = 'huntera-pill';
    clubBadge.textContent = [
      eco.presidentLevel ? `Pres. Lv ${eco.presidentLevel}` : null,
      eco.vip ? 'VIP' : null,
      eco.division ? `Div. ${eco.division}` : null,
    ]
      .filter(Boolean)
      .join(' · ') || 'Carregando...';
    clubHead.append(clubTitle, clubBadge);

    const walletGrid = document.createElement('div');
    walletGrid.className = 'huntera-stat-grid';
    const addStat = (parent: HTMLElement, label: string, value: string) => {
      const box = document.createElement('div');
      box.className = 'huntera-stat-box';
      const l = document.createElement('span');
      l.className = 'huntera-stat-label';
      l.textContent = label;
      const v = document.createElement('strong');
      v.className = 'huntera-stat-value';
      v.textContent = value;
      box.append(l, v);
      parent.appendChild(box);
    };
    addStat(walletGrid, '🪙 Coins', formatHunteraCompactNumber(eco.wallet.coins));
    addStat(walletGrid, '💎 Diamantes', formatHunteraCompactNumber(eco.wallet.diamonds));
    addStat(walletGrid, '🔮 Gemas', formatHunteraCompactNumber(eco.wallet.gems));
    addStat(walletGrid, '📋 Formação', eco.squad.formation ?? '—');
    addStat(walletGrid, '⭐ Média Titulares', eco.squad.starterAvg !== null ? String(eco.squad.starterAvg) : '—');
    addStat(
      walletGrid,
      '👥 Elenco / Fusões',
      `${eco.squad.totalAthletes} atl.${eco.squad.fusionsReady > 0 ? ` · ${eco.squad.fusionsReady} fus.` : ''}`,
    );
    clubCard.append(clubHead, walletGrid);
    grid.appendChild(clubCard);

    // Card 2: Treinos no CT
    const ctCard = document.createElement('section');
    ctCard.className = 'huntera-eco-card';
    const ctHead = document.createElement('div');
    ctHead.className = 'huntera-card-head';
    const ctTitle = document.createElement('strong');
    ctTitle.textContent = '🏋️ Centro de Treinamento (CT)';
    const ctPill = document.createElement('span');
    ctPill.className = 'huntera-pill';
    ctPill.textContent = `${eco.training.used}/${eco.training.slots} vagas`;
    ctHead.append(ctTitle, ctPill);
    ctCard.appendChild(ctHead);

    if (eco.training.active.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'huntera-eco-empty';
      empty.textContent = 'Nenhum atleta treinando no CT agora.';
      ctCard.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'huntera-alert-list';
      for (const a of eco.training.active) {
        const row = document.createElement('div');
        row.className = 'huntera-alert-row';
        const name = document.createElement('strong');
        name.textContent = `${a.name}${a.position ? ` (${a.position})` : ''} · Força ${a.overall}`;
        const eta = document.createElement('span');
        eta.textContent = `⏱ ${formatRemainingUntil(a.endsAt)}`;
        row.append(name, eta);
        list.appendChild(row);
      }
      ctCard.appendChild(list);
    }
    grid.appendChild(ctCard);

    // Card 3: Várzea / Peneira
    const trialCard = document.createElement('section');
    trialCard.className = 'huntera-eco-card';
    const trialHead = document.createElement('div');
    trialHead.className = 'huntera-card-head';
    const trialTitle = document.createElement('strong');
    trialTitle.textContent = '⚽ Várzea & Peneira';
    const trialPill = document.createElement('span');
    trialPill.className = 'huntera-pill';
    trialPill.textContent = eco.trial.active
      ? `${eco.trial.area ?? 'Em campo'} · +${formatHunteraCompactNumber(eco.trial.coins)} Coins`
      : 'Parado';
    trialHead.append(trialTitle, trialPill);
    trialCard.appendChild(trialHead);

    if (eco.trial.prospectsCount > 0) {
      const prosp = document.createElement('p');
      prosp.className = 'huntera-eco-empty';
      prosp.style.color = '#fbbf24';
      prosp.textContent = `⭐ ${eco.trial.prospectsCount} revelado(s): ${eco.trial.prospectNames.join(', ')}`;
      trialCard.appendChild(prosp);
    }

    if (eco.trial.recentMatches.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'huntera-eco-empty';
      empty.textContent = 'Sem placares recentes na várzea.';
      trialCard.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'huntera-alert-list';
      for (const m of eco.trial.recentMatches) {
        const row = document.createElement('div');
        row.className = 'huntera-alert-row';
        const tag = m.result === 'v' ? '🟢 V' : m.result === 'd' ? '🔴 D' : '🟡 E';
        const leftTxt = document.createElement('strong');
        leftTxt.textContent = `${tag} ${m.score} vs ${m.opponent}`;
        row.appendChild(leftTxt);
        list.appendChild(row);
      }
      trialCard.appendChild(list);
    }
    grid.appendChild(trialCard);

    // Card 4: Sede, Obras & Liga
    const sedeCard = document.createElement('section');
    sedeCard.className = 'huntera-eco-card';
    const sedeHead = document.createElement('div');
    sedeHead.className = 'huntera-card-head';
    const sedeTitle = document.createElement('strong');
    sedeTitle.textContent = '🏟️ Sede, Obras & Liga';
    const sedePill = document.createElement('span');
    sedePill.className = 'huntera-pill';
    sedePill.textContent = eco.sede.maintenanceSuspended
      ? '⚠️ Manutenção suspensa'
      : eco.sede.maintenancePaid
        ? 'Manutenção OK'
        : `Pendente (${formatHunteraCompactNumber(eco.sede.maintenanceCost)})`;
    sedeHead.append(sedeTitle, sedePill);

    const sedeGrid = document.createElement('div');
    sedeGrid.className = 'huntera-stat-grid';
    addStat(
      sedeGrid,
      '🏗️ Obra atual',
      eco.sede.activeBuilding
        ? `${eco.sede.activeBuilding.id} → Nv ${eco.sede.activeBuilding.targetLevel} (${formatRemainingUntil(eco.sede.activeBuilding.readyAt)})`
        : 'Nenhuma',
    );
    addStat(sedeGrid, '🏆 Liga ELO', eco.league.elo !== null ? String(eco.league.elo) : '—');
    addStat(
      sedeGrid,
      '📊 V-E-D',
      `${eco.league.wins}-${eco.league.draws}-${eco.league.losses}`,
    );
    addStat(
      sedeGrid,
      '📅 Jogos hoje',
      eco.league.dailyLimit > 0 ? `${eco.league.playedToday}/${eco.league.dailyLimit}` : '—',
    );
    sedeCard.append(sedeHead, sedeGrid);
    grid.appendChild(sedeCard);

    // Card 5: Alertas recentes (se houver)
    if (eco.recentAlerts.length > 0) {
      const alertCard = document.createElement('section');
      alertCard.className = 'huntera-eco-card';
      const alertHead = document.createElement('div');
      alertHead.className = 'huntera-card-head';
      const alertTitle = document.createElement('strong');
      alertTitle.textContent = '🔔 Alertas recentes';
      alertHead.appendChild(alertTitle);
      const list = document.createElement('div');
      list.className = 'huntera-alert-list';
      for (const item of eco.recentAlerts.slice(0, 6)) {
        const row = document.createElement('div');
        row.className = 'huntera-alert-row';
        const t = document.createElement('strong');
        t.textContent = item.title;
        const m = document.createElement('span');
        m.textContent = item.message;
        row.append(t, m);
        list.appendChild(row);
      }
      alertCard.append(alertHead, list);
      grid.appendChild(alertCard);
    }

    body.appendChild(grid);
    return body;
  }

  private buildHunteraEcoBody(
    state: ViewerStateSnapshot,
    eco: HunteraEcoProfileSnapshot,
    rect: PanelRect,
  ): HTMLElement {
    const tr = this.tr();
    const body = document.createElement('div');
    body.className = 'huntera-eco-body';
    body.dataset.ecoProfile = eco.profileId;
    body.style.height = `${Math.max(0, rect.height - rect.headerHeight)}px`;

    // Top action strip inside eco dashboard
    const toolbar = document.createElement('div');
    toolbar.className = 'huntera-eco-toolbar';

    const statusBadge = document.createElement('span');
    statusBadge.className = 'huntera-eco-badge';
    if (eco.status === 'connected') {
      statusBadge.classList.add('huntera-eco-badge--ok');
      statusBadge.textContent = eco.isHunting
        ? `⚡ ${tr.hunteraEcoHunting}: ${eco.huntName ?? 'Hunt'}`
        : eco.idle?.place === 'dead'
          ? `☠ ${tr.hunteraEcoDead}`
          : eco.idle?.place === 'training'
            ? `🎯 ${tr.hunteraEcoTraining}`
            : `🏠 ${tr.hunteraEcoCity}`;
      if (eco.idle) {
        statusBadge.classList.remove('huntera-eco-badge--ok');
        statusBadge.classList.add(
          eco.idle.place === 'dead' ? 'huntera-eco-badge--err' : 'huntera-eco-badge--warn',
        );
      }
    } else if (eco.status === 'connecting') {
      statusBadge.classList.add('huntera-eco-badge--warn');
      statusBadge.textContent = `⏳ ${tr.hunteraEcoConnecting}`;
    } else if (eco.status === 'select-character') {
      statusBadge.classList.add('huntera-eco-badge--warn');
      statusBadge.textContent = tr.hunteraEcoSelectCharTitle;
    } else {
      statusBadge.classList.add('huntera-eco-badge--err');
      statusBadge.textContent =
        eco.status === 'auth-required'
          ? tr.hunteraEcoAuthRequired
          : eco.status === 'challenge-required'
            ? tr.hunteraEcoChallengeRequired
            : eco.status === 'superseded'
              ? tr.hunteraEcoSuperseded
              : tr.hunteraEcoError;
    }

    const ramTag = document.createElement('span');
    ramTag.className = 'huntera-eco-ram-tag';
    ramTag.textContent = tr.hunteraEcoRamSaved;

    const toolsRight = document.createElement('div');
    toolsRight.className = 'huntera-eco-toolbar-actions';

    const alertsEnabled = state.hunteraEco?.alerts.enabled !== false;
    const alertsBtn = document.createElement('button');
    alertsBtn.type = 'button';
    alertsBtn.className = `btn btn-sm ${alertsEnabled ? 'btn-secondary' : 'btn-ghost'}`;
    alertsBtn.textContent = alertsEnabled ? tr.hunteraEcoAlertsOn : tr.hunteraEcoAlertsOff;
    alertsBtn.title = tr.hunteraEcoAlertsTitle;
    alertsBtn.addEventListener('click', () => {
      this.runAction(this.api.hunteraSetAlerts(!alertsEnabled));
    });

    const lootBonusPct =
      (eco.twitchBonuses?.loot ? 20 : 0) + (eco.twitchBonuses?.follow ? 10 : 0);
    const twitchParts: string[] = [];
    if (lootBonusPct > 0) twitchParts.push(`+${lootBonusPct}% loot`);
    if (eco.twitchBonuses?.stamina) twitchParts.push('×1.5 stamina');
    const tvBadge = document.createElement('span');
    tvBadge.className = 'huntera-pill';
    tvBadge.textContent =
      twitchParts.length > 0 ? `📺 Twitch ${twitchParts.join(' · ')}` : tr.hunteraEcoTvBtn;
    tvBadge.title = tr.hunteraEcoTvTitle;

    const cfgAlertsBtn = document.createElement('button');
    cfgAlertsBtn.type = 'button';
    cfgAlertsBtn.className = `btn btn-sm ${state.hunteraEco?.alerts.discordWebhookEnabled ? 'btn-primary' : 'btn-ghost'}`;
    cfgAlertsBtn.textContent = state.hunteraEco?.alerts.discordWebhookEnabled ? 'Discord ON' : '⚙';
    cfgAlertsBtn.title = tr.hunteraEcoAlertsCfgBtn;
    cfgAlertsBtn.addEventListener('click', () => {
      this.runAction(this.openHunteraAlertsModal());
    });

    toolsRight.append(tvBadge, alertsBtn, cfgAlertsBtn);
    toolbar.append(statusBadge, ramTag, toolsRight);
    body.appendChild(toolbar);

    // Character stopped hunting: where, why and for how long
    if (eco.idle && eco.status === 'connected') {
      const idleBox = document.createElement('div');
      idleBox.className = 'huntera-eco-notice huntera-eco-notice--err huntera-eco-idle';
      const idleMsg = document.createElement('p');
      const placeText =
        eco.idle.place === 'dead'
          ? `☠ ${tr.hunteraEcoDead}`
          : eco.idle.place === 'training'
            ? `🎯 ${tr.hunteraEcoTraining}`
            : `🏠 ${tr.hunteraEcoCity}`;
      const strong = document.createElement('strong');
      strong.textContent = `${placeText} · ${formatHunteraDurationMs(Date.now() - eco.idle.since)}`;
      idleMsg.appendChild(strong);
      const details: string[] = [];
      if (eco.idle.huntName) details.push(`${tr.hunteraEcoLastHunt}: ${eco.idle.huntName}`);
      if (eco.idle.reason && eco.idle.place !== 'dead') {
        const label = eco.idle.reasonConfirmed ? tr.hunteraEcoReason : tr.hunteraEcoLikelyReason;
        details.push(`${label}: ${tr.hunteraEcoEndReasons[eco.idle.reason]}`);
      }
      if (details.length > 0) idleMsg.append(` — ${details.join(' · ')}`);
      const idleBtns = document.createElement('div');
      idleBtns.className = 'huntera-eco-notice-actions';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn btn-primary btn-sm';
      openBtn.textContent = tr.hunteraEcoOpenGameBtn;
      openBtn.addEventListener('click', () => {
        this.runAction(this.api.hunteraToggleEco(eco.profileId, false));
      });
      idleBtns.appendChild(openBtn);
      idleBox.append(idleMsg, idleBtns);
      body.appendChild(idleBox);
    }

    // Character selection or error banner
    if (
      eco.status === 'auth-required' ||
      eco.status === 'challenge-required' ||
      eco.status === 'superseded' ||
      eco.status === 'error'
    ) {
      const box = document.createElement('div');
      box.className = 'huntera-eco-notice huntera-eco-notice--err';

      const msg = document.createElement('p');
      msg.textContent = eco.errorMessage || tr.hunteraEcoError;

      const btns = document.createElement('div');
      btns.className = 'huntera-eco-notice-actions';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn btn-primary btn-sm';
      openBtn.textContent = tr.hunteraEcoOpenGameBtn;
      openBtn.addEventListener('click', () => {
        this.runAction(this.api.hunteraToggleEco(eco.profileId, false));
      });

      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn-secondary btn-sm';
      retryBtn.textContent = tr.hunteraEcoReconnectBtn;
      retryBtn.addEventListener('click', () => {
        this.runAction(this.api.hunteraReconnectEco(eco.profileId));
      });

      btns.append(openBtn, retryBtn);
      box.append(msg, btns);
      body.appendChild(box);
    }

    if (eco.status === 'select-character' || eco.characters.length > 1) {
      const charBar = document.createElement('div');
      charBar.className = 'huntera-eco-chars';

      if (eco.status === 'select-character') {
        const hint = document.createElement('div');
        hint.className = 'huntera-eco-chars-hint';
        hint.textContent = tr.hunteraEcoSelectCharHint;
        charBar.appendChild(hint);
      }

      const list = document.createElement('div');
      list.className = 'huntera-eco-chars-list';
      for (const ch of eco.characters) {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isSelected =
          eco.selectedCharacterId !== null && String(ch.id) === String(eco.selectedCharacterId);
        btn.className = `huntera-char-chip ${isSelected ? 'is-selected' : ''}`;
        const voc = ch.vocation ? ` · ${ch.vocation}` : '';
        btn.textContent = `${ch.online ? '🟢 ' : ''}${ch.name} (Lv ${ch.level}${voc})`;
        btn.addEventListener('click', () => {
          this.runAction(this.api.hunteraSelectCharacter(eco.profileId, ch.id));
        });
        list.appendChild(btn);
      }
      charBar.appendChild(list);
      body.appendChild(charBar);
    }

    const hasTelemetry =
      eco.playerId !== null || eco.maxHealth > 0 || eco.analyzer.durationMs > 0 || eco.isHunting;
    if (eco.status === 'connecting' && !hasTelemetry) {
      const waitBox = document.createElement('div');
      waitBox.className = 'huntera-eco-notice';
      const waitMsg = document.createElement('p');
      waitMsg.textContent = eco.errorMessage || tr.hunteraEcoWaitingData;
      waitBox.appendChild(waitMsg);
      if (eco.errorMessage) {
        const waitBtns = document.createElement('div');
        waitBtns.className = 'huntera-eco-notice-actions';
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'btn btn-primary btn-sm';
        openBtn.textContent = tr.hunteraEcoOpenGameBtn;
        openBtn.addEventListener('click', () => {
          this.runAction(this.api.hunteraToggleEco(eco.profileId, false));
        });
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'btn btn-secondary btn-sm';
        retryBtn.textContent = tr.hunteraEcoReconnectBtn;
        retryBtn.addEventListener('click', () => {
          this.runAction(this.api.hunteraReconnectEco(eco.profileId));
        });
        waitBtns.append(openBtn, retryBtn);
        waitBox.appendChild(waitBtns);
      }
      body.appendChild(waitBox);
      return body;
    }

    if (eco.status !== 'connected' && !hasTelemetry) {
      return body;
    }

    // Active Hunt Route or Boss Route banners (compact, only when active)
    if (eco.huntRoute && eco.huntRoute.stops.length > 0) {
      const stop = eco.huntRoute.stops[eco.huntRoute.current] ?? eco.huntRoute.stops[0];
      const routeBar = document.createElement('div');
      routeBar.className = 'huntera-route-banner';
      const lapInfo =
        eco.huntRoute.lapTotal > 0
          ? ` · Volta ${eco.huntRoute.lapAt}/${eco.huntRoute.lapTotal}`
          : '';
      const tierInfo = stop && stop.tier > 0 ? ` (T${stop.tier})` : '';
      routeBar.textContent = `🗺 Rota de Hunt: ${eco.huntRoute.current + 1}/${eco.huntRoute.stops.length} · ${stop?.name ?? ''}${tierInfo}${lapInfo}${eco.huntRoute.changing ? ' · trocando...' : ''}`;
      body.appendChild(routeBar);
    }
    if (eco.bossRoute && eco.bossRoute.itinerary.length > 0) {
      const curBoss =
        eco.bossRoute.itinerary[eco.bossRoute.current] ?? eco.bossRoute.itinerary[0];
      const bossBar = document.createElement('div');
      bossBar.className = 'huntera-route-banner huntera-route-banner--boss';
      bossBar.textContent = `🐉 Boss Route: ${eco.bossRoute.current + 1}/${eco.bossRoute.itinerary.length} · ${curBoss}${eco.bossRoute.down ? ' (derrotado)' : ''}`;
      body.appendChild(bossBar);
    }

    // Main responsive telemetry grid
    const grid = document.createElement('div');
    grid.className = 'huntera-eco-grid';

    // Card 1: Vitals & Stamina
    const vitalsCard = document.createElement('section');
    vitalsCard.className = 'huntera-card';
    const vitalsHead = document.createElement('div');
    vitalsHead.className = 'huntera-card-head';
    const vitalsTitle = document.createElement('h4');
    vitalsTitle.textContent = eco.characterName
      ? `${eco.characterName} · Lv ${eco.level ?? '?'}`
      : tr.hunteraEcoSecVitals;
    vitalsHead.appendChild(vitalsTitle);
    const vocText = [eco.vocation, eco.xpBonusPercent > 0 ? `+${eco.xpBonusPercent}% XP` : null]
      .filter(Boolean)
      .join(' · ');
    if (vocText) {
      const vocTag = document.createElement('span');
      vocTag.className = 'huntera-pill';
      vocTag.textContent = vocText;
      vitalsHead.appendChild(vocTag);
    }
    vitalsCard.appendChild(vitalsHead);

    const hpPct = eco.maxHealth > 0 ? Math.min(100, Math.round((eco.health / eco.maxHealth) * 100)) : 0;
    const mpPct = eco.maxMana > 0 ? Math.min(100, Math.round((eco.mana / eco.maxMana) * 100)) : 0;
    const xpPct =
      eco.experienceNeeded > 0
        ? Math.min(100, Math.round((eco.experience / eco.experienceNeeded) * 100))
        : 0;
    const staminaPct =
      eco.staminaMs !== null ? Math.min(100, Math.round((eco.staminaMs / (12 * 3_600_000)) * 100)) : 0;

    vitalsCard.append(
      this.buildHunteraBar(
        'HP',
        `${formatHunteraCompactNumber(eco.health)} / ${formatHunteraCompactNumber(eco.maxHealth)} (${hpPct}%)`,
        hpPct,
        'hp',
      ),
      this.buildHunteraBar(
        'MP',
        `${formatHunteraCompactNumber(eco.mana)} / ${formatHunteraCompactNumber(eco.maxMana)} (${mpPct}%)`,
        mpPct,
        'mp',
      ),
      this.buildHunteraBar(
        'Stamina',
        eco.staminaMs !== null
          ? `${formatHunteraDurationMs(eco.staminaMs)}${eco.staminaDraining ? ' ▼' : ''}`
          : '—',
        staminaPct,
        eco.staminaMs !== null && eco.staminaMs < 2 * 3_600_000 ? 'warn' : 'stamina',
      ),
      this.buildHunteraBar(
        'Level XP',
        eco.experienceNeeded > 0
          ? eco.timeToLevelMs !== null
            ? `${xpPct}% · ${tr.hunteraEcoNextLevel} ~${formatHunteraDurationMs(eco.timeToLevelMs)}`
            : `${xpPct}%`
          : '—',
        xpPct,
        'xp',
      ),
    );

    const metaChips: Array<{ text: string; tone?: string }> = [];
    if (eco.gold !== null) {
      metaChips.push({ text: `💰 ${formatHunteraCompactNumber(eco.gold)} gp` });
    }
    if (eco.coins !== null) {
      metaChips.push({ text: `🪙 ${formatHunteraCompactNumber(eco.coins)} coins` });
    }
    if (eco.capacity !== null) {
      metaChips.push({ text: `⚖ Cap ${formatHunteraCompactNumber(Math.round(eco.capacity / 100))} oz` });
    }
    if (eco.xpScrollMs !== null && eco.xpScrollMs > 0) {
      metaChips.push({ text: `⚡ XP Scroll ${formatHunteraDurationMs(eco.xpScrollMs)}`, tone: 'accent' });
    }
    if (eco.huntSessionRemainingMs !== null && eco.huntSessionRemainingMs > 0) {
      metaChips.push({
        text: `⏱ Hunt grátis ${formatHunteraDurationMs(eco.huntSessionRemainingMs)}`,
        tone: eco.huntSessionRemainingMs < 15 * 60_000 ? 'warn' : undefined,
      });
    }
    if (metaChips.length > 0) {
      const chipsWrap = document.createElement('div');
      chipsWrap.className = 'huntera-meta-chips';
      for (const chip of metaChips) {
        const span = document.createElement('span');
        span.className = `huntera-meta-chip${chip.tone ? ` huntera-meta-chip--${chip.tone}` : ''}`;
        span.textContent = chip.text;
        chipsWrap.appendChild(span);
      }
      vitalsCard.appendChild(chipsWrap);
    }
    grid.appendChild(vitalsCard);

    // Card 2: Hunt Analyzer (XP/h, Profit/h, Loot, Waste, Kills)
    const analyzerCard = document.createElement('section');
    analyzerCard.className = 'huntera-card';
    const anHead = document.createElement('div');
    anHead.className = 'huntera-card-head';
    const anTitle = document.createElement('h4');
    anTitle.textContent = tr.hunteraEcoSecAnalyzer;
    const anDur = document.createElement('span');
    anDur.className = 'huntera-pill';
    anDur.textContent = `${formatHunteraDurationMs(eco.analyzer.durationMs)} · ${formatHunteraCompactNumber(eco.analyzer.kills)} kills`;
    anHead.append(anTitle, anDur);
    analyzerCard.appendChild(anHead);
    const localAnalyzer = eco.analyzer.source === 'local';
    if (localAnalyzer) anDur.title = tr.hunteraEcoLocalAnalyzer;

    const kpiGrid = document.createElement('div');
    kpiGrid.className = 'huntera-kpi-grid';
    const xpKpi = this.buildHunteraKpi(
      'XP / h',
      formatHunteraCompactNumber(eco.analyzer.xpPerHour),
      'accent',
    );
    if (localAnalyzer) {
      // Supplies spent are not tracked locally, so show loot instead of a fake profit/balance.
      kpiGrid.append(
        xpKpi,
        this.buildHunteraKpi(
          'Loot / h',
          formatHunteraCompactNumber(eco.analyzer.profitPerHour),
          'ok',
        ),
        this.buildHunteraKpi('XP', formatHunteraCompactNumber(eco.analyzer.experience), 'muted'),
        this.buildHunteraKpi('Loot', formatHunteraCompactNumber(eco.analyzer.lootValue), 'muted'),
      );
    } else {
      kpiGrid.append(
        xpKpi,
        this.buildHunteraKpi(
          'Profit / h',
          `${eco.analyzer.profitPerHour >= 0 ? '+' : ''}${formatHunteraCompactNumber(eco.analyzer.profitPerHour)}`,
          eco.analyzer.profitPerHour >= 0 ? 'ok' : 'danger',
        ),
        this.buildHunteraKpi('Raw XP / h', formatHunteraCompactNumber(eco.analyzer.rawXpPerHour), 'muted'),
        this.buildHunteraKpi(
          'Balance',
          `${eco.analyzer.balance >= 0 ? '+' : ''}${formatHunteraCompactNumber(eco.analyzer.balance)}`,
          eco.analyzer.balance >= 0 ? 'ok' : 'danger',
        ),
        this.buildHunteraKpi('Loot', formatHunteraCompactNumber(eco.analyzer.lootValue), 'muted'),
        this.buildHunteraKpi('Waste', formatHunteraCompactNumber(eco.analyzer.waste), 'muted'),
      );
    }
    analyzerCard.appendChild(kpiGrid);
    if (localAnalyzer) {
      const note = document.createElement('div');
      note.className = 'huntera-empty';
      note.textContent = tr.hunteraEcoLocalAnalyzer;
      analyzerCard.appendChild(note);
    }

    if (eco.analyzer.topLoot.length > 0) {
      const lootTitle = document.createElement('div');
      lootTitle.className = 'huntera-subhead';
      lootTitle.textContent = tr.hunteraEcoTopLoot;
      const lootList = document.createElement('div');
      lootList.className = 'huntera-mini-list';
      for (const item of eco.analyzer.topLoot.slice(0, 4)) {
        const row = document.createElement('div');
        row.className = 'huntera-mini-row';
        const leftTxt = document.createElement('span');
        leftTxt.textContent = `${item.count}× ${item.name}`;
        const rightTxt = document.createElement('span');
        rightTxt.className = 'huntera-mono';
        rightTxt.textContent = `${formatHunteraCompactNumber(item.value)} gp`;
        row.append(leftTxt, rightTxt);
        lootList.appendChild(row);
      }
      analyzerCard.append(lootTitle, lootList);
    }
    if (eco.analyzer.topSupplies.length > 0) {
      const supTitle = document.createElement('div');
      supTitle.className = 'huntera-subhead';
      supTitle.textContent = tr.hunteraEcoTopSupplies;
      const supList = document.createElement('div');
      supList.className = 'huntera-mini-list';
      for (const item of eco.analyzer.topSupplies.slice(0, 4)) {
        const row = document.createElement('div');
        row.className = 'huntera-mini-row';
        const leftTxt = document.createElement('span');
        leftTxt.textContent = `${item.count}× ${item.name}`;
        const rightTxt = document.createElement('span');
        rightTxt.className = 'huntera-mono';
        rightTxt.textContent = `-${formatHunteraCompactNumber(item.value)} gp`;
        row.append(leftTxt, rightTxt);
        supList.appendChild(row);
      }
      analyzerCard.append(supTitle, supList);
    }
    grid.appendChild(analyzerCard);

    // Card 2b: Backpack & Satchel Supplies
    if (eco.backpack.totalSlots > 0 || eco.satchelSupplies.length > 0) {
      const invCard = document.createElement('section');
      invCard.className = 'huntera-card';
      const invHead = document.createElement('div');
      invHead.className = 'huntera-card-head';
      const invTitle = document.createElement('h4');
      invTitle.textContent = tr.hunteraEcoSecSupplies;
      invHead.appendChild(invTitle);
      if (eco.backpack.totalSlots > 0) {
        const bpPill = document.createElement('span');
        bpPill.className = 'huntera-pill';
        bpPill.textContent = `${eco.backpack.usedSlots}/${eco.backpack.totalSlots} slots`;
        invHead.appendChild(bpPill);
      }
      invCard.appendChild(invHead);

      if (eco.backpack.totalSlots > 0) {
        const bpPct = Math.min(
          100,
          Math.round((eco.backpack.usedSlots / Math.max(1, eco.backpack.totalSlots)) * 100),
        );
        invCard.appendChild(
          this.buildHunteraBar(
            'Backpack',
            `${eco.backpack.usedSlots}/${eco.backpack.totalSlots} (${bpPct}%)${eco.backpack.carriedWeight > 0 ? ` · ${(eco.backpack.carriedWeight / 100).toFixed(1)} oz` : ''}`,
            bpPct,
            bpPct >= 90 ? 'hp' : bpPct >= 75 ? 'warn' : 'stamina',
          ),
        );
      }

      if (eco.satchelSupplies.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'huntera-empty';
        empty.textContent = tr.hunteraEcoNoSupplies;
        invCard.appendChild(empty);
      } else {
        const lowLimit = state.hunteraEco?.alerts.lowSupplyThreshold ?? 20;
        const supList = document.createElement('div');
        supList.className = 'huntera-mini-list';
        for (const sup of eco.satchelSupplies.slice(0, 6)) {
          const row = document.createElement('div');
          row.className = 'huntera-mini-row';
          const l = document.createElement('span');
          l.textContent = sup.name;
          const r = document.createElement('span');
          r.className = `huntera-mono ${lowLimit > 0 && sup.count <= lowLimit ? 'huntera-text-warn' : ''}`;
          r.textContent = `${sup.count}×`;
          row.append(l, r);
          supList.appendChild(row);
        }
        invCard.appendChild(supList);
      }
      grid.appendChild(invCard);
    }

    // Card 2c: Skills & Magic Level
    if (eco.skills.length > 0) {
      const skillsCard = document.createElement('section');
      skillsCard.className = 'huntera-card';
      const skHead = document.createElement('div');
      skHead.className = 'huntera-card-head';
      const skTitle = document.createElement('h4');
      skTitle.textContent = tr.hunteraEcoSecSkills;
      skHead.appendChild(skTitle);
      skillsCard.appendChild(skHead);

      // Show Magic + combat skills ordered by level descending (top 6)
      const magic = eco.skills.find((s) => s.id === 'magic');
      const others = eco.skills
        .filter((s) => s.id !== 'magic')
        .sort((a, b) => b.level + b.bonus - (a.level + a.bonus))
        .slice(0, 5);
      const displaySkills = magic ? [magic, ...others] : others;
      for (const sk of displaySkills) {
        const valText =
          sk.bonus > 0
            ? `${sk.level} (+${sk.bonus}) · ${sk.progressPercent}%`
            : `${sk.level} · ${sk.progressPercent}%`;
        skillsCard.appendChild(
          this.buildHunteraBar(
            sk.label,
            valText,
            sk.progressPercent,
            sk.id === 'magic' ? 'mp' : 'xp',
          ),
        );
      }
      grid.appendChild(skillsCard);
    }

    // Card 3: Preys & Imbuements
    const timersCard = document.createElement('section');
    timersCard.className = 'huntera-card';
    const preyHead = document.createElement('div');
    preyHead.className = 'huntera-card-head';
    const preyTitle = document.createElement('h4');
    preyTitle.textContent = `${tr.hunteraEcoSecPreys} & ${tr.hunteraEcoSecImbuements}`;
    preyHead.appendChild(preyTitle);
    timersCard.appendChild(preyHead);

    const activePreys = eco.preys.filter((p) => p.state === 'active');
    if (activePreys.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'huntera-empty';
      empty.textContent = tr.hunteraEcoNoPreys;
      timersCard.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'huntera-mini-list';
      for (const p of activePreys) {
        const row = document.createElement('div');
        row.className = 'huntera-mini-row';
        const l = document.createElement('span');
        l.textContent = `${p.monsterName ?? `Slot ${p.slotIndex + 1}`} (${p.percent}% ${p.bonusType ?? ''})`;
        const r = document.createElement('span');
        r.className = `huntera-mono ${p.remainingMs < 10 * 60_000 ? 'huntera-text-warn' : ''}`;
        r.textContent = formatHunteraDurationMs(p.remainingMs);
        row.append(l, r);
        list.appendChild(row);
      }
      timersCard.appendChild(list);
    }

    const imbSub = document.createElement('div');
    imbSub.className = 'huntera-subhead';
    imbSub.textContent = tr.hunteraEcoSecImbuements;
    timersCard.appendChild(imbSub);

    if (eco.imbuements.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'huntera-empty';
      empty.textContent = tr.hunteraEcoNoImbuements;
      timersCard.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'huntera-mini-list';
      for (const imb of eco.imbuements.slice(0, 6)) {
        const row = document.createElement('div');
        row.className = 'huntera-mini-row';
        const l = document.createElement('span');
        l.textContent = `${imb.name} T${imb.tier} (${imb.itemSlot})`;
        const r = document.createElement('span');
        r.className = `huntera-mono ${imb.remainingMs < 15 * 60_000 ? 'huntera-text-warn' : ''}`;
        r.textContent = formatHunteraDurationMs(imb.remainingMs);
        row.append(l, r);
        list.appendChild(row);
      }
      timersCard.appendChild(list);
    }
    grid.appendChild(timersCard);

    // Card 4: Bestiary of current hunt
    const bestCard = document.createElement('section');
    bestCard.className = 'huntera-card';
    const bestHead = document.createElement('div');
    bestHead.className = 'huntera-card-head';
    const bestTitle = document.createElement('h4');
    bestTitle.textContent = tr.hunteraEcoSecBestiary;
    const bestPill = document.createElement('span');
    bestPill.className = 'huntera-pill';
    bestPill.textContent = `${eco.bestiary.completed}/${eco.bestiary.total} · +${eco.bestiary.damagePercent}% dmg`;
    bestHead.append(bestTitle, bestPill);
    bestCard.appendChild(bestHead);

    if (eco.bestiary.currentHuntMonsters.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'huntera-empty';
      empty.textContent = tr.hunteraEcoNoBestiary;
      bestCard.appendChild(empty);
    } else {
      for (const m of eco.bestiary.currentHuntMonsters.slice(0, 6)) {
        const pct = Math.min(100, Math.round((m.kills / Math.max(1, m.killsRequired)) * 100));
        bestCard.appendChild(
          this.buildHunteraBar(
            m.name,
            `${formatHunteraCompactNumber(m.kills)}/${formatHunteraCompactNumber(m.killsRequired)} (${pct}%)`,
            pct,
            pct >= 100 ? 'stamina' : 'xp',
          ),
        );
      }
    }
    grid.appendChild(bestCard);

    // Card 5: Party (only when in party)
    if (eco.party.members.length > 0) {
      const partyCard = document.createElement('section');
      partyCard.className = 'huntera-card';
      const pHead = document.createElement('div');
      pHead.className = 'huntera-card-head';
      const pTitle = document.createElement('h4');
      pTitle.textContent = tr.hunteraEcoSecParty;
      const pCount = document.createElement('span');
      pCount.className = 'huntera-pill';
      pCount.textContent = `${eco.party.members.length}`;
      pHead.append(pTitle, pCount);
      partyCard.appendChild(pHead);

      const list = document.createElement('div');
      list.className = 'huntera-mini-list';
      for (const mem of eco.party.members) {
        const row = document.createElement('div');
        row.className = 'huntera-mini-row';
        const l = document.createElement('span');
        l.textContent = `${mem.id === eco.party.leaderId ? '★ ' : ''}${mem.name} (${Math.round(mem.healthPercent)}% HP)`;
        const r = document.createElement('span');
        r.className = 'huntera-mono';
        r.textContent = `${formatHunteraCompactNumber(mem.dps)} DPS${mem.hps > 0 ? ` · ${formatHunteraCompactNumber(mem.hps)} HPS` : ''}`;
        row.append(l, r);
        list.appendChild(row);
      }
      partyCard.appendChild(list);
      grid.appendChild(partyCard);
    }

    // Card 6: Recent alerts (when any fired)
    if (eco.recentAlerts.length > 0) {
      const alertCard = document.createElement('section');
      alertCard.className = 'huntera-card huntera-card--alerts';
      const aHead = document.createElement('div');
      aHead.className = 'huntera-card-head';
      const aTitle = document.createElement('h4');
      aTitle.textContent = tr.hunteraEcoSecAlerts;
      aHead.appendChild(aTitle);
      alertCard.appendChild(aHead);

      const list = document.createElement('div');
      list.className = 'huntera-mini-list';
      for (const al of eco.recentAlerts.slice(0, 4)) {
        const row = document.createElement('div');
        row.className = 'huntera-mini-row';
        const l = document.createElement('span');
        l.textContent = al.message;
        const r = document.createElement('span');
        r.className = 'huntera-mono';
        const d = new Date(al.timestamp);
        r.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        row.append(l, r);
        list.appendChild(row);
      }
      alertCard.appendChild(list);
      grid.appendChild(alertCard);
    }

    body.appendChild(grid);
    return body;
  }

  private buildHunteraBar(
    label: string,
    valueText: string,
    pct: number,
    variant: 'hp' | 'mp' | 'stamina' | 'xp' | 'warn',
  ): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'huntera-bar';
    const meta = document.createElement('div');
    meta.className = 'huntera-bar-meta';
    const l = document.createElement('span');
    l.textContent = label;
    const v = document.createElement('span');
    v.className = 'huntera-mono';
    v.textContent = valueText;
    meta.append(l, v);

    const track = document.createElement('div');
    track.className = 'huntera-bar-track';
    const fill = document.createElement('div');
    fill.className = `huntera-bar-fill huntera-bar-fill--${variant}`;
    fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    track.appendChild(fill);

    wrap.append(meta, track);
    return wrap;
  }

  private buildHunteraKpi(
    label: string,
    value: string,
    tone: 'accent' | 'ok' | 'danger' | 'muted',
  ): HTMLElement {
    const box = document.createElement('div');
    box.className = 'huntera-kpi';
    const l = document.createElement('span');
    l.className = 'huntera-kpi-label';
    l.textContent = label;
    const v = document.createElement('strong');
    v.className = `huntera-kpi-val huntera-kpi-val--${tone}`;
    v.textContent = value;
    box.append(l, v);
    return box;
  }

  private renderModalContent(): void {
    this.switchModalTab(this.activeModalTab);
    this.renderGamesEditor();
    this.renderProfilesEditor();
  }

  private renderGamesEditor(): void {
    if (!this.state) return;

    this.gamesListEl.textContent = '';
    for (const game of this.state.config.games) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'game-list-item';
      if (this.gameDraft?.id === game.id) {
        item.classList.add('active');
      }

      const main = document.createElement('div');
      main.className = 'game-list-item-main';

      const dot = document.createElement('span');
      dot.className = 'game-tab-dot';
      if (game.accentColor) {
        dot.style.backgroundColor = game.accentColor;
      }

      const name = document.createElement('span');
      name.className = 'game-list-item-name';
      name.textContent = game.name;

      main.append(dot, name);

      const count = document.createElement('span');
      count.className = 'game-list-item-count';
      count.textContent = `${game.profileIds.length}×`;

      item.append(main, count);
      item.addEventListener('click', () => {
        this.loadGameDraft(game);
        this.renderGamesEditor();
      });
      this.gamesListEl.appendChild(item);
    }

    if (!this.gameDraft) return;
    const draft = this.gameDraft;

    this.gameNameInput.value = draft.name;
    this.gameUrlInput.value = draft.url;
    this.gameColorInput.value = draft.accentColor;
    this.gameColorHexEl.textContent = draft.accentColor;
    this.gameLaunchModeSelect.value = draft.launchMode;
    this.gameAutoOpenInput.checked = draft.autoOpenOnStart;

    this.renderLayoutOptions(draft);
    this.renderProfileCheckboxes(draft);

    const tr = this.tr();
    const canDelete = draft.id !== null && this.state.config.games.length > 1;
    this.btnDeleteGame.disabled = !canDelete;
    this.btnDeleteGame.title =
      draft.id === null
        ? tr.deleteGameSaveFirst
        : this.state.config.games.length <= 1
          ? tr.deleteGameKeepOne
          : tr.deleteGameTitle;
  }

  private renderLayoutOptions(draft: GameDraft): void {
    const tr = this.tr();
    const allowed = getAllowedLayoutsForCount(draft.profileIds.length);
    if (!allowed.includes(draft.layoutMode)) {
      draft.layoutMode = getDefaultLayoutForCount(draft.profileIds.length);
    }

    this.gameLayoutSelect.textContent = '';
    for (const mode of allowed) {
      const option = document.createElement('option');
      option.value = mode;
      option.textContent = tr.layouts[mode].full;
      option.selected = draft.layoutMode === mode;
      this.gameLayoutSelect.appendChild(option);
    }
    this.gameLayoutSelect.value = draft.layoutMode;
  }

  private renderProfileCheckboxes(draft: GameDraft): void {
    if (!this.state) return;
    const tr = this.tr();

    const maxProfiles = draft.maxProfiles;
    const limitReached =
      maxProfiles !== undefined && draft.profileIds.length >= maxProfiles;

    if (maxProfiles !== undefined) {
      this.gameMaxProfilesWarningEl.classList.remove('hidden');
      this.gameMaxProfilesWarningEl.textContent = tr.maxProfilesLimit(maxProfiles);
    } else {
      this.gameMaxProfilesWarningEl.classList.add('hidden');
    }

    this.gameProfilesSummaryEl.textContent = tr.profilesCountSummary(
      draft.profileIds.length,
    );

    this.gameProfilesCheckboxesEl.textContent = '';
    for (const profile of this.state.config.profiles) {
      const isChecked = draft.profileIds.includes(profile.id);
      const isDisabled = !isChecked && limitReached;

      const label = document.createElement('label');
      label.className = 'profile-checkbox-card';
      if (isChecked) label.classList.add('checked');
      if (isDisabled) label.classList.add('disabled');

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = isChecked;
      checkbox.disabled = isDisabled;

      checkbox.addEventListener('change', () => {
        if (checkbox.checked) {
          if (maxProfiles !== undefined && draft.profileIds.length >= maxProfiles) {
            checkbox.checked = false;
            return;
          }
          if (!draft.profileIds.includes(profile.id)) {
            draft.profileIds = [...draft.profileIds, profile.id];
          }
        } else {
          draft.profileIds = draft.profileIds.filter((id) => id !== profile.id);
        }

        const nextAllowed = getAllowedLayoutsForCount(draft.profileIds.length);
        if (!nextAllowed.includes(draft.layoutMode)) {
          draft.layoutMode = getDefaultLayoutForCount(draft.profileIds.length);
        }
        this.hideError(this.gameFormErrorEl);
        this.renderLayoutOptions(draft);
        this.renderProfileCheckboxes(draft);
      });

      const meta = document.createElement('div');
      meta.className = 'profile-checkbox-meta';

      const title = document.createElement('span');
      title.className = 'profile-checkbox-title';
      title.textContent = profile.label;

      const sub = document.createElement('span');
      sub.className = 'profile-checkbox-sub';
      sub.textContent = profile.chromeProfileHint
        ? `Chrome: ${profile.chromeProfileHint}`
        : profile.partition;

      meta.append(title, sub);
      label.append(checkbox, meta);
      this.gameProfilesCheckboxesEl.appendChild(label);
    }
  }

  private renderExtensionsEditor(): void {
    if (!this.state) return;
    const tr = this.tr();
    this.extensionsListEl.textContent = '';

    const extensions = this.state.extensions ?? [];
    if (extensions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'extensions-empty';
      empty.textContent = tr.extensionsEmpty;
      this.extensionsListEl.appendChild(empty);
      return;
    }

    for (const ext of extensions) {
      const card = document.createElement('div');
      card.className = 'extension-card';
      if (!ext.enabled) card.classList.add('extension-card--disabled');

      const head = document.createElement('div');
      head.className = 'extension-card-head';

      const info = document.createElement('div');
      info.className = 'extension-card-info';

      const titleRow = document.createElement('div');
      titleRow.className = 'extension-card-title-row';

      const nameEl = document.createElement('strong');
      nameEl.textContent = ext.name;

      const verEl = document.createElement('span');
      verEl.className = 'profile-badge';
      verEl.textContent = `v${ext.version}`;

      const hasCompatWarning = !ext.error && (ext.unsupportedApis?.length ?? 0) > 0;

      const statusEl = document.createElement('span');
      statusEl.className = `extension-status ${
        ext.error
          ? 'extension-status--err'
          : ext.enabled && hasCompatWarning
            ? 'extension-status--warn'
            : ext.enabled
              ? 'extension-status--on'
              : ''
      }`;
      statusEl.textContent = ext.error
        ? tr.extStatusError
        : ext.enabled && hasCompatWarning
          ? tr.extStatusLimited
          : ext.enabled
            ? tr.extStatusActive
            : tr.extStatusPaused;

      titleRow.append(nameEl, verEl, statusEl);
      info.appendChild(titleRow);

      if (ext.description) {
        const desc = document.createElement('p');
        desc.className = 'extension-card-desc';
        desc.textContent = ext.description;
        info.appendChild(desc);
      }

      if (ext.error) {
        const err = document.createElement('p');
        err.className = 'extension-card-error';
        err.textContent = ext.error;
        info.appendChild(err);
      }

      const controls = document.createElement('div');
      controls.className = 'extension-card-controls';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'btn btn-secondary btn-sm';
      toggleBtn.textContent = ext.enabled ? tr.extBtnPause : tr.extBtnEnable;
      toggleBtn.addEventListener('click', () => {
        this.runAction(this.api.toggleExtension(ext.slug, !ext.enabled));
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn btn-danger btn-sm';
      removeBtn.textContent = tr.extBtnRemove;
      removeBtn.addEventListener('click', () => {
        if (window.confirm(tr.extRemoveConfirm(ext.name))) {
          this.runAction(this.api.removeExtension(ext.slug));
        }
      });

      controls.append(toggleBtn, removeBtn);
      head.append(info, controls);
      card.appendChild(head);

      if (hasCompatWarning) {
        const warnBox = document.createElement('div');
        warnBox.className = 'extension-card-warning';

        const warnText = document.createElement('span');
        warnText.textContent = `⚠ ${tr.extCompatWarning(ext.unsupportedApis)}`;

        const switchBtn = document.createElement('button');
        switchBtn.type = 'button';
        switchBtn.className = 'btn btn-secondary btn-sm extension-compat-btn';
        switchBtn.textContent = tr.extBtnSwitchToGames;
        switchBtn.addEventListener('click', () => {
          this.switchModalTab('games');
        });

        warnBox.append(warnText, switchBtn);
        card.appendChild(warnBox);
      }

      if (ext.enabled && ext.popupPath) {
        const popupsRow = document.createElement('div');
        popupsRow.className = 'extension-popups-row';

        const label = document.createElement('span');
        label.className = 'extension-popups-label';
        label.textContent = tr.extOpenPopupIn;
        popupsRow.appendChild(label);

        for (const prof of this.state.config.profiles) {
          const shortTag = prof.id.replace('profile-', 'P');
          const openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.className = 'btn btn-secondary btn-sm';
          openBtn.textContent = `↗ ${shortTag}`;
          openBtn.title = tr.extOpenPopupTitle(ext.name, prof.label);
          openBtn.addEventListener('click', () => {
            this.runAction(
              this.api.openExtensionPopup(ext.slug, prof.id),
              tr.extOpenPopupError(ext.name),
            );
          });
          popupsRow.appendChild(openBtn);
        }
        card.appendChild(popupsRow);
      }

      this.extensionsListEl.appendChild(card);
    }
  }

  private renderProfilesEditor(): void {
    const tr = this.tr();
    this.profilesListEl.textContent = '';

    for (const profile of this.profileDrafts) {
      const card = document.createElement('div');
      card.className = 'profile-editor-card';

      const meta = document.createElement('div');
      meta.className = 'profile-editor-meta';

      const partitionBadge = document.createElement('span');
      partitionBadge.className = 'profile-badge';
      partitionBadge.textContent = profile.partition;
      meta.appendChild(partitionBadge);

      if (profile.chromeProfileHint) {
        const hint = document.createElement('span');
        hint.className = 'profile-hint';
        hint.textContent = `Chrome: ${profile.chromeProfileHint}`;
        meta.appendChild(hint);
      }

      const field = document.createElement('label');
      field.className = 'field';

      const labelSpan = document.createElement('span');
      labelSpan.className = 'field-label';
      labelSpan.textContent = tr.profileNameLabel(profile.id);

      const input = document.createElement('input');
      input.type = 'text';
      input.required = true;
      input.maxLength = 60;
      input.value = profile.label;
      input.addEventListener('input', () => {
        profile.label = input.value;
      });

      field.append(labelSpan, input);

      const browserField = document.createElement('label');
      browserField.className = 'field';

      const browserLabel = document.createElement('span');
      browserLabel.className = 'field-label';
      browserLabel.textContent = tr.profileBrowserLabel;

      const browserSelect = document.createElement('select');
      const isolatedOpt = document.createElement('option');
      isolatedOpt.value = '';
      isolatedOpt.textContent = tr.profileBrowserIsolated;
      browserSelect.appendChild(isolatedOpt);

      const currentHint = (profile.chromeProfileHint ?? '').trim();
      let matchedCurrent = currentHint === '';

      for (const detected of this.detectedBrowserProfiles) {
        const opt = document.createElement('option');
        opt.value = detected.id;
        opt.textContent = detected.displayName;
        if (
          currentHint === detected.id ||
          (!currentHint.includes(':') && currentHint.toLowerCase() === detected.profileDirectory.toLowerCase())
        ) {
          opt.selected = true;
          matchedCurrent = true;
        }
        browserSelect.appendChild(opt);
      }

      if (!matchedCurrent && currentHint) {
        const customOpt = document.createElement('option');
        customOpt.value = currentHint;
        customOpt.textContent = tr.profileBrowserCustom(currentHint);
        customOpt.selected = true;
        browserSelect.appendChild(customOpt);
      }

      browserSelect.addEventListener('change', () => {
        const val = browserSelect.value.trim();
        if (val) {
          profile.chromeProfileHint = val;
        } else {
          delete profile.chromeProfileHint;
        }
      });

      browserField.append(browserLabel, browserSelect);

      const actions = document.createElement('div');
      actions.className = 'profile-editor-actions';

      const accountsButton = document.createElement('button');
      accountsButton.type = 'button';
      accountsButton.className = 'btn btn-sm btn-secondary';
      accountsButton.textContent = tr.profileOpenBrowser;
      accountsButton.title = tr.profileOpenBrowserTitle;
      accountsButton.addEventListener('click', () => {
        this.runAction(
          this.api.openProfileAccounts(profile.id).then((res) => {
            this.showToast(res.message, res.isolated ? 'info' : 'error');
          }),
        );
      });

      const clearButton = document.createElement('button');
      clearButton.type = 'button';
      clearButton.className = 'btn btn-sm btn-danger';
      clearButton.textContent = tr.profileClearSession;
      clearButton.addEventListener('click', () => {
        const label = profile.label.trim() || profile.id;
        if (window.confirm(tr.profileClearConfirm(label))) {
          this.runAction(this.api.clearProfileSession(profile.id));
        }
      });

      actions.append(accountsButton, clearButton);
      if (this.profileDrafts.length > 1) {
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'btn btn-sm btn-ghost';
        removeBtn.textContent = 'Remover';
        removeBtn.addEventListener('click', () => {
          if (this.profileDrafts.length <= 1) return;
          this.profileDrafts = this.profileDrafts.filter((p) => p.id !== profile.id);
          this.renderProfilesEditor();
        });
        actions.appendChild(removeBtn);
      }
      card.append(meta, field, browserField, actions);
      this.profilesListEl.appendChild(card);
    }
    this.btnAddProfile.disabled = this.profileDrafts.length >= 8;
  }

  private async handleSaveGame(): Promise<void> {
    if (!this.state || !this.gameDraft) return;
    const tr = this.tr();
    this.hideError(this.gameFormErrorEl);

    const name = this.gameDraft.name.trim();
    const url = this.gameDraft.url.trim();

    if (!name) {
      this.showError(this.gameFormErrorEl, tr.errGameNameRequired);
      return;
    }
    if (!isValidHttpUrl(url)) {
      this.showError(this.gameFormErrorEl, tr.errInvalidUrl);
      return;
    }
    if (this.gameDraft.profileIds.length === 0) {
      this.showError(this.gameFormErrorEl, tr.errSelectOneProfile);
      return;
    }

    const existingIds = new Set(this.state.config.games.map((g) => g.id));
    const isNew = this.gameDraft.id === null;
    const gameId = this.gameDraft.id ?? slugifyGameId(name, existingIds);

    const allowedLayouts = getAllowedLayoutsForCount(this.gameDraft.profileIds.length);
    const layoutMode = allowedLayouts.includes(this.gameDraft.layoutMode)
      ? this.gameDraft.layoutMode
      : getDefaultLayoutForCount(this.gameDraft.profileIds.length);

    const payload: GameConfig = {
      id: gameId,
      name,
      url,
      profileIds: [...this.gameDraft.profileIds],
      layoutMode,
      launchMode: this.gameDraft.launchMode,
      accentColor: this.gameDraft.accentColor,
    };
    if (this.gameDraft.maxProfiles !== undefined) {
      payload.maxProfiles = this.gameDraft.maxProfiles;
    }
    if (this.gameDraft.autoOpenOnStart) {
      payload.autoOpenOnStart = true;
    }

    try {
      if (isNew) {
        await this.api.addGame(payload);
      } else {
        await this.api.updateGame(payload);
      }
      await this.closeModal();
    } catch (error) {
      this.showError(
        this.gameFormErrorEl,
        error instanceof Error ? error.message : this.tr().errSaveGame,
      );
    }
  }

  private async handleDeleteGame(): Promise<void> {
    if (!this.state || !this.gameDraft?.id) return;
    if (this.state.config.games.length <= 1) return;

    this.hideError(this.gameFormErrorEl);
    try {
      const nextState = await this.api.deleteGame(this.gameDraft.id);
      const nextSelected =
        findActiveGame(nextState) ?? nextState.config.games[0];
      if (nextSelected) {
        this.loadGameDraft(nextSelected);
      } else {
        this.startNewGameDraft();
      }
      this.renderGamesEditor();
    } catch (error) {
      this.showError(
        this.gameFormErrorEl,
        error instanceof Error ? error.message : this.tr().errDeleteGame,
      );
    }
  }

  private async handleSaveProfiles(): Promise<void> {
    const tr = this.tr();
    this.hideError(this.profilesFormErrorEl);

    const sanitized: ProfileConfig[] = [];
    for (const profile of this.profileDrafts) {
      const label = profile.label.trim();
      if (!label) {
        this.showError(
          this.profilesFormErrorEl,
          tr.errEmptyProfileLabel(profile.id),
        );
        return;
      }
      const nextProfile: ProfileConfig = {
        id: profile.id,
        label,
        partition: profile.partition,
      };
      if (profile.chromeProfileHint && profile.chromeProfileHint.trim().length > 0) {
        nextProfile.chromeProfileHint = profile.chromeProfileHint.trim();
      }
      sanitized.push(nextProfile);
    }

    try {
      await this.api.updateProfiles(sanitized);
      await this.closeModal();
    } catch (error) {
      this.showError(
        this.profilesFormErrorEl,
        error instanceof Error ? error.message : tr.errSaveProfiles,
      );
    }
  }

  private showError(el: HTMLElement, message: string): void {
    el.textContent = message;
    el.classList.remove('hidden');
  }

  private hideError(el: HTMLElement): void {
    el.textContent = '';
    el.classList.add('hidden');
  }
}

async function bootstrap(): Promise<void> {
  if (!window.idleViewer) {
    const layer = document.getElementById('panel-headers-layer');
    if (layer) {
      const msg = document.createElement('div');
      msg.className = 'form-error';
      msg.style.margin = '60px auto';
      msg.style.maxWidth = '460px';
      msg.textContent = 'API preload (window.idleViewer) não disponível.';
      layer.appendChild(msg);
    }
    return;
  }

  const controller = new IdleViewerController(window.idleViewer);
  await controller.init();
}

void bootstrap();
