import type { CpuSaverMode } from '../shared/cpu-saver.js';
import type { DetectedBrowserProfile } from '../shared/external-browser.js';
import type { HunteraEcoProfileSnapshot } from '../shared/huntera.js';
import type { MisterFcEcoProfileSnapshot } from '../shared/misterfc.js';
import type { IdleViewerApi } from '../shared/ipc.js';
import type { ChangelogPayload } from '../shared/changelog.js';
import type { DetectedProfileAccounts } from '../shared/profile-accounts.js';
import type {
  LiveChannel,
  LivePanelRect,
  LivePlatform,
  LivePlatformFilter,
  LiveSelectionStrategy,
  LivesSnapshot,
  OptionalTab,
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
import { CatalogView } from './catalog-view.js';
import { getEcoTranslations } from './eco-i18n.js';
import {
  buildHunteraPanel,
  buildMisterFcPanel,
  buildProfileSummary,
  formatCompactNumber,
  formatDuration,
  hunteraLiveTotals,
  type EcoViewContext,
} from './eco-views.js';
import {
  applyStaticTranslations,
  getNextLanguage,
  getTranslations,
  type RendererTranslations,
} from './i18n.js';
import { L, setMessageLanguage, StaticTexts } from './messages.js';
import { isModifierOnly, shortcutFromKeyEvent } from './shortcut-keys.js';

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

const CPU_MODE_CYCLE: readonly CpuSaverMode[] = ['balanced', 'eco', 'ultra', 'off'];

function effectiveCpuMode(
  gameMode: CpuSaverMode | undefined,
  globalMode: CpuSaverMode | undefined,
): CpuSaverMode {
  return gameMode ?? globalMode ?? 'balanced';
}

function nextCpuMode(mode: CpuSaverMode): CpuSaverMode {
  const idx = CPU_MODE_CYCLE.indexOf(mode);
  return CPU_MODE_CYCLE[(idx + 1) % CPU_MODE_CYCLE.length];
}

function cpuModePillLabel(mode: CpuSaverMode): string {
  switch (mode) {
    case 'balanced':
      return L`⚡ CPU: Auto`;
    case 'eco':
      return L`🌿 CPU: Eco`;
    case 'ultra':
      return L`🧊 CPU: Ultra`;
    case 'off':
      return L`🔥 CPU: 60`;
  }
}

function cpuModeCompactLabel(mode: CpuSaverMode): string {
  switch (mode) {
    case 'balanced':
      return '⚡ Auto';
    case 'eco':
      return '🌿 Eco';
    case 'ultra':
      return '🧊 Ultra';
    case 'off':
      return '🔥 60';
  }
}

function cpuModeDesc(mode: CpuSaverMode): string {
  switch (mode) {
    case 'balanced':
      return L`60 FPS visível · 2 FPS em segundo plano (timers e farm intactos)`;
    case 'eco':
      return L`20 FPS visível · 1 FPS em segundo plano (reduz ~65% da CPU em Canvas/WebGL)`;
    case 'ultra':
      return L`10 FPS visível · 0,5 FPS em segundo plano (máxima economia mantendo farm)`;
    case 'off':
      return L`Sem limitação de FPS (60 FPS contínuo)`;
  }
}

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
  cpuSaverMode: CpuSaverMode | '';
}

function getRequiredElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(L`Elemento obrigatório não encontrado: #${id}`);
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

type ModalTab = 'games' | 'profiles' | 'extensions' | 'shortcuts';

/** ' (Ctrl+1)' for a tooltip, or nothing when the tab has no shortcut. */
function shortcutHint(shortcut: string | undefined): string {
  return shortcut ? ` (${shortcut})` : '';
}

/** Shows '(Ctrl+1)' next to a tab's name, so the way to open it is in sight. */
function setShortcutLabel(el: HTMLElement, shortcut: string | undefined): void {
  el.textContent = shortcut ? `(${shortcut})` : '';
  el.classList.toggle('hidden', !shortcut);
}

class IdleViewerController {
  private readonly api: IdleViewerApi;
  private state: ViewerStateSnapshot | null = null;
  private activeModalTab: ModalTab = 'games';
  /** The tab whose shortcut is being recorded in the Atalhos settings, if any. */
  private capturingShortcutTab: string | null = null;
  private draggedGameId: string | null = null;
  private readonly catalogView: CatalogView;
  /** Captured before anything renders, while the document still holds its Portuguese source. */
  private readonly staticTexts = new StaticTexts(document.body);
  private gameDraft: GameDraft | null = null;
  private profileDrafts: ProfileConfig[] = [];
  private detectedBrowserProfiles: DetectedBrowserProfile[] = [];
  private toastEl: HTMLElement | null = null;
  private toastTimer: number | null = null;

  private readonly topBarEl = getRequiredElement<HTMLElement>('top-bar');
  private readonly btnLivesTab = getRequiredElement<HTMLElement>('btn-lives-tab');
  private readonly btnCatalogTab = getRequiredElement<HTMLElement>('btn-catalog-tab');
  private readonly btnHideLives = getRequiredElement<HTMLButtonElement>('btn-hide-lives');
  private readonly btnHideCatalog = getRequiredElement<HTMLButtonElement>('btn-hide-catalog');
  private readonly dividerOptionalTabsEl = getRequiredElement<HTMLElement>('divider-optional-tabs');
  private readonly toggleShowLives = getRequiredElement<HTMLInputElement>('toggle-show-lives');
  private readonly toggleShowCatalog = getRequiredElement<HTMLInputElement>('toggle-show-catalog');
  private confirmHideLivesUntil = 0;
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
  private readonly btnMetricsModalUnloadInactive = getRequiredElement<HTMLButtonElement>('btn-metrics-modal-unload-inactive');
  private readonly btnMetricsModalDone = getRequiredElement<HTMLButtonElement>('btn-metrics-modal-done');
  private readonly metricsGlobalCpuSelect = getRequiredElement<HTMLSelectElement>('metrics-global-cpu-select');
  private readonly metricsSortGroupEl = getRequiredElement<HTMLElement>('metrics-sort-group');
  private metricsSortBy: 'ram' | 'cpu' = 'ram';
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
  private readonly btnGameCpuMode = getRequiredElement<HTMLButtonElement>('btn-game-cpu-mode');
  private readonly gameCpuModeLabelEl = getRequiredElement<HTMLElement>('game-cpu-mode-label');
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
  private readonly btnGameSummary = getRequiredElement<HTMLButtonElement>('btn-game-summary');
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
  private readonly livesStrategySelect = getRequiredElement<HTMLSelectElement>('lives-strategy-select');
  private readonly livesPlatformSelect = getRequiredElement<HTMLSelectElement>('lives-platform-select');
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
  private readonly livesAccountsHeadingEl = getRequiredElement<HTMLElement>('lives-accounts-heading');
  private readonly livesAccountsHintEl = getRequiredElement<HTMLElement>('lives-accounts-hint');
  private readonly livesAccountsChipsEl = getRequiredElement<HTMLElement>('lives-accounts-chips');
  private readonly btnLivesCardAuthTwitch = getRequiredElement<HTMLButtonElement>('btn-lives-card-auth-twitch');
  private readonly livesCardAuthTwitchLabelEl = getRequiredElement<HTMLElement>('lives-card-auth-twitch-label');
  private readonly btnLivesCardAuthKick = getRequiredElement<HTMLButtonElement>('btn-lives-card-auth-kick');
  private readonly livesCardAuthKickLabelEl = getRequiredElement<HTMLElement>('lives-card-auth-kick-label');
  private readonly livesChannelsCountEl = getRequiredElement<HTMLElement>('lives-channels-count');
  private readonly livesChannelsSearchEl = getRequiredElement<HTMLInputElement>('lives-channels-search');
  private readonly livesChannelsPlatformFilterEl = getRequiredElement<HTMLElement>('lives-channels-platform-filter');
  private readonly livesChannelsSortEl = getRequiredElement<HTMLElement>('lives-channels-sort');
  private readonly livesChannelsGridEl = getRequiredElement<HTMLElement>('lives-channels-grid');
  private livesCatalogQuery = '';
  private livesCatalogPlatform: 'all' | 'twitch' | 'kick' = 'all';
  private livesCatalogSort: 'default' | 'points' = 'default';
  private isLoadingOnlineLives = false;
  private lastSeenLiveNotificationId = 0;
  private lastRenderedGameId: string | null = null;

  private readonly modalEl = getRequiredElement<HTMLElement>('settings-modal');
  private readonly modalBackdropEl = getRequiredElement<HTMLElement>('modal-backdrop');
  private readonly modalAppVersionEl = getRequiredElement<HTMLButtonElement>('modal-app-version');
  private readonly changelogModalEl = getRequiredElement<HTMLElement>('changelog-modal');
  private readonly changelogModalBackdropEl = getRequiredElement<HTMLElement>('changelog-modal-backdrop');
  private readonly changelogModalTitleEl = getRequiredElement<HTMLElement>('changelog-modal-title');
  private readonly changelogModalVersionEl = getRequiredElement<HTMLElement>('changelog-modal-version');
  private readonly changelogUpdateBannerEl = getRequiredElement<HTMLElement>('changelog-update-banner');
  private readonly changelogEntriesEl = getRequiredElement<HTMLElement>('changelog-entries');
  private readonly btnChangelogCheckUpdates = getRequiredElement<HTMLButtonElement>('btn-changelog-check-updates');
  private readonly btnChangelogClose = getRequiredElement<HTMLButtonElement>('btn-changelog-close');
  private readonly btnChangelogGithub = getRequiredElement<HTMLButtonElement>('btn-changelog-github');
  private readonly btnChangelogDone = getRequiredElement<HTMLButtonElement>('btn-changelog-done');
  private changelogModalOpen = false;
  private changelogPayload: ChangelogPayload | null = null;
  private changelogAutoChecked = false;
  private changelogJustUpdated = false;
  private readonly btnCheckUpdates = getRequiredElement<HTMLButtonElement>('btn-check-updates');
  private readonly btnModalClose = getRequiredElement<HTMLButtonElement>('btn-modal-close');
  private readonly modalTabGames = getRequiredElement<HTMLButtonElement>('modal-tab-games');
  private readonly modalTabProfiles = getRequiredElement<HTMLButtonElement>('modal-tab-profiles');
  private readonly modalTabExtensions = getRequiredElement<HTMLButtonElement>('modal-tab-extensions');
  private readonly tabGamesEl = getRequiredElement<HTMLElement>('tab-games');
  private readonly tabProfilesEl = getRequiredElement<HTMLElement>('tab-profiles');
  private readonly tabExtensionsEl = getRequiredElement<HTMLElement>('tab-extensions');
  private readonly modalTabShortcuts = getRequiredElement<HTMLButtonElement>('modal-tab-shortcuts');
  private readonly tabShortcutsEl = getRequiredElement<HTMLElement>('tab-shortcuts');
  private readonly shortcutsListEl = getRequiredElement<HTMLElement>('shortcuts-list');
  private readonly catalogTabKeyEl = getRequiredElement<HTMLElement>('catalog-tab-key');
  private readonly livesTabKeyEl = getRequiredElement<HTMLElement>('lives-tab-key');
  private readonly toggleMinimizeTray = getRequiredElement<HTMLInputElement>('toggle-minimize-tray');
  private readonly toggleLaunchLogin = getRequiredElement<HTMLInputElement>('toggle-launch-login');
  private readonly toggleAutoRecover = getRequiredElement<HTMLInputElement>('toggle-auto-recover');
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
  private readonly gameCpuModeSelect = getRequiredElement<HTMLSelectElement>('game-cpu-mode-select');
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
  private readonly btnDetectAccounts = getRequiredElement<HTMLButtonElement>('btn-detect-accounts');
  private readonly detectedAccountsTitleEl = getRequiredElement<HTMLElement>('detected-accounts-title');
  private readonly detectedAccountsNoteEl = getRequiredElement<HTMLElement>('detected-accounts-note');
  private readonly detectedAccountsListEl = getRequiredElement<HTMLElement>('detected-accounts-list');
  private detectedAccountsScanned = false;
  private readonly profilesFormErrorEl = getRequiredElement<HTMLElement>('profiles-form-error');
  private readonly btnCancelProfiles = getRequiredElement<HTMLButtonElement>('btn-cancel-profiles');

  constructor(api: IdleViewerApi) {
    this.api = api;
    this.catalogView = new CatalogView(
      getRequiredElement('catalog-view'),
      this.btnCatalogTab,
      api,
      (action) => this.runAction(action),
      (message, kind) => this.showToast(message, kind),
    );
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
    this.btnTabMetrics.classList.toggle('hidden', state.activeSection === 'catalog');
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
      (openLivesCount > 0 ? tr.livesTabTooltipOpen(openLivesCount) : tr.livesTabTooltipIdle) +
      shortcutHint(state.tabShortcuts.lives);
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

  private renderFormattedInlineText(container: HTMLElement, text: string): void {
    const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let last = 0;
    for (const match of text.matchAll(tokenRe)) {
      const idx = match.index ?? 0;
      if (idx > last) {
        container.appendChild(document.createTextNode(text.slice(last, idx)));
      }
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        const strong = document.createElement('strong');
        this.renderFormattedInlineText(strong, token.slice(2, -2));
        container.appendChild(strong);
      } else if (token.startsWith('`') && token.endsWith('`')) {
        const code = document.createElement('code');
        code.textContent = token.slice(1, -1);
        container.appendChild(code);
      }
      last = idx + token.length;
    }
    if (last < text.length) {
      container.appendChild(document.createTextNode(text.slice(last)));
    }
  }

  private parseReleaseNotesBlocks(markdown: string): Array<{ heading: string | null; items: string[] }> {
    const sections: Array<{ heading: string | null; items: string[] }> = [];
    let current: { heading: string | null; items: string[] } | null = null;
    const ensure = (heading: string | null) => {
      if (!current || (heading !== null && current.heading !== heading)) {
        current = { heading, items: [] };
        sections.push(current);
      }
      return current;
    };
    const clean = (raw: string) => raw.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
    for (const rawLine of markdown.replace(/\r\n/g, '\n').split('\n')) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed === '---') continue;
      const h = /^#{2,4}\s+(.+)$/.exec(trimmed);
      if (h) {
        const heading = clean(h[1]);
        if (heading) {
          current = { heading, items: [] };
          sections.push(current);
        }
        continue;
      }
      const b = /^[-*•]\s+(.+)$/.exec(trimmed);
      const text = clean(b ? b[1] : trimmed);
      if (text) ensure(current?.heading ?? null).items.push(text);
    }
    return sections.filter((s) => s.items.length > 0);
  }

  private async openChangelogModal(justUpdated = false): Promise<void> {
    if (!this.state) return;
    this.changelogJustUpdated = justUpdated;
    this.changelogModalOpen = true;
    this.changelogModalEl.classList.remove('hidden');
    await this.api.setModalOpen(true);
    if (!this.changelogPayload) {
      try {
        this.changelogPayload = await this.api.getChangelog();
      } catch {
        this.changelogPayload = {
          currentVersion: this.state.update.currentVersion,
          entries: [],
        };
      }
    }
    if (this.state) {
      this.renderChangelogModal(this.state);
      const cur = this.state.update.currentVersion;
      if (this.state.config.lastSeenChangelogVersion !== cur) {
        void this.api.markChangelogSeen(cur).catch(() => {});
      }
    }
  }

  private async closeChangelogModal(): Promise<void> {
    this.changelogModalOpen = false;
    this.changelogJustUpdated = false;
    this.changelogModalEl.classList.add('hidden');
    if (this.state?.modalOpen) {
      await this.api.setModalOpen(false);
    }
  }

  private renderChangelogModal(state: ViewerStateSnapshot): void {
    const tr = this.tr();
    const update = state.update;
    const currentVer = update.currentVersion;

    this.changelogModalTitleEl.textContent = this.changelogJustUpdated
      ? L`Atualizado para v${currentVer}`
      : L`Novidades e Changelog`;
    this.changelogModalVersionEl.textContent = `v${currentVer}`;
    this.btnChangelogGithub.textContent = L`Ver no GitHub`;
    this.btnChangelogDone.textContent = L`Fechar`;
    this.btnChangelogCheckUpdates.disabled =
      update.status === 'checking' || update.status === 'downloading';
    this.btnChangelogCheckUpdates.textContent =
      update.status === 'checking'
        ? tr.checkUpdatesChecking
        : update.status === 'downloading'
          ? tr.checkUpdatesDownloading(update.downloadPercent)
          : tr.checkUpdatesBtn;

    const hasIncoming =
      (update.status === 'available' ||
        update.status === 'downloading' ||
        update.status === 'ready') &&
      Boolean(update.latestVersion);

    this.changelogUpdateBannerEl.textContent = '';
    this.changelogUpdateBannerEl.classList.toggle('hidden', !hasIncoming);
    if (hasIncoming && update.latestVersion) {
      const top = document.createElement('div');
      top.className = 'changelog-update-banner-head';

      const title = document.createElement('div');
      title.className = 'changelog-update-banner-title';
      title.textContent = L`Nova versão disponível: v${update.latestVersion}`;

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'btn btn-primary btn-sm';
      actionBtn.disabled = update.status === 'downloading';
      actionBtn.textContent =
        update.status === 'downloading'
          ? L`Baixando v${update.latestVersion} (${update.downloadPercent}%)`
          : update.status === 'ready'
            ? L`Instalar v${update.latestVersion} e reiniciar`
            : L`Baixar e atualizar para v${update.latestVersion}`;
      actionBtn.addEventListener('click', () => {
        this.runAction(this.api.installUpdate(), L`Erro ao iniciar atualização.`);
      });

      top.append(title, actionBtn);
      this.changelogUpdateBannerEl.appendChild(top);

      if (update.releaseNotes) {
        const notesWrap = document.createElement('div');
        notesWrap.className = 'changelog-sections';
        for (const sec of this.parseReleaseNotesBlocks(update.releaseNotes)) {
          const secEl = document.createElement('div');
          secEl.className = 'changelog-section';
          if (sec.heading) {
            const h4 = document.createElement('h4');
            h4.textContent = sec.heading;
            secEl.appendChild(h4);
          }
          const ul = document.createElement('ul');
          for (const item of sec.items) {
            const li = document.createElement('li');
            this.renderFormattedInlineText(li, item);
            ul.appendChild(li);
          }
          secEl.appendChild(ul);
          notesWrap.appendChild(secEl);
        }
        this.changelogUpdateBannerEl.appendChild(notesWrap);
      }
    }

    this.changelogEntriesEl.textContent = '';
    const entries = this.changelogPayload?.entries ?? [];
    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'live-empty-note';
      empty.textContent = L`Nenhum registro de versão encontrado.`;
      this.changelogEntriesEl.appendChild(empty);
      return;
    }

    for (const entry of entries) {
      const isCurrent = entry.version === currentVer;
      const card = document.createElement('article');
      card.className = `changelog-entry${isCurrent ? ' is-current' : ''}`;

      const head = document.createElement('div');
      head.className = 'changelog-entry-head';

      const verWrap = document.createElement('div');
      verWrap.className = 'changelog-entry-ver-wrap';

      const ver = document.createElement('span');
      ver.className = 'changelog-entry-version';
      ver.textContent = `v${entry.version}`;
      verWrap.appendChild(ver);

      if (isCurrent) {
        const badge = document.createElement('span');
        badge.className = 'changelog-current-badge';
        badge.textContent = L`Versão atual`;
        verWrap.appendChild(badge);
      }

      head.appendChild(verWrap);
      if (entry.date) {
        const dateEl = document.createElement('span');
        dateEl.className = 'changelog-entry-date';
        dateEl.textContent = entry.date;
        head.appendChild(dateEl);
      }
      card.appendChild(head);

      const sectionsWrap = document.createElement('div');
      sectionsWrap.className = 'changelog-sections';
      for (const sec of entry.sections) {
        const secEl = document.createElement('div');
        secEl.className = 'changelog-section';
        if (sec.heading) {
          const h4 = document.createElement('h4');
          h4.textContent = sec.heading;
          secEl.appendChild(h4);
        }
        const ul = document.createElement('ul');
        for (const item of sec.items) {
          const li = document.createElement('li');
          this.renderFormattedInlineText(li, item);
          ul.appendChild(li);
        }
        secEl.appendChild(ul);
        sectionsWrap.appendChild(secEl);
      }
      card.appendChild(sectionsWrap);
      this.changelogEntriesEl.appendChild(card);
    }
  }

  private getActiveLivesProfileLabel(state: ViewerStateSnapshot): string {
    const pid = state.lives.sessionProfileId;
    if (!pid) return L`Isolada (Lives)`;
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
      ? L`Jogos (${enabledSet.size}/${supported.length})`
      : L`Jogos`;

    this.livesGamesFilterHeadingEl.textContent = L`🎯 Carregar lives de quais jogos (salvo em ${profileLabel}):`;
    this.livesGamesModalDescEl.textContent = L`Escolha de quais jogos "Carregar Lives Online" vai buscar e abrir lives. Salvo automaticamente em: ${profileLabel}.`;

    this.livesGamesFilterChipsEl.textContent = '';
    for (const gid of supported) {
      const game = gamesById.get(gid);
      const selected = enabledSet.has(gid);
      const src = lives.sources.find((s) => s.gameId === gid);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `live-game-chip${selected ? ' is-selected' : ''}`;
      chip.setAttribute('aria-pressed', String(selected));
      chip.style.setProperty('--chip-color', game?.accentColor ?? '#3b82f6');
      const dot = document.createElement('span');
      dot.className = 'live-game-chip-dot';
      dot.style.backgroundColor = game?.accentColor ?? '#3b82f6';
      const label = document.createElement('span');
      label.textContent = `${selected ? '✓ ' : ''}${game?.name ?? gid}`;
      chip.append(dot, label);
      if (src && src.liveCount > 0) {
        const count = document.createElement('span');
        count.className = 'live-game-chip-count';
        count.textContent = String(src.liveCount);
        chip.appendChild(count);
      }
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
        meta.textContent = src && src.liveCount > 0 ? L`${src.liveCount} ao vivo` : selected ? L`Ativo` : L`Ignorado`;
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
    noneOpt.textContent = L`Geral (sem jogo vinculado)`;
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
    this.timersBtnLabelEl.textContent = formatDuration(remMs);
    this.timersBtnLabelEl.classList.remove('hidden');
    this.btnTimers.classList.add('timers-btn--active');
  }

  private renderTimersList(state: ViewerStateSnapshot): void {
    this.timersListEl.textContent = '';
    const items = state.timers ?? [];
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'huntera-empty';
      empty.textContent = L`Nenhum lembrete criado ainda. Use os atalhos acima pra criar alertas de boss, colheita ou drops.`;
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
      parts.push(timer.recurring ? L`a cada ${timer.intervalMinutes}m` : `${timer.intervalMinutes}m`);
      if (timer.sendToDiscord) parts.push('Discord');
      if (timer.enabled) {
        parts.push(L`faltam ${formatDuration(Math.max(0, timer.nextFireAt - now))}`);
      } else {
        parts.push(L`pausado / concluído`);
      }
      meta.textContent = parts.join(' · ');
      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'timer-item-actions';
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'btn btn-ghost btn-sm';
      toggleBtn.textContent = timer.enabled ? '⏸' : '▶';
      toggleBtn.title = timer.enabled ? L`Pausar` : L`Reiniciar contagem`;
      toggleBtn.addEventListener('click', () => {
        this.runAction(this.api.timersToggle(timer.id));
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-sm';
      delBtn.textContent = '✕';
      delBtn.title = L`Remover lembrete`;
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
    const globalCpuMode = state.config.cpuSaverMode ?? 'balanced';
    if (this.metricsGlobalCpuSelect.value !== globalCpuMode) {
      this.metricsGlobalCpuSelect.value = globalCpuMode;
    }
    this.metricsSortGroupEl.querySelectorAll<HTMLButtonElement>('[data-metrics-sort]').forEach((btn) => {
      const active = btn.dataset.metricsSort === this.metricsSortBy;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    interface TabRowItem {
      id: string;
      name: string;
      color: string;
      isCurrent: boolean;
      isGame: boolean;
      isExternal: boolean;
      cpuMode: CpuSaverMode | null;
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
      isGame: false,
      isExternal: false,
      cpuMode: null,
      ramBytes: metrics.lives.ramBytes,
      cpuPercent: metrics.lives.cpuPercent,
      processCount: metrics.lives.processCount,
      statusTag:
        state.lives.openChannelIds.length === 0 ? tr.metricsModalUnloaded : null,
      children: liveChildren,
    });

    // Game tabs rows
    let loadedInactiveGames = 0;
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
      const isCurrent = state.activeSection === 'games' && state.activeGameId === game.id;
      const hasProc = Boolean(gm && (gm.processCount > 0 || gm.ramBytes > 0));
      if (!isCurrent && !isExternal && hasProc) loadedInactiveGames += 1;
      rows.push({
        id: game.id,
        name: game.name,
        color: game.accentColor ?? 'var(--accent)',
        isCurrent,
        isGame: true,
        isExternal,
        cpuMode: isExternal ? null : effectiveCpuMode(game.cpuSaverMode, state.config.cpuSaverMode),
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
    this.btnMetricsModalUnloadInactive.disabled = loadedInactiveGames === 0;

    rows.sort((a, b) => {
      if (this.metricsSortBy === 'cpu') {
        if (b.cpuPercent !== a.cpuPercent) return b.cpuPercent - a.cpuPercent;
        if (b.ramBytes !== a.ramBytes) return b.ramBytes - a.ramBytes;
      } else {
        if (b.ramBytes !== a.ramBytes) return b.ramBytes - a.ramBytes;
        if (b.cpuPercent !== a.cpuPercent) return b.cpuPercent - a.cpuPercent;
      }
      return a.name.localeCompare(b.name);
    });

    const maxRam = Math.max(
      1,
      metrics.appRamBytes,
      ...rows.map((r) => r.ramBytes),
    );
    const maxCpu = Math.max(
      1,
      metrics.appCpuPercent,
      ...rows.map((r) => r.cpuPercent),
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

      const rightWrap = document.createElement('div');
      rightWrap.className = 'metrics-tab-row-right';

      if (row.isGame && !row.isExternal) {
        const rowActions = document.createElement('div');
        rowActions.className = 'metrics-row-actions';

        if (row.cpuMode) {
          const cpuBtn = document.createElement('button');
          cpuBtn.type = 'button';
          cpuBtn.className = 'metrics-inline-btn';
          if (row.cpuMode === 'eco') cpuBtn.classList.add('metrics-inline-btn--eco');
          if (row.cpuMode === 'ultra') cpuBtn.classList.add('metrics-inline-btn--ultra');
          cpuBtn.textContent = cpuModeCompactLabel(row.cpuMode);
          cpuBtn.title = L`Modo de CPU de ${row.name} — clique para alternar`;
          const gameId = row.id;
          const gameName = row.name;
          const currentMode = row.cpuMode;
          cpuBtn.addEventListener('click', () => {
            const next = nextCpuMode(currentMode);
            this.runAction(
              this.api.setGameCpuSaverMode(gameId, next).then((nextState) => {
                this.render(nextState);
                const desc = cpuModeDesc(next);
                this.showToast(L`CPU de ${gameName}: ${desc}`, 'info');
              }),
            );
          });
          rowActions.appendChild(cpuBtn);
        }

        if (!row.isCurrent && (row.processCount > 0 || row.ramBytes > 0)) {
          const unloadBtn = document.createElement('button');
          unloadBtn.type = 'button';
          unloadBtn.className = 'metrics-inline-btn';
          unloadBtn.textContent = L`💤 Descarregar`;
          unloadBtn.title = L`Descarregar ${row.name} (0% CPU e 0 MB RAM, mantém logins)`;
          const gameId = row.id;
          const gameName = row.name;
          unloadBtn.addEventListener('click', () => {
            this.runAction(
              this.api.unloadGamePanels(gameId).then(async (count) => {
                const fresh = await this.api.getMetrics(false);
                this.renderMetrics(fresh);
                if (count > 0) {
                  this.showToast(
                    L`${gameName} descarregado (${count} painel(is) liberado(s), logins mantidos).`,
                    'info',
                  );
                }
              }),
            );
          });
          rowActions.appendChild(unloadBtn);
        }

        if (rowActions.childElementCount > 0) {
          rightWrap.appendChild(rowActions);
        }
      }

      const statsEl = document.createElement('div');
      statsEl.className = 'metrics-tab-row-stats';
      if (row.cpuPercent >= 25) statsEl.classList.add('is-cpu-high');
      else if (row.cpuPercent >= 12) statsEl.classList.add('is-cpu-warn');
      statsEl.textContent =
        row.ramBytes > 0 || row.processCount > 0
          ? `${formatBytesCompact(row.ramBytes)} · CPU ${formatCpuCompact(row.cpuPercent)}`
          : '0 MB · 0%';

      rightWrap.appendChild(statsEl);
      top.append(left, rightWrap);
      item.appendChild(top);

      if (row.ramBytes > 0 || row.cpuPercent > 0) {
        const barWrap = document.createElement('div');
        barWrap.className = 'metrics-tab-bar-track';
        const barFill = document.createElement('div');
        barFill.className = 'metrics-tab-bar-fill';
        const ratio =
          this.metricsSortBy === 'cpu'
            ? row.cpuPercent / maxCpu
            : row.ramBytes / maxRam;
        const pct = Math.min(100, Math.max(2, Math.round(ratio * 100)));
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

  private runAction(promise: Promise<unknown>, fallbackMessage = L`Erro ao executar ação.`): void {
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
    this.toastEl.title = L`${message} (clique para dispensar)`;
    this.toastEl.classList.remove('hidden');

    this.toastTimer = window.setTimeout(() => {
      this.hideToast();
    }, durationMs);
  }

  private setTabVisible(tab: OptionalTab, visible: boolean): void {
    const name = tab === 'lives' ? L`Lives` : L`Catálogo`;
    this.runAction(
      this.api.setTabHidden(tab, !visible).then((next) => {
        this.render(next);
        this.showToast(
          visible
            ? L`Aba ${name} de volta no topo.`
            : L`Aba ${name} escondida. Para trazer de volta: Configurar → Perfis.`,
          'info',
        );
      }),
    );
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

    this.btnGameCpuMode.addEventListener('click', () => {
      if (!this.state) return;
      const activeGame = findActiveGame(this.state);
      if (!activeGame || activeGame.launchMode === 'external') return;
      const current = effectiveCpuMode(activeGame.cpuSaverMode, this.state.config.cpuSaverMode);
      const next = nextCpuMode(current);
      const gameName = activeGame.name;
      this.runAction(
        this.api.setGameCpuSaverMode(activeGame.id, next).then((nextState) => {
          this.render(nextState);
          const desc = cpuModeDesc(next);
          this.showToast(L`CPU de ${gameName}: ${desc}`, 'info');
        }),
      );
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
    this.btnMetricsModalUnloadInactive.addEventListener('click', () => {
      this.runAction(
        this.api.unloadInactiveGames().then(async (count) => {
          const metrics = await this.api.getMetrics(false);
          this.renderMetrics(metrics);
          this.showToast(
            count > 0
              ? L`${count} painel(is) de jogos inativos descarregado(s) (0% CPU e 0 MB RAM).`
              : L`Nenhuma aba de jogo inativa carregada para descarregar.`,
            'info',
          );
        }),
      );
    });
    this.metricsGlobalCpuSelect.addEventListener('change', () => {
      const value = this.metricsGlobalCpuSelect.value as CpuSaverMode;
      if (!CPU_MODE_CYCLE.includes(value)) return;
      this.runAction(
        this.api.setGlobalCpuSaverMode(value).then((nextState) => {
          this.render(nextState);
          const desc = cpuModeDesc(value);
          this.showToast(L`CPU padrão do hub alterada: ${desc}`, 'info');
        }),
      );
    });
    this.metricsSortGroupEl.addEventListener('click', (event) => {
      const btn = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-metrics-sort]');
      const sort = btn?.dataset.metricsSort;
      if (sort !== 'ram' && sort !== 'cpu') return;
      this.metricsSortBy = sort;
      if (this.lastMetrics) this.renderMetricsModal(this.lastMetrics);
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
        this.showToast(L`Informe o nome e os minutos do lembrete.`, 'error');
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
            this.showToast(L`Lembrete "${label}" criado (${mins} min).`, 'info');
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

    this.btnGameSummary.addEventListener('click', () => {
      const state = this.state;
      if (!state) return;
      this.runAction(this.api.setGameSummary(state.activeGameId, !state.summaryActive));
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
              this.showToast(L`Mensagem de teste enviada pro Discord!`, 'info');
            } else {
              this.haFormErrorEl.textContent = res.error ?? L`Falha ao testar Webhook.`;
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
        this.haFormErrorEl.textContent = L`Cole a URL do Webhook do Discord antes de ativar.`;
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
            this.showToast(L`Alertas do Huntera salvos.`, 'info');
          })
          .catch((err) => {
            this.haFormErrorEl.textContent =
              err instanceof Error ? err.message : L`Erro ao salvar alertas.`;
            this.haFormErrorEl.classList.remove('hidden');
          }),
      );
    });

    this.btnHideTray.addEventListener('click', () => {
      this.runAction(this.api.hideToTray(), L`Erro ao minimizar para a bandeja.`);
    });

    this.toggleMinimizeTray.addEventListener('change', () => {
      this.runAction(
        this.api.setMinimizeToTray(this.toggleMinimizeTray.checked).then(() => {
          this.showToast(
            this.toggleMinimizeTray.checked
              ? L`Fechar janela (X) agora minimiza para a bandeja.`
              : L`Fechar janela (X) agora encerra o aplicativo.`,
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
              ? L`Hub configurado para iniciar com o sistema (minimizado na bandeja).`
              : L`Inicialização automática com o sistema desativada.`,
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
              ? L`Auto-recuperação de abas crashadas ativada.`
              : L`Auto-recuperação de abas crashadas desativada.`,
            'info',
          );
        }),
      );
    });

    this.btnExtInstallArchive.addEventListener('click', () => {
      this.runAction(
        this.api.installExtensionArchive().then((installed) => {
          if (installed) {
            this.showToast(L`Extensão "${installed.name}" instalada nos perfis!`, 'info');
          }
        }),
        L`Erro ao instalar extensão (.crx / .zip).`,
      );
    });

    this.btnExtInstallFolder.addEventListener('click', () => {
      this.runAction(
        this.api.installExtensionFolder().then((installed) => {
          if (installed) {
            this.showToast(L`Extensão "${installed.name}" instalada nos perfis!`, 'info');
          }
        }),
        L`Erro ao instalar pasta de extensão.`,
      );
    });

    this.btnTopUpdate.addEventListener('click', () => {
      this.runAction(this.openChangelogModal(false));
    });

    this.btnUpdateApp.addEventListener('click', () => {
      this.runAction(this.openChangelogModal(false));
    });

    this.modalAppVersionEl.addEventListener('click', () => {
      this.runAction(this.openChangelogModal(false));
    });

    this.btnChangelogClose.addEventListener('click', () => {
      this.runAction(this.closeChangelogModal());
    });
    this.btnChangelogDone.addEventListener('click', () => {
      this.runAction(this.closeChangelogModal());
    });
    this.changelogModalBackdropEl.addEventListener('click', () => {
      this.runAction(this.closeChangelogModal());
    });
    this.btnChangelogGithub.addEventListener('click', () => {
      this.runAction(this.api.openUpdateReleasePage(), L`Erro ao abrir no navegador.`);
    });
    this.btnChangelogCheckUpdates.addEventListener('click', () => {
      this.runAction(
        this.api.checkForUpdates(true).then((info) => {
          if (info.status === 'available' && info.latestVersion) {
            this.showToast(
              L`Nova versão v${info.latestVersion} disponível! Clique novamente para baixar e atualizar.`,
              'info',
            );
          } else if (info.status === 'up-to-date') {
            this.showToast(L`Você já está na última versão (v${info.currentVersion}).`, 'info');
          } else if (info.status === 'error' && info.error) {
            this.showToast(info.error, 'error');
          }
        }),
        L`Erro ao verificar atualizações.`,
      );
    });

    this.btnCheckUpdates.addEventListener('click', () => {
      if (this.state?.update.status === 'available' || this.state?.update.status === 'ready') {
        this.runAction(this.api.installUpdate(), L`Erro ao iniciar atualização.`);
        return;
      }
      this.runAction(
        this.api.checkForUpdates(true).then((info) => {
          if (info.status === 'available' && info.latestVersion) {
            this.showToast(
              L`Nova versão v${info.latestVersion} disponível! Clique em ⬇ Atualizar na barra inferior.`,
              'info',
            );
          } else if (info.status === 'up-to-date') {
            this.showToast(L`Você já está na última versão (v${info.currentVersion}).`, 'info');
          } else if (info.status === 'error' && info.error) {
            this.showToast(info.error, 'error');
          }
        }),
        L`Erro ao verificar atualizações.`,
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

    for (const tab of [this.btnLivesTab, this.btnCatalogTab]) {
      tab.addEventListener('keydown', (event) => {
        if (event.target !== tab || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        tab.click();
      });
    }
    this.btnHideCatalog.addEventListener('click', (event) => {
      event.stopPropagation();
      this.setTabVisible('catalog', false);
    });
    this.btnHideLives.addEventListener('click', (event) => {
      event.stopPropagation();
      const openCount = this.state?.lives.openChannelIds.length ?? 0;
      if (openCount > 0 && Date.now() > this.confirmHideLivesUntil) {
        this.confirmHideLivesUntil = Date.now() + 6_000;
        this.showToast(
          L`Você tem ${openCount} live(s) aberta(s). Clique no × de novo para fechar e esconder a aba.`,
          'error',
          6_000,
        );
        return;
      }
      this.confirmHideLivesUntil = 0;
      this.setTabVisible('lives', false);
    });
    this.toggleShowCatalog.addEventListener('change', () => {
      this.setTabVisible('catalog', this.toggleShowCatalog.checked);
    });
    this.toggleShowLives.addEventListener('change', () => {
      this.setTabVisible('lives', this.toggleShowLives.checked);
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
    this.gameCpuModeSelect.addEventListener('change', () => {
      if (!this.gameDraft) return;
      const val = this.gameCpuModeSelect.value;
      this.gameDraft.cpuSaverMode =
        val === 'balanced' || val === 'eco' || val === 'ultra' || val === 'off' ? val : '';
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
        L`Erro ao carregar lives online.`,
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
        L`Erro ao buscar lives online deste jogo.`,
      );
    });
    this.btnLivesHeroRefresh.addEventListener('click', () => {
      this.runAction(this.api.livesDiscover(true), L`Erro ao atualizar lista de lives.`);
    });

    this.livesChannelsSearchEl.addEventListener('input', () => {
      this.livesCatalogQuery = this.livesChannelsSearchEl.value.trim().toLowerCase();
      if (this.state) this.renderLivesDiscoveryPanel(this.state.lives);
    });

    this.livesChannelsPlatformFilterEl.addEventListener('click', (event) => {
      const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-platform-filter]');
      if (!btn) return;
      const next = btn.dataset.platformFilter;
      if (next !== 'all' && next !== 'twitch' && next !== 'kick') return;
      this.livesCatalogPlatform = next;
      if (this.state) this.renderLivesDiscoveryPanel(this.state.lives);
    });

    this.livesChannelsSortEl.addEventListener('click', (event) => {
      const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-sort]');
      if (!btn) return;
      const next = btn.dataset.sort;
      if (next !== 'default' && next !== 'points') return;
      this.livesCatalogSort = next;
      if (this.state) this.renderLivesDiscoveryPanel(this.state.lives);
    });

    this.btnLivesAuthTwitch.addEventListener('click', () => {
      this.runAction(this.api.livesOpenLogin('twitch'), L`Erro ao abrir login da Twitch.`);
    });

    this.btnLivesAuthKick.addEventListener('click', () => {
      this.runAction(this.api.livesOpenLogin('kick'), L`Erro ao abrir login da Kick.`);
    });

    this.btnLivesCardAuthTwitch.addEventListener('click', () => {
      this.runAction(this.api.livesOpenLogin('twitch'), L`Erro ao abrir login da Twitch.`);
    });

    this.btnLivesCardAuthKick.addEventListener('click', () => {
      this.runAction(this.api.livesOpenLogin('kick'), L`Erro ao abrir login da Kick.`);
    });

    this.livesSessionSelect.addEventListener('change', () => {
      const value = this.livesSessionSelect.value;
      const nextProfileId = value === '__isolated__' ? null : value;
      this.runAction(
        this.api.livesSetSessionProfile(nextProfileId),
        L`Erro ao trocar a sessão das lives.`,
      );
    });

    this.livesMaxSelect.addEventListener('change', () => {
      const parsed = Number(this.livesMaxSelect.value);
      if (!Number.isInteger(parsed) || parsed < 1) return;
      this.runAction(
        this.api.livesSetMaxOpenStreams(parsed).then(() => {
          this.showToast(L`Limite de lives ajustado para até ${parsed} simultâneas.`, 'info');
        }),
        L`Erro ao alterar limite de lives.`,
      );
    });

    this.livesStrategySelect.addEventListener('change', () => {
      const strategy = this.livesStrategySelect.value as LiveSelectionStrategy;
      this.runAction(
        this.api.livesSetSelectionStrategy(strategy),
        L`Erro ao alterar o modo de escolha das lives.`,
      );
    });

    this.livesPlatformSelect.addEventListener('change', () => {
      const filter = this.livesPlatformSelect.value as LivePlatformFilter;
      this.runAction(
        this.api.livesSetPlatformFilter(filter),
        L`Erro ao alterar a plataforma das lives.`,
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
        L`Canal inválido. Informe o nome ou link da Twitch/Kick.`,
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
              ? L`Qualidade econômica 160p ativada para Twitch.`
              : L`Qualidade automática da Twitch restaurada.`,
            'info',
          );
        }),
      );
    });

    this.btnLivesMuteAll.addEventListener('click', () => {
      this.runAction(
        this.api.livesMuteAll().then(() => {
          this.showToast(L`Todas as lives silenciadas no navegador (players ativos).`, 'info');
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
    this.modalTabProfiles.addEventListener('click', () => {
      this.switchModalTab('profiles');
    });

    this.modalTabExtensions.addEventListener('click', () => {
      this.switchModalTab('extensions');
    });
    this.modalTabShortcuts.addEventListener('click', () => {
      this.switchModalTab('shortcuts');
    });
    // Capture phase, so a key being recorded never also closes the modal or opens a tab.
    window.addEventListener('keydown', (event) => this.recordShortcut(event), { capture: true });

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
        this.showToast(L`Limite máximo de 8 perfis atingido.`, 'info');
        return;
      }
      let nextNum = this.profileDrafts.length + 1;
      const usedIds = new Set(this.profileDrafts.map((p) => p.id));
      while (usedIds.has(`profile-${nextNum}`)) nextNum += 1;
      this.profileDrafts.push({
        id: `profile-${nextNum}`,
        label: L`Perfil ${nextNum}`,
        partition: `persist:profile-${nextNum}`,
      });
      this.renderProfilesEditor();
    });

    this.btnDetectAccounts.addEventListener('click', () => {
      this.runAction(this.handleDetectProfileAccounts());
    });

    this.btnExportConfig.addEventListener('click', () => {
      this.runAction(
        this.api.exportConfig().then((res) => {
          if (res.canceled) return;
          if (res.ok) {
            this.showToast(L`Configuração exportada com sucesso (sem cookies/webhook).`, 'info');
          } else {
            this.showToast(res.error ?? L`Erro ao exportar configuração.`, 'error');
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
            this.showToast(L`Configuração importada e aplicada!`, 'info');
          } else {
            this.showToast(res.error ?? L`Arquivo de configuração inválido.`, 'error');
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
      } else if (this.changelogModalOpen) {
        event.preventDefault();
        this.runAction(this.closeChangelogModal());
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

    const shortcut = shortcutFromKeyEvent(event);
    const shortcuts = this.state.tabShortcuts;
    const tab = shortcut ? Object.keys(shortcuts).find((t) => shortcuts[t] === shortcut) : undefined;
    if (!tab) return;
    event.preventDefault();
    if (tab === 'lives' || tab === 'catalog') {
      this.runAction(this.api.setActiveSection(tab));
    } else {
      this.runAction(this.api.switchGame(tab));
    }
  }

  /** Records the keys for the tab picked in the Atalhos settings. */
  private recordShortcut(event: KeyboardEvent): void {
    const tab = this.capturingShortcutTab;
    if (!tab || event.type !== 'keydown') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (isModifierOnly(event)) return;
    if (event.key === 'Escape') {
      this.capturingShortcutTab = null;
      this.renderShortcutsEditor();
      return;
    }
    if (event.key === 'Backspace' || event.key === 'Delete') {
      this.saveTabShortcut(tab, null);
      return;
    }
    const shortcut = shortcutFromKeyEvent(event);
    if (!shortcut) {
      this.showToast(L`Use Ctrl ou Alt com uma letra ou número, ou uma tecla de F1 a F10`, 'error');
      return;
    }
    this.saveTabShortcut(tab, shortcut);
  }

  private saveTabShortcut(tab: string, shortcut: string | null | 'default'): void {
    this.capturingShortcutTab = null;
    this.runAction(
      this.api.setTabShortcut(tab, shortcut).then((next) => {
        this.render(next);
        this.renderShortcutsEditor();
      }),
    );
  }

  private renderShortcutsEditor(): void {
    const state = this.state;
    if (!state) return;
    const custom = state.config.tabShortcuts ?? {};
    const rows: Array<{ id: string; name: string; color?: string }> = [
      { id: 'lives', name: this.tr().livesTabName },
      { id: 'catalog', name: L`Catálogo` },
      ...state.config.games.map((g) => ({ id: g.id, name: g.name, color: g.accentColor })),
    ];
    this.shortcutsListEl.textContent = '';
    for (const row of rows) {
      const current = state.tabShortcuts[row.id];
      const item = document.createElement('div');
      item.className = 'shortcut-row';
      if (row.color) item.style.setProperty('--tab-accent', row.color);

      const name = document.createElement('span');
      name.className = 'shortcut-row-name';
      name.textContent = row.name;

      const key = document.createElement('button');
      key.type = 'button';
      key.className = 'shortcut-key';
      key.dataset.shortcutTab = row.id;
      const recording = this.capturingShortcutTab === row.id;
      key.classList.toggle('is-recording', recording);
      key.classList.toggle('is-empty', !current && !recording);
      key.textContent = recording ? L`Aperte as teclas…` : (current ?? L`Sem atalho`);
      key.addEventListener('click', () => {
        this.capturingShortcutTab = recording ? null : row.id;
        this.renderShortcutsEditor();
      });

      const clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'btn btn-ghost btn-sm';
      clear.textContent = L`Tirar`;
      clear.disabled = !current;
      clear.addEventListener('click', () => this.saveTabShortcut(row.id, null));

      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'btn btn-ghost btn-sm';
      reset.textContent = L`Padrão`;
      reset.disabled = !Object.hasOwn(custom, row.id);
      reset.addEventListener('click', () => this.saveTabShortcut(row.id, 'default'));

      item.append(name, key, clear, reset);
      this.shortcutsListEl.append(item);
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

  private async openModal(initialTab: ModalTab = 'games'): Promise<void> {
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
      cpuSaverMode: game.cpuSaverMode ?? '',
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
      cpuSaverMode: '',
    };
    this.hideError(this.gameFormErrorEl);
    this.renderGamesEditor();
    this.gameNameInput.focus();
  }

  private switchModalTab(tab: ModalTab): void {
    this.activeModalTab = tab;
    this.capturingShortcutTab = null;
    const isGames = tab === 'games';
    const isProfiles = tab === 'profiles';
    const isExtensions = tab === 'extensions';
    const isShortcuts = tab === 'shortcuts';
    this.modalTabShortcuts.classList.toggle('active', isShortcuts);
    this.modalTabShortcuts.setAttribute('aria-selected', String(isShortcuts));
    this.tabShortcutsEl.classList.toggle('hidden', !isShortcuts);
    if (isShortcuts) this.renderShortcutsEditor();
    this.modalTabGames.classList.toggle('active', isGames);
    this.modalTabGames.setAttribute('aria-selected', String(isGames));
    this.modalTabProfiles.classList.toggle('active', isProfiles);
    this.modalTabProfiles.setAttribute('aria-selected', String(isProfiles));
    this.modalTabExtensions.classList.toggle('active', isExtensions);
    this.modalTabExtensions.setAttribute('aria-selected', String(isExtensions));
    this.tabGamesEl.classList.toggle('hidden', !isGames);
    this.tabProfilesEl.classList.toggle('hidden', !isProfiles);
    this.tabExtensionsEl.classList.toggle('hidden', !isExtensions);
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
    const isGamesSection = nextState.activeSection === 'games';
    const activeGame = findActiveGame(nextState);
    const activeTheme = nextState.config.theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = activeTheme;

    const activeLang = this.currentLanguage;
    setMessageLanguage(activeLang);
    if (this.lastAppliedLang !== activeLang) {
      this.lastAppliedLang = activeLang;
      this.staticTexts.apply();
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
    this.catalogView.render(nextState);

    if (isLivesSection) {
      this.externalGamePanelEl.classList.add('hidden');
      this.renderLivesWorkspace(nextState);
    } else {
      this.livesEmptyPanelEl.classList.add('hidden');
      this.livesRunningPanelEl.classList.add('hidden');
      const isExternalGame =
        isGamesSection && activeGame?.launchMode === 'external' && !nextState.modalOpen;
      this.externalGamePanelEl.classList.toggle('hidden', !isExternalGame);
      if (isExternalGame && activeGame) {
        this.renderExternalGameCard(nextState, activeGame);
      }
      this.renderPanelHeaders(nextState, isGamesSection ? activeGame : undefined);
    }

    this.toggleMinimizeTray.checked = nextState.config.minimizeToTray !== false;
    this.toggleLaunchLogin.checked = nextState.config.launchAtLogin === true;
    this.toggleAutoRecover.checked = nextState.config.autoRecoverCrashedTabs !== false;
    const showSettingsModal =
      nextState.modalOpen &&
      !this.pendingDeleteGame &&
      !this.metricsModalOpen &&
      !this.hunteraAlertsModalOpen &&
      !this.timersModalOpen &&
      !this.livesGamesModalOpen &&
      !this.changelogModalOpen;
    this.renderTimersButton(nextState);
    if (this.timersModalOpen) {
      this.renderTimersList(nextState);
    }
    if (this.livesGamesModalOpen || nextState.activeSection === 'lives') {
      this.renderLivesGamesFilter(nextState);
    }
    if (this.changelogModalOpen) {
      this.renderChangelogModal(nextState);
    }
    if (!this.changelogAutoChecked && !nextState.modalOpen) {
      this.changelogAutoChecked = true;
      const cur = nextState.update.currentVersion;
      const seen = nextState.config.lastSeenChangelogVersion;
      if (!seen) {
        // Existing installs upgrading from <= 1.4.13 have games configured but no
        // lastSeenChangelogVersion yet — show What's New so they see the upgrade notes.
        if (nextState.config.games.length > 0) {
          void this.openChangelogModal(true);
        } else {
          void this.api.markChangelogSeen(cur).catch(() => {});
        }
      } else if (seen !== cur) {
        void this.openChangelogModal(true);
      }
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
      if (this.activeModalTab === 'shortcuts') this.renderShortcutsEditor();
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
    const hiddenTabs = state.config.hiddenTabs ?? [];
    const livesHidden = hiddenTabs.includes('lives');
    const catalogHidden = hiddenTabs.includes('catalog');
    this.btnLivesTab.classList.toggle('hidden', livesHidden);
    this.btnCatalogTab.classList.toggle('hidden', catalogHidden);
    this.dividerOptionalTabsEl.classList.toggle('hidden', livesHidden && catalogHidden);
    this.toggleShowLives.checked = !livesHidden;
    this.toggleShowCatalog.checked = !catalogHidden;
    this.btnLivesTab.classList.toggle('active', state.activeSection === 'lives');
    this.btnLivesTab.classList.toggle('has-open-lives', openLivesCount > 0);
    this.btnLivesTab.title =
      (openLivesCount > 0 ? tr.livesTabTooltipOpen(openLivesCount) : tr.livesTabTooltipIdle) +
      shortcutHint(state.tabShortcuts.lives);
    setShortcutLabel(this.livesTabKeyEl, state.tabShortcuts.lives);
    setShortcutLabel(this.catalogTabKeyEl, state.tabShortcuts.catalog);
    this.livesTabBadgeEl.textContent = String(openLivesCount);
    this.livesTabBadgeEl.classList.toggle('hidden', openLivesCount === 0);

    const prevScrollLeft = this.gameTabsEl.scrollLeft;
    this.gameTabsEl.textContent = '';

    let activeTabEl: HTMLElement | null = null;
    state.config.games.forEach((game, index) => {
      // A game taken off the bar only shows while it is the one open.
      const offBar = game.pinned === false;
      if (offBar && game.id !== activeGame?.id) return;
      const tab = document.createElement('div');
      tab.className = 'game-tab';
      tab.classList.toggle('is-off-bar', offBar);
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
      const tabShortcut = state.tabShortcuts[game.id];
      const baseTitle = tr.gameTabTitle(game.name, game.profileIds.length, shortcutHint(tabShortcut));
      tab.dataset.baseTitle = baseTitle;
      tab.title = baseTitle;

      const dot = document.createElement('span');
      dot.className = 'game-tab-dot';

      const name = document.createElement('span');
      name.className = 'game-tab-name';
      name.textContent = game.name;

      const key = document.createElement('span');
      key.className = 'game-tab-key';
      setShortcutLabel(key, tabShortcut);

      const endSlot = document.createElement('span');
      endSlot.className = 'game-tab-end';

      const badge = document.createElement('span');
      badge.className = 'game-tab-badge';
      badge.textContent = String(game.profileIds.length);
      endSlot.appendChild(badge);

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

      tab.append(dot, name, key, endSlot);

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
    const isGames = state.activeSection === 'games';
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
    this.modalAppVersionEl.title = L`Ver histórico completo`;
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
      isGames &&
      !state.config.hiddenTabs?.includes('lives') &&
      activeGame !== undefined &&
      (activeGame.id === 'pokeidle' ||
        activeGame.id === 'farmricochet' ||
        activeGame.id === 'uoidle' ||
        activeGame.id === 'pokeaway' ||
        activeGame.id === 'pokeafk' ||
        activeGame.id === 'misterfc' ||
        activeGame.id === 'mineidle');
    const isHunteraActive = isGames && isHunteraGame(activeGame);
    const isMisterFcActive = isGames && isMisterFcGame(activeGame);
    const supportsNativeEco = isHunteraActive || isMisterFcActive;
    const ecoTr = getEcoTranslations(this.currentLanguage);
    this.btnGameSummary.classList.toggle('hidden', !isGames || !state.summaryAvailable);
    this.btnGameSummary.classList.toggle('ctrl-btn--eco-active', state.summaryActive);
    this.btnGameSummary.textContent = state.summaryActive
      ? ecoTr.summaryExitBtn
      : ecoTr.summaryBtn;
    this.btnGameSummary.title = ecoTr.summaryBtnTitle;
    this.profileTogglesEl.classList.toggle('hidden', !isGames);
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
        const totals = hunteraLiveTotals(ecoConnected);
        const sign = totals.profitPerHour >= 0 ? '+' : '';
        this.hunteraMultiSummaryEl.textContent = `🎯 ${totals.hunting}/${ecoConnected.length} · ${formatCompactNumber(totals.xpPerHour)} XP/h · ${sign}${formatCompactNumber(totals.profitPerHour)} gp/h`;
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
        this.hunteraMultiSummaryEl.textContent = `⚡ ${mfcConnected.length}× Eco · ${formatCompactNumber(totalCoins)} Coins · ${L`${totalTrain} em treino`}`;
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
    this.dividerGamesActionsEl.classList.toggle('hidden', !isGames);
    this.btnLayout.classList.toggle('hidden', !isGames || hasFocus);
    const isExternalGame = isGames && activeGame?.launchMode === 'external';
    this.btnReloadAll.classList.toggle('hidden', !isGames || isExternalGame);
    this.zoomGroupEl.classList.toggle('hidden', !isGames || isExternalGame);
    this.btnGlobalMute.classList.toggle('hidden', !isGames);
    this.btnGameCpuMode.classList.toggle('hidden', !isGames || isExternalGame || !activeGame);
    this.livesTopControlsEl.classList.toggle('hidden', !isLives);

    if (!isGames) return;

    this.renderProfileToggles(state, activeGame);

    if (activeGame) {
      const cpuMode = effectiveCpuMode(activeGame.cpuSaverMode, state.config.cpuSaverMode);
      this.gameCpuModeLabelEl.textContent = cpuModePillLabel(cpuMode);
      this.btnGameCpuMode.classList.toggle('ctrl-btn--cpu-eco', cpuMode === 'eco');
      this.btnGameCpuMode.classList.toggle('ctrl-btn--cpu-ultra', cpuMode === 'ultra');
      this.btnGameCpuMode.classList.toggle('ctrl-btn--cpu-off', cpuMode === 'off');
      const desc = cpuModeDesc(cpuMode);
      this.btnGameCpuMode.title = L`CPU de ${activeGame.name}: ${desc}`;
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

    const used = activeGame.profileIds.length;
    if (activeGame.maxProfiles !== undefined && used > activeGame.maxProfiles) {
      const warning = document.createElement('span');
      warning.className = 'profile-limit-warning';
      warning.textContent = L`⚠ ${used} de ${activeGame.maxProfiles}`;
      warning.title = L`As regras de ${activeGame.name} permitem no máximo ${activeGame.maxProfiles} conta(s) por pessoa, e você usa ${used} perfis. Desligue os extras para não arriscar suas contas.`;
      this.profileTogglesEl.appendChild(warning);
    }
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
    const probe = this.state?.lives.pointsProbe;
    this.livesLoadLabelEl.textContent = busy
      ? tr.livesLoadOnlineSearching
      : probe
        ? `${tr.livesPointsProbing} ${probe.done}/${probe.total}`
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
    const openCounts = lives.openCountByProfile ?? {};
    const desiredOptions: Array<{ value: string; label: string }> = [
      ...state.config.profiles.map((profile, idx) => {
        const openCount = openCounts[profile.id] ?? 0;
        const base = tr.livesSessionProfile(idx + 1);
        return {
          value: profile.id,
          label: openCount > 0 ? `${base} (${openCount})` : base,
        };
      }),
      {
        value: '__isolated__',
        label:
          (openCounts.__isolated__ ?? 0) > 0
            ? `${tr.livesSessionIsolated} (${openCounts.__isolated__})`
            : tr.livesSessionIsolated,
      },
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

    const strategyLabels: Record<string, string> = {
      fair: L`Pontos: equilibrar`,
      'most-points': L`Pontos: mais pontos`,
      'nearest-redeem': L`Pontos: perto do resgate`,
    };
    for (const opt of [...this.livesStrategySelect.options]) {
      opt.textContent = strategyLabels[opt.value] ?? opt.value;
    }
    this.livesStrategySelect.title = L`Como escolher quais lives abrir ao carregar online`;
    const strategy = lives.selectionStrategy ?? 'fair';
    if (this.livesStrategySelect.value !== strategy) {
      this.livesStrategySelect.value = strategy;
    }

    const platformLabels: Record<string, string> = {
      both: L`Twitch + Kick`,
      twitch: L`Só Twitch`,
      kick: L`Só Kick`,
    };
    for (const opt of [...this.livesPlatformSelect.options]) {
      opt.textContent = platformLabels[opt.value] ?? opt.value;
    }
    this.livesPlatformSelect.title = L`Plataformas das lives ao carregar online`;
    const platformFilter = lives.platformFilter ?? 'both';
    if (this.livesPlatformSelect.value !== platformFilter) {
      this.livesPlatformSelect.value = platformFilter;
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
      ? L`▶ Restaurar (${hibernatedCount})`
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

  private getLiveProfileShortTag(profileId: string | null | undefined): string {
    if (!profileId) return L`Isolada`;
    const profiles = this.state?.config.profiles ?? [];
    const idx = profiles.findIndex((p) => p.id === profileId);
    return idx >= 0 ? `P${idx + 1}` : profileId;
  }

  private getLivePanelKey(channelId: string, profileId: string | null | undefined): string {
    return `${profileId ?? '__isolated__'}::${channelId}`;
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
      card.className = `live-running-card live-running-card--${panel.platform}`;

      const top = document.createElement('div');
      top.className = 'live-running-card-top';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'live-running-card-title';

      const profPill = document.createElement('span');
      profPill.className = 'live-profile-pill';
      profPill.textContent = this.getLiveProfileShortTag(panel.profileId);

      const plat = document.createElement('span');
      plat.className = `live-platform-pill live-platform-pill--${panel.platform}`;
      plat.textContent = panel.platform === 'twitch' ? 'Twitch' : 'Kick';

      const name = document.createElement('span');
      name.className = 'live-channel-name';
      name.textContent = panel.name;

      titleWrap.append(profPill, plat, name);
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
        panel.isMuted ? L`Ativar áudio no app` : L`Silenciar no navegador`,
        panel.isMuted ? 'panel-btn--muted' : null,
        () => this.runAction(this.api.livesToggleMute(channelId)),
      );

      const pinBtn = createPanelButton(
        '📌',
        panel.pinned ? L`Desafixar` : L`Fixar favorito`,
        panel.pinned ? 'panel-btn--pin is-pinned' : 'panel-btn--pin',
        () => this.runAction(this.api.livesTogglePin(channelId)),
      );

      const reloadBtn = createPanelButton('↻', L`Recarregar`, null, () =>
        this.runAction(this.api.livesReloadChannel(channelId)),
      );

      const externalBtn = createPanelButton('↗', L`Abrir no navegador padrão (Chrome/Edge)`, null, () =>
        this.runAction(this.api.livesOpenExternal(channelId), L`Erro ao abrir no navegador.`),
      );

      const closeBtn = createPanelButton('✕', L`Fechar live`, 'panel-btn--close', () =>
        this.runAction(this.api.livesCloseChannel(channelId)),
      );

      actions.append(focusBtn, muteBtn, pinBtn, reloadBtn, externalBtn, closeBtn);
      card.append(top, statusRow, actions);
      this.livesRunningCardsEl.appendChild(card);
    }
  }

  private renderLivesAccountsBar(lives: LivesSnapshot): void {
    const profiles = this.state?.config.profiles ?? [];
    const authByProfile = lives.authByProfile ?? {};
    const openCounts = lives.openCountByProfile ?? {};

    this.livesAccountsHeadingEl.textContent = L`Contas das lives (Twitch/Kick por perfil)`;
    this.livesAccountsHintEl.textContent = L`Troque de perfil para logar outra conta — as lives dos outros perfis continuam farmando.`;

    const twitchAuthed = lives.auth.twitch === 'authenticated';
    this.btnLivesCardAuthTwitch.classList.toggle('is-auth', twitchAuthed);
    this.livesCardAuthTwitchLabelEl.textContent = twitchAuthed ? 'Twitch ✓' : L`Entrar Twitch`;

    const kickAuthed = lives.auth.kick === 'authenticated';
    this.btnLivesCardAuthKick.classList.toggle('is-auth', kickAuthed);
    this.livesCardAuthKickLabelEl.textContent = kickAuthed ? 'Kick ✓' : L`Entrar Kick`;

    this.livesAccountsChipsEl.textContent = '';

    const entries: Array<{ id: string | null; key: string; shortTag: string; label: string }> = [
      ...profiles.map((p, idx) => ({
        id: p.id,
        key: p.id,
        shortTag: `P${idx + 1}`,
        label: p.label,
      })),
      {
        id: null,
        key: '__isolated__',
        shortTag: L`Isolada`,
        label: L`Isolada (Lives)`,
      },
    ];

    for (const entry of entries) {
      const active = lives.sessionProfileId === entry.id;
      const auth = authByProfile[entry.key] ?? (active ? lives.auth : { twitch: 'unknown', kick: 'unknown' });
      const openCount = openCounts[entry.key] ?? 0;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `live-account-chip${active ? ' is-active' : ''}${openCount > 0 ? ' has-running' : ''}`;
      btn.setAttribute('aria-pressed', String(active));
      btn.title = entry.label;

      const tag = document.createElement('span');
      tag.className = 'live-account-chip-tag';
      tag.textContent = entry.shortTag;

      const name = document.createElement('span');
      name.className = 'live-account-chip-name';
      name.textContent = entry.id ? entry.label : L`Isolada (Lives)`;

      const badges = document.createElement('span');
      badges.className = 'live-account-chip-auth';

      const tw = document.createElement('span');
      tw.className = `live-account-auth-pill live-account-auth-pill--twitch${auth.twitch === 'authenticated' ? ' is-on' : ''}`;
      tw.textContent = auth.twitch === 'authenticated' ? 'T ✓' : 'T';
      tw.title = auth.twitch === 'authenticated' ? 'Twitch ✓' : L`Entrar Twitch`;

      const kk = document.createElement('span');
      kk.className = `live-account-auth-pill live-account-auth-pill--kick${auth.kick === 'authenticated' ? ' is-on' : ''}`;
      kk.textContent = auth.kick === 'authenticated' ? 'K ✓' : 'K';
      kk.title = auth.kick === 'authenticated' ? 'Kick ✓' : L`Entrar Kick`;

      badges.append(tw, kk);

      btn.append(tag, name, badges);

      if (openCount > 0) {
        const running = document.createElement('span');
        running.className = 'live-account-chip-count';
        running.textContent = L`${openCount} live(s)`;
        btn.appendChild(running);
      }

      btn.addEventListener('click', () => {
        this.runAction(
          this.api.livesSetSessionProfile(entry.id),
          L`Erro ao trocar a sessão das lives.`,
        );
      });
      this.livesAccountsChipsEl.appendChild(btn);
    }
  }

  private renderLivesDiscoveryPanel(lives: LivesSnapshot): void {
    this.renderLivesAccountsBar(lives);
    const gamesById = new Map((this.state?.config.games ?? []).map((g) => [g.id, g]));
    this.livesSourcesListEl.textContent = '';
    if (lives.sources.length === 0) {
      const activeIds = new Set((this.state?.config.games ?? []).map((g) => g.id));
      const defaults = [
        { id: 'pokeidle', name: 'PokeIdle', msg: L`Clique em "Carregar Lives Online" para detectar parceiros ao vivo.` },
        { id: 'farmricochet', name: 'Farm Ricochet', msg: L`Usa sua sessão logada do jogo para listar canais da Twitch e Kick.` },
        { id: 'uoidle', name: 'UOIdle', msg: L`Detecta lives oficiais na Kick e na Twitch.` },
        { id: 'pokeaway', name: 'Poke Away', msg: L`Detecta parceiros ao vivo na Twitch e na Kick pela aba aberta do jogo.` },
        { id: 'pokeafk', name: 'PokeAFK', msg: L`Detecta parceiros ao vivo na Twitch e na Kick pela aba aberta do jogo.` },
        { id: 'misterfc', name: 'MisterFC', msg: L`Detecta streamers parceiros oficiais na Twitch pela aba aberta do jogo.` },
        { id: 'mineidle', name: 'MineIdle', msg: L`Monitora os canais parceiros oficiais na Twitch e na Kick.` },
      ].filter((item) => activeIds.size === 0 || activeIds.has(item.id));
      for (const item of defaults) {
        const card = document.createElement('div');
        card.className = 'live-source-card';
        const gameColor = gamesById.get(item.id)?.accentColor;
        if (gameColor) card.style.setProperty('--source-color', gameColor);
        const top = document.createElement('div');
        top.className = 'live-source-card-top';
        const titleWrap = document.createElement('span');
        titleWrap.className = 'live-source-title';
        const dot = document.createElement('span');
        dot.className = 'live-source-dot';
        const name = document.createElement('span');
        name.className = 'live-source-name';
        name.textContent = item.name;
        titleWrap.append(dot, name);
        const badge = document.createElement('span');
        badge.className = 'live-source-badge';
        badge.textContent = L`Pronto`;
        top.append(titleWrap, badge);
        const msg = document.createElement('div');
        msg.className = 'live-source-msg';
        msg.textContent = item.msg;
        msg.title = item.msg;
        card.append(top, msg);
        this.livesSourcesListEl.appendChild(card);
      }
    } else {
      for (const src of lives.sources) {
        const card = document.createElement('div');
        card.className = `live-source-card${src.liveCount > 0 ? ' has-live' : ''}`;
        const gameColor = gamesById.get(src.gameId)?.accentColor;
        if (gameColor) card.style.setProperty('--source-color', gameColor);
        const top = document.createElement('div');
        top.className = 'live-source-card-top';
        const titleWrap = document.createElement('span');
        titleWrap.className = 'live-source-title';
        const dot = document.createElement('span');
        dot.className = 'live-source-dot';
        const name = document.createElement('span');
        name.className = 'live-source-name';
        name.textContent = src.gameName;
        titleWrap.append(dot, name);
        const badge = document.createElement('span');
        badge.className =
          src.liveCount > 0
            ? 'live-source-badge is-live'
            : src.status === 'ok'
              ? 'live-source-badge'
              : 'live-source-badge is-warn';
        badge.textContent =
          src.liveCount > 0
            ? L`${src.liveCount} ao vivo`
            : src.status === 'ok'
              ? L`${src.totalCount} parceiro(s)`
              : src.status === 'auth-required'
                ? L`Login no jogo`
                : src.status === 'waiting-game'
                  ? L`Abrir jogo`
                  : L`Indisponível`;
        top.append(titleWrap, badge);
        const msg = document.createElement('div');
        msg.className = 'live-source-msg';
        msg.textContent = src.message ?? '';
        msg.title = src.message ?? '';
        card.append(top, msg);
        this.livesSourcesListEl.appendChild(card);
      }
    }

    if (lives.lastDiscoveredAt) {
      const timeStr = new Date(lives.lastDiscoveredAt).toLocaleTimeString(this.currentLanguage, {
        hour: '2-digit',
        minute: '2-digit',
      });
      this.livesLastUpdatedEl.textContent = L`Última verificação: ${timeStr}`;
    } else {
      this.livesLastUpdatedEl.textContent = '';
    }

    // Update localized filter/sort controls in the Channels section header
    this.livesChannelsSearchEl.placeholder = L`Filtrar canal ou jogo...`;
    for (const btn of this.livesChannelsPlatformFilterEl.querySelectorAll<HTMLButtonElement>('[data-platform-filter]')) {
      const value = btn.dataset.platformFilter;
      if (value === 'all') btn.textContent = L`Todas`;
      const active = value === this.livesCatalogPlatform;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    for (const btn of this.livesChannelsSortEl.querySelectorAll<HTMLButtonElement>('[data-sort]')) {
      const value = btn.dataset.sort;
      if (value === 'default') btn.textContent = L`Mais viewers`;
      if (value === 'points') btn.textContent = L`Mais pontos`;
      const active = value === this.livesCatalogSort;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }

    const totalLive = lives.discoveredChannels.filter((c) => c.live === true).length;
    if (lives.discoveredChannels.length > 0) {
      this.livesChannelsCountEl.textContent = L`${totalLive} ao vivo`;
      this.livesChannelsCountEl.classList.remove('hidden');
    } else {
      this.livesChannelsCountEl.classList.add('hidden');
    }

    this.livesChannelsGridEl.textContent = '';
    if (lives.discoveredChannels.length === 0) {
      const note = document.createElement('div');
      note.className = 'live-empty-note';
      note.textContent =
        L`Nenhum canal carregado ainda. Clique em "Carregar Lives Online" acima ou adicione qualquer canal da Twitch/Kick na barra superior.`;
      this.livesChannelsGridEl.appendChild(note);
      return;
    }

    const q = this.livesCatalogQuery;
    let visibleChannels = lives.discoveredChannels.filter((channel) => {
      if (this.livesCatalogPlatform !== 'all' && channel.platform !== this.livesCatalogPlatform) {
        return false;
      }
      if (!q) return true;
      if (channel.name.toLowerCase().includes(q) || channel.slug.toLowerCase().includes(q)) {
        return true;
      }
      return channel.gameIds.some((gid) => {
        const gName = gamesById.get(gid)?.name?.toLowerCase() ?? gid.toLowerCase();
        return gName.includes(q);
      });
    });

    if (this.livesCatalogSort === 'points') {
      visibleChannels = [...visibleChannels].sort((a, b) => {
        const aLive = a.live === true ? 1 : 0;
        const bLive = b.live === true ? 1 : 0;
        if (aLive !== bLive) return bLive - aLive;
        const aPts = typeof a.points === 'number' ? a.points : -1;
        const bPts = typeof b.points === 'number' ? b.points : -1;
        if (aPts !== bPts) return bPts - aPts;
        return (b.viewers ?? -1) - (a.viewers ?? -1);
      });
    }

    if (visibleChannels.length === 0) {
      const note = document.createElement('div');
      note.className = 'live-empty-note';
      note.textContent = L`Nenhum canal corresponde ao filtro atual.`;
      this.livesChannelsGridEl.appendChild(note);
      return;
    }

    for (const channel of visibleChannels) {
      const activePanelKey = this.getLivePanelKey(channel.id, lives.sessionProfileId);
      const isOpenInActive = Boolean(lives.panels[activePanelKey]);
      const otherProfileTags: string[] = [];
      for (const panel of Object.values(lives.panels)) {
        if (panel.channelId === channel.id && panel.panelKey !== activePanelKey) {
          otherProfileTags.push(this.getLiveProfileShortTag(panel.profileId));
        }
      }
      this.livesChannelsGridEl.appendChild(
        this.buildDiscoveredChannelCard(
          channel,
          isOpenInActive,
          activePanelKey,
          otherProfileTags,
          lives.redeemThresholds,
        ),
      );
    }
  }

  private buildDiscoveredChannelCard(
    channel: LiveChannel,
    isOpen: boolean,
    activePanelKey: string,
    otherProfileTags: string[],
    redeemThresholds: Record<LivePlatform, number>,
  ): HTMLElement {
    const realGames = channel.gameIds.filter((gid) => gid !== 'manual');
    const isMultiGame = realGames.length >= 2;
    const isLive = channel.live === true;
    const card = document.createElement('div');
    card.className = `live-channel-card live-channel-card--${channel.platform}`;
    if (isLive) card.classList.add('is-live');
    if (isOpen) card.classList.add('is-open');
    if (isMultiGame) card.classList.add('is-multi-game');

    const top = document.createElement('div');
    top.className = 'live-channel-card-top';

    const identity = document.createElement('div');
    identity.className = 'live-channel-identity';

    const dot = document.createElement('span');
    dot.className = isLive ? 'live-indicator-dot is-live' : 'live-indicator-dot';
    dot.setAttribute('aria-hidden', 'true');

    const name = document.createElement('span');
    name.className = 'live-channel-name';
    name.textContent = channel.name;
    name.title = channel.url;

    identity.append(dot, name);
    if (isOpen) {
      const openBadge = document.createElement('span');
      openBadge.className = 'live-open-badge';
      openBadge.textContent = L`Aberta`;
      identity.appendChild(openBadge);
    }
    for (const tag of otherProfileTags) {
      const otherPill = document.createElement('span');
      otherPill.className = 'live-profile-pill live-profile-pill--subtle';
      otherPill.textContent = tag;
      identity.appendChild(otherPill);
    }

    const plat = document.createElement('span');
    plat.className = `live-platform-pill live-platform-pill--${channel.platform}`;
    plat.textContent = channel.platform === 'twitch' ? 'Twitch' : 'Kick';

    top.append(identity, plat);

    const meta = document.createElement('div');
    meta.className = 'live-channel-meta';

    const tags = document.createElement('div');
    tags.className = 'live-channel-tags';

    if (isLive) {
      const liveText = document.createElement('span');
      liveText.className = 'live-viewers-chip';
      liveText.textContent =
        typeof channel.viewers === 'number'
          ? L`AO VIVO · ${channel.viewers.toLocaleString(this.currentLanguage)}`
          : L`AO VIVO`;
      tags.appendChild(liveText);
    } else if (channel.live === false) {
      const offPill = document.createElement('span');
      offPill.className = 'live-status-pill live-status-pill--offline';
      offPill.textContent = 'Offline';
      tags.appendChild(offPill);
    }

    if (isMultiGame) {
      const multiPill = document.createElement('span');
      multiPill.className = 'live-multi-game-pill';
      multiPill.textContent = L`★ ${realGames.length} jogos`;
      multiPill.title = L`Parceiro em ${realGames.length} jogos ao mesmo tempo`;
      tags.appendChild(multiPill);
    }

    for (const gid of channel.gameIds) {
      tags.appendChild(createGameBadgePill(gid));
    }

    meta.appendChild(tags);

    if (typeof channel.points === 'number') {
      const threshold =
        typeof channel.minRewardCost === 'number' && channel.minRewardCost > 0
          ? channel.minRewardCost
          : (redeemThresholds[channel.platform] ?? 300);
      const redeemReady = channel.points >= threshold;
      const pointsPill = document.createElement('span');
      pointsPill.className = redeemReady
        ? 'live-points-badge is-redeem-ready'
        : channel.points === 0
          ? 'live-points-badge is-zero'
          : 'live-points-badge';
      pointsPill.textContent = `${redeemReady ? '★ ' : ''}${channel.points.toLocaleString(this.currentLanguage)} pts`;
      if (redeemReady) {
        pointsPill.title = channel.minRewardTitle
          ? L`Pronto para resgatar: ${channel.minRewardTitle} (${threshold} pts)`
          : L`Pronto para resgatar (≥ ${threshold} pts)`;
      } else if (channel.minRewardTitle) {
        pointsPill.title = L`Próximo resgate: ${channel.minRewardTitle} (${threshold} pts)`;
      }
      meta.appendChild(pointsPill);
    }

    const actions = document.createElement('div');
    actions.className = 'live-channel-actions';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = isOpen
      ? 'btn live-open-btn is-open'
      : isLive
        ? 'btn live-open-btn is-live'
        : 'btn live-open-btn';
    openBtn.textContent = isOpen ? L`Focar live` : L`Abrir Live`;
    openBtn.addEventListener('click', () => {
      if (isOpen) {
        this.runAction(this.api.livesSetFocused(activePanelKey));
      } else {
        this.runAction(this.api.livesOpenChannelById(channel.id));
      }
    });

    const externalBtn = document.createElement('button');
    externalBtn.type = 'button';
    externalBtn.className = 'panel-btn';
    externalBtn.textContent = '↗';
    externalBtn.title = L`Abrir no navegador padrão (Chrome/Edge)`;
    externalBtn.addEventListener('click', () => {
      this.runAction(this.api.livesOpenExternal(channel.id), L`Erro ao abrir no navegador.`);
    });

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = channel.pinned ? 'panel-btn panel-btn--pin is-pinned' : 'panel-btn panel-btn--pin';
    pinBtn.textContent = '📌';
    pinBtn.title = channel.pinned ? L`Remover dos favoritos` : L`Fixar nos favoritos`;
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

    const profPill = document.createElement('span');
    profPill.className = 'live-profile-pill';
    profPill.textContent = this.getLiveProfileShortTag(panel?.profileId);

    const platPill = document.createElement('span');
    platPill.className = `live-platform-pill live-platform-pill--${platform}`;
    platPill.textContent = platform === 'twitch' ? 'Twitch' : 'Kick';

    const nameEl = document.createElement('span');
    nameEl.className = 'panel-profile-name';
    nameEl.textContent = panel?.name ?? rect.channelId;
    nameEl.title = panel?.url ?? '';

    left.append(profPill, platPill, nameEl);

    for (const gid of panel?.gameIds ?? []) {
      left.appendChild(createGameBadgePill(gid));
    }

    if (panel?.playerStatus === 'paused' || panel?.playerStatus === 'player-muted') {
      const warnPill = document.createElement('span');
      warnPill.className = 'panel-muted-pill';
      warnPill.textContent =
        panel.playerStatus === 'paused' ? L`⚠ Pausado` : L`⚠ Mudo no site`;
      warnPill.title = L`Clique em ⛶ para verificar ou despausar o player`;
      left.appendChild(warnPill);
    } else if (panel?.isMuted) {
      const mutedPill = document.createElement('span');
      mutedPill.className = 'panel-muted-pill';
      mutedPill.textContent =
        panel.playerStatus === 'playing' ? L`🟢 Mudo no app` : L`🔇 App mudo`;
      mutedPill.title = L`Silenciado no navegador (o player continua rodando sem mutar o site)`;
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
        panel?.pinned ? L`Desafixar canal` : L`Fixar canal nos favoritos`,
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
          ? L`Ativar áudio desta live no app`
          : L`Silenciar esta live no navegador (mantém o player rodando)`,
        panel?.isMuted ? 'panel-btn--muted' : null,
        () => {
          this.runAction(this.api.livesToggleMute(rect.channelId));
        },
      ),
    );

    actions.appendChild(
      createPanelButton('↻', L`Recarregar esta live`, 'panel-btn--secondary', () => {
        this.runAction(this.api.livesReloadChannel(rect.channelId));
      }),
    );

    actions.appendChild(
      createPanelButton('↗', L`Abrir no navegador padrão (Chrome/Edge)`, 'panel-btn--secondary', () => {
        this.runAction(this.api.livesOpenExternal(rect.channelId), L`Erro ao abrir no navegador.`);
      }),
    );

    actions.appendChild(
      createPanelButton(
        isFocused ? '⤢' : '⛶',
        isFocused ? L`Sair da Tela Cheia (Esc)` : L`Assistir em Tela Cheia / Interagir no chat`,
        isFocused ? 'panel-btn--active' : null,
        () => {
          this.runAction(this.api.livesSetFocused(isFocused ? null : rect.channelId));
        },
      ),
    );

    actions.appendChild(
      createPanelButton('✕', L`Fechar esta live e liberar RAM`, 'panel-btn--close', () => {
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
      .querySelectorAll<HTMLElement>('[data-eco-scroll]')
      .forEach((el) => {
        const pid = el.dataset.ecoScroll;
        if (pid) savedScrolls.set(pid, el.scrollTop);
      });

    this.panelLayerEl.textContent = '';
    if (!activeGame) return;

    const profilesById = new Map(
      state.config.profiles.map((profile) => [profile.id, profile]),
    );

    const summaryCell = state.summaryActive ? this.buildSummaryCell(state, activeGame) : null;
    if (summaryCell) {
      this.panelLayerEl.appendChild(summaryCell);
    } else {
      for (const rect of state.panelRects) {
        this.panelLayerEl.appendChild(this.buildPanelCell(state, activeGame, rect, profilesById));
      }
    }

    if (savedScrolls.size > 0) {
      this.panelLayerEl
        .querySelectorAll<HTMLElement>('[data-eco-scroll]')
        .forEach((el) => {
          const pid = el.dataset.ecoScroll;
          if (pid && savedScrolls.has(pid)) {
            el.scrollTop = savedScrolls.get(pid) ?? 0;
          }
        });
    }
  }

  private ecoContext(state: ViewerStateSnapshot): EcoViewContext {
    return {
      state,
      api: this.api,
      tr: this.tr(),
      eco: getEcoTranslations(this.currentLanguage),
      run: (action) => this.runAction(action),
      openAlertsModal: () => this.runAction(this.openHunteraAlertsModal()),
    };
  }

  /** `scrollKey` lets the scroll position survive the full re-render on each state update. */
  private mountEcoBody(body: HTMLElement, scrollKey: string, height: number): HTMLElement {
    body.dataset.ecoScroll = scrollKey;
    body.style.height = `${Math.max(0, height)}px`;
    return body;
  }

  /** One cell over the whole panel area, replacing the per-profile grid. */
  private buildSummaryCell(state: ViewerStateSnapshot, game: GameConfig): HTMLElement | null {
    const rects = state.panelRects;
    if (rects.length === 0) return null;
    const left = Math.min(...rects.map((r) => r.x));
    const top = Math.min(...rects.map((r) => r.y));
    const width = Math.max(...rects.map((r) => r.x + r.width)) - left;
    const height = Math.max(...rects.map((r) => r.y + r.height)) - top;
    const cell = document.createElement('div');
    cell.className = 'panel-cell';
    cell.style.left = `${left}px`;
    cell.style.top = `${top}px`;
    cell.style.width = `${width}px`;
    cell.style.height = `${height}px`;
    cell.appendChild(
      this.mountEcoBody(
        buildProfileSummary(this.ecoContext(state), game),
        `summary:${game.id}`,
        height,
      ),
    );
    return cell;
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
      if (mfcEco.trial.active && mfcEco.trial.area) parts.push(L`Várzea: ${mfcEco.trial.area}`);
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
            ? L`Sair do Modo Economia e reabrir o navegador completo do MisterFC`
            : L`Modo Economia (0 MB): fecha o Chromium e acompanha clube, CT, várzea, obras e liga via WebSocket somente leitura`,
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
      cell.appendChild(
        this.mountEcoBody(
          buildHunteraPanel(this.ecoContext(state), eco),
          eco.profileId,
          rect.height - rect.headerHeight,
        ),
      );
    } else if (isEcoActive && mfcEco) {
      cell.appendChild(
        this.mountEcoBody(
          buildMisterFcPanel(this.ecoContext(state), mfcEco),
          mfcEco.profileId,
          rect.height - rect.headerHeight,
        ),
      );
    }

    return cell;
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
    this.gameCpuModeSelect.value = draft.cpuSaverMode;
    this.gameAutoOpenInput.checked = draft.autoOpenOnStart;

    this.renderLayoutOptions(draft);
    this.renderProfileCheckboxes(draft);

    const tr = this.tr();
    this.btnDeleteGame.disabled = draft.id === null;
    this.btnDeleteGame.title = draft.id === null ? tr.deleteGameSaveFirst : tr.deleteGameTitle;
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

  private applyDetectedAccountsLabels(): void {
    this.detectedAccountsTitleEl.textContent = L`Contas detectadas nos perfis`;
    this.detectedAccountsNoteEl.textContent = L`Nem todo jogo guarda o e-mail no computador. Onde aparece, é o e-mail da sessão salva naquele perfil.`;
    this.btnDetectAccounts.textContent = L`↻ Verificar e-mails salvos`;
    if (!this.detectedAccountsScanned && this.detectedAccountsListEl.childElementCount === 0) {
      this.detectedAccountsListEl.textContent = L`Clique em verificar para procurar o e-mail salvo em cada perfil.`;
    }
  }

  private async handleDetectProfileAccounts(): Promise<void> {
    this.btnDetectAccounts.disabled = true;
    this.detectedAccountsListEl.textContent = L`Verificando…`;
    try {
      const data = await this.api.listDetectedProfileAccounts();
      this.detectedAccountsScanned = true;
      this.renderDetectedProfileAccounts(data);
    } catch {
      this.detectedAccountsScanned = true;
      this.renderDetectedProfileAccounts([]);
    } finally {
      this.btnDetectAccounts.disabled = false;
    }
  }

  private renderDetectedProfileAccounts(data: DetectedProfileAccounts[]): void {
    this.detectedAccountsListEl.textContent = '';
    const state = this.state;
    if (!state) return;
    const byId = new Map(data.map((entry) => [entry.profileId, entry]));
    const gameNameByHost = new Map<string, string>();
    for (const game of state.config.games) {
      try {
        gameNameByHost.set(new URL(game.url).hostname.toLowerCase(), game.name);
      } catch {
        // Skip games whose saved URL cannot be parsed.
      }
    }
    let any = false;
    for (const profile of state.config.profiles) {
      const found = byId.get(profile.id);
      const head = document.createElement('div');
      head.className = 'detected-account-row';
      const label = document.createElement('span');
      label.className = 'detected-account-profile';
      label.textContent = profile.label;
      head.appendChild(label);
      if (!found || found.accounts.length === 0) {
        const empty = document.createElement('span');
        empty.className = 'detected-account-empty';
        empty.textContent = L`nenhum e-mail detectado`;
        head.appendChild(empty);
        this.detectedAccountsListEl.appendChild(head);
        continue;
      }
      any = true;
      this.detectedAccountsListEl.appendChild(head);
      for (const account of found.accounts) {
        const row = document.createElement('div');
        row.className = 'detected-account-row';
        const name = document.createElement('span');
        name.textContent = gameNameByHost.get(account.host) ?? account.host;
        const emails = document.createElement('span');
        emails.textContent = account.emails.join(', ');
        row.append(name, emails);
        this.detectedAccountsListEl.appendChild(row);
      }
    }
    if (!any) {
      const note = document.createElement('div');
      note.className = 'detected-account-row';
      note.textContent = L`Nenhum e-mail encontrado nos dados salvos dos perfis.`;
      this.detectedAccountsListEl.appendChild(note);
    }
  }

  private renderProfilesEditor(): void {
    const tr = this.tr();
    this.applyDetectedAccountsLabels();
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
        removeBtn.textContent = L`Remover`;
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
    if (this.gameDraft.cpuSaverMode) {
      payload.cpuSaverMode = this.gameDraft.cpuSaverMode;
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
      msg.textContent = L`API preload (window.idleViewer) não disponível.`;
      layer.appendChild(msg);
    }
    return;
  }

  const controller = new IdleViewerController(window.idleViewer);
  await controller.init();
}

void bootstrap();
