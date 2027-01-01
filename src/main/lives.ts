import { BaseWindow, BrowserWindow, shell, WebContentsView, type Rectangle, type Session } from 'electron';
import { PAUSE_ANIMATIONS_CSS } from '../shared/cpu-saver';
import {
  buildLiveChannelId,
  buildLiveChannelUrl,
  buildLivePanelKey,
  DEFAULT_MAX_OPEN_LIVE_STREAMS,
  DEFAULT_REDEEM_THRESHOLDS,
  filterLiveChannelsByEnabledGames,
  filterLiveChannelsByPlatform,
  POINTS_PARSE_SOURCE,
  getSupportedLiveGameIds,
  isAllowedLiveExternalUrl,
  LIVES_ISOLATED_PROFILE_KEY,
  LIVES_PARTITION,
  MAX_OPEN_LIVE_STREAMS,
  MAX_TOTAL_OPEN_LIVE_STREAMS,
  parseLiveChannelInput,
  resolveEnabledLiveGameIds,
  resolveLiveProfileKey,
  resolvePointsByChannelForProfile,
  selectTargetLiveChannels,
  shouldBlockLiveEcoRequest,
  type LiveAuthStatus,
  type LiveChannel,
  type LiveLayoutMode,
  type LivePanelRect,
  type LivePanelRuntimeState,
  type LivePlatform,
  type LivePlatformFilter,
  type LivePlayerStatus,
  type LiveSelectionStrategy,
  type LivesConfig,
  type LivesSnapshot,
  type LiveSourceDiagnostic,
  type LoadOnlineLivesResult,
} from '../shared/lives';
import type { AppConfig } from '../shared/types';
import { BOTTOM_BAR_HEIGHT, PANEL_HEADER_HEIGHT, TOP_BAR_HEIGHT } from './layout';
import { checkAllLiveAuth, getLivesSession, LiveAuthManager } from './live-auth';
import { LiveDiscoveryService, type LiveDiscoveryContext } from './live-discovery';
import { computeLivePanelRects, LIVES_TOOLBAR_HEIGHT } from './live-layout';
import { PopupManager, restrictWebNavigation } from './popups';
import { getCleanChromeUserAgent } from './sessions';
import { fetchTwitchPointsBatch } from './twitch-points';
import { L } from '../shared/messages';

interface LivePanel {
  view: WebContentsView;
  state: LivePanelRuntimeState;
  bounds: Rectangle;
  displayed: boolean;
  compactCssKey?: string;
  pauseCssKeys: Set<string>;
  pauseCssDesired: boolean;
  pauseCssInserting: boolean;
  pauseCssGen: number;
  lastPointsScrapeAt?: number;
}

const MINI_ZOOM = 0.55;
const FULL_ZOOM = 1.0;
const PLAYER_POLL_MS = 8000;

/**
 * Best-effort channel-points balance readers for open panels. Platforms move
 * these widgets often, so a missing balance simply stays unknown (the points
 * strategies fall back to discovery order for that channel).
 */
const CHANNEL_POINTS_SCRIPTS: Record<LivePlatform, string> = {
  // Read only leaf text nodes and keep the LAST number: the summary widget
  // renders an unrelated "100" before the balance, and the full textContent
  // glued them together (e.g. "100" + "5700" -> 1005700).
  twitch:
    "(()=>{const parse="+POINTS_PARSE_SOURCE+";"
    + "const ok=/^\\d[\\d.,]*\\s*(mil|mi|k|m)?$/i;"
    + "const leafNum=(root)=>{if(!root)return null;const all=[root,...root.querySelectorAll('*')];"
    + "let last=null;for(const el of all){if(el.children.length)continue;const t=(el.textContent||'').trim();if(t&&ok.test(t))last=parse(t);}return last;};"
    + "for(const sel of ['[data-test-selector=\"balance-string\"]','[data-a-target=\"channel-points-balance\"]','[data-test-selector=\"copo-balance-string\"]']){"
    + "const n=leafNum(document.querySelector(sel));if(n!==null)return n;}"
    + "return leafNum(document.querySelector('[data-test-selector=\"community-points-summary\"]'));})()",
  kick:
    "(()=>{const parse="+POINTS_PARSE_SOURCE+";"
    + "const els=[...document.querySelectorAll('[aria-label*=\"point\" i],[title*=\"point\" i],[data-testid*=\"point\" i]')];"
    + "for(const el of els){const n=parse(el.getAttribute('aria-label')||el.title||el.textContent);if(n!==null)return n;}"
    + "return null;})()",
};
const POINTS_SCRAPE_INTERVAL_MS = 45_000;
/** How many not-yet-measured channels a points-strategy load may probe per click. */
const MAX_POINTS_PROBES_PER_LOAD = 16;

/**
 * Per-Session set of WebContents IDs currently running in Live Eco Mode.
 * Scoping strictly by `webContentsId` guarantees we NEVER block any request
 * from game tabs, login windows, or a live focused in "Ver / Chat" mode,
 * even when Lives shares `persist:profile-1` with game views.
 */
const liveEcoBlockedWebContentsBySession = new WeakMap<Session, Set<number>>();

function ensureLiveEcoRequestHook(targetSession: Session): Set<number> {
  let blockedIds = liveEcoBlockedWebContentsBySession.get(targetSession);
  if (!blockedIds) {
    blockedIds = new Set<number>();
    liveEcoBlockedWebContentsBySession.set(targetSession, blockedIds);
    const idsRef = blockedIds;
    targetSession.webRequest.onBeforeRequest((details, callback) => {
      if (
        typeof details.webContentsId === 'number' &&
        idsRef.has(details.webContentsId) &&
        shouldBlockLiveEcoRequest(details.url)
      ) {
        callback({ cancel: true });
        return;
      }
      callback({});
    });
  }
  return blockedIds;
}

/**
 * Lightweight reversible CSS injected ONLY in Mini/Hidden modes (removed
 * immediately when focused in fullscreen "Ver / Chat" or Grid mode) to hide
 * heavy Twitch/Kick chat sidebars and navigation chrome so video players stay
 * active while dramatically reducing DOM/emote RAM and CPU usage.
 */
const COMPACT_LIVE_CSS = `
  /* Twitch: hide chat column, left sidebar and top nav while compact */
  .right-column,
  [data-a-target="right-column-chat-bar"],
  .side-nav,
  [data-a-target="side-nav-bar"],
  nav.top-nav,
  [data-a-target="top-nav-container"] {
    display: none !important;
  }
  /* Kick: hide chatroom sidebar and left navigation while compact */
  #channel-chatroom,
  [data-testid="chatroom"],
  aside[class*="sidebar"],
  nav[aria-label*="Sidebar"] {
    display: none !important;
  }
`;

export function getDefaultLivesConfig(): LivesConfig {
  return {
    layoutMode: 'mini',
    muteByDefault: true,
    lowQualityTwitch: true,
    maxOpenStreams: DEFAULT_MAX_OPEN_LIVE_STREAMS,
    sessionProfileId: 'profile-1',
    pinnedChannels: [],
    selectionStrategy: 'fair',
    platformFilter: 'both',
    redeemThresholds: { ...DEFAULT_REDEEM_THRESHOLDS },
    pointsByChannel: {},
  };
}

export class LiveManager {
  private readonly panels = new Map<string, LivePanel>();
  private readonly openOrder: string[] = [];
  private hibernatedChannels: Array<{ channel: LiveChannel; profileId: string | null }> = [];
  private readonly authManager: LiveAuthManager;
  private readonly popups: PopupManager;
  private active = false;
  private modalOpen = false;
  private catalogOpen = false;
  private focusedChannelId: string | null = null;
  private panelRects: LivePanelRect[] = [];
  private authStatus: Record<LivePlatform, LiveAuthStatus> = {
    twitch: 'unknown',
    kick: 'unknown',
  };
  private authByProfile: Record<string, Record<LivePlatform, LiveAuthStatus>> = {};
  private isDiscovering = false;
  /** Progress of the background balance probe shown on the Lives toolbar. */
  private pointsProbe: { done: number; total: number } | null = null;
  private pointsProbeChain: Promise<number> = Promise.resolve(0);
  private lastDiscoveredAt: number | null = null;
  private discoveredChannels: LiveChannel[] = [];
  /** Read-only cheapest available reward per channel id (`platform:slug`). */
  private readonly channelRewardMeta = new Map<string, { minCost: number; title?: string }>();
  private sources: LiveSourceDiagnostic[] = [];
  private playerPollTimer: NodeJS.Timeout | null = null;
  private notificationSeq = 0;
  private lastNotification: { id: number; message: string; kind: 'info' | 'error' } | null = null;

  constructor(
    private readonly window: BaseWindow,
    private readonly discovery: LiveDiscoveryService,
    private readonly discoveryCtx: LiveDiscoveryContext,
    private readonly onStateChange: () => void,
    private readonly updateLivesConfig: (updater: (prev: LivesConfig) => LivesConfig) => AppConfig,
    private readonly getAppConfig: () => AppConfig,
    /** A key pressed in a stream; true when it was a tab shortcut and was handled. */
    private readonly onTabShortcut?: (input: Electron.Input) => boolean,
  ) {
    this.authManager = new LiveAuthManager(window);
    this.popups = new PopupManager(window);
    this.syncPinnedToDiscovered();
    void this.refreshAuth();
    this.playerPollTimer = setInterval(() => {
      void this.pollPlayerStatuses();
    }, PLAYER_POLL_MS);
    this.window.on('minimize', this.syncLiveEcoRuntime);
    this.window.on('restore', this.syncLiveEcoRuntime);
    this.window.on('hide', this.syncLiveEcoRuntime);
    this.window.on('show', this.syncLiveEcoRuntime);
  }

  private get livesConfig(): LivesConfig {
    return this.getAppConfig().lives ?? getDefaultLivesConfig();
  }

  getLiveProcessIds(): Array<{ channelId: string; pid: number }> {
    const list: Array<{ channelId: string; pid: number }> = [];
    for (const [channelId, panel] of this.panels) {
      if (panel.view.webContents.isDestroyed()) continue;
      try {
        const pid = panel.view.webContents.getOSProcessId();
        if (Number.isInteger(pid) && pid > 0) {
          list.push({ channelId, pid });
        }
      } catch {
        // ignore if process not ready or destroyed
      }
    }
    return list;
  }

  private resolveSessionProfileId(): string | null {
    const raw = this.livesConfig.sessionProfileId;
    if (raw === null) return null;
    const profiles = this.getAppConfig().profiles;
    if (typeof raw === 'string' && profiles.some((p) => p.id === raw)) {
      return raw;
    }
    return profiles[0]?.id ?? null;
  }

  private partitionForProfile(profileId: string | null): string {
    if (!profileId) return LIVES_PARTITION;
    const profile = this.getAppConfig().profiles.find((p) => p.id === profileId);
    return profile?.partition ?? LIVES_PARTITION;
  }

  private currentPartition(): string {
    return this.partitionForProfile(this.resolveSessionProfileId());
  }

  private getPointsMapForProfile(profileId: string | null): Record<string, number> {
    const defaultProfileId = this.getAppConfig().profiles[0]?.id ?? null;
    return resolvePointsByChannelForProfile(this.livesConfig, profileId, defaultProfileId);
  }

  get snapshot(): LivesSnapshot {
    const cfg = this.livesConfig;
    const sessionProfileId = this.resolveSessionProfileId();
    const supportedGameIds = getSupportedLiveGameIds(this.getAppConfig().games);
    const enabledGameIds = resolveEnabledLiveGameIds(
      cfg.enabledGamesByProfile,
      sessionProfileId,
      supportedGameIds,
    );
    const pinnedIds = new Set(
      cfg.pinnedChannels.map((c) => buildLiveChannelId(c.platform, c.slug)),
    );
    const pointsMap = this.getPointsMapForProfile(sessionProfileId);
    const openCountByProfile: Record<string, number> = {};
    for (const panel of this.panels.values()) {
      const key = resolveLiveProfileKey(panel.state.profileId);
      openCountByProfile[key] = (openCountByProfile[key] ?? 0) + 1;
    }
    const authByProfile: Record<string, Record<LivePlatform, LiveAuthStatus>> = {};
    for (const [key, value] of Object.entries(this.authByProfile)) {
      authByProfile[key] = { ...value };
    }
    return {
      layoutMode: cfg.layoutMode,
      muteByDefault: cfg.muteByDefault,
      lowQualityTwitch: cfg.lowQualityTwitch ?? true,
      ecoMode: cfg.ecoMode ?? true,
      hibernatedCount: this.hibernatedChannels.length,
      maxOpenStreams: cfg.maxOpenStreams,
      selectionStrategy: cfg.selectionStrategy ?? 'fair',
      platformFilter: cfg.platformFilter ?? 'both',
      redeemThresholds: cfg.redeemThresholds ?? { ...DEFAULT_REDEEM_THRESHOLDS },
      sessionProfileId,
      supportedGameIds,
      enabledGameIds,
      auth: { ...this.authStatus },
      authByProfile,
      openCountByProfile,
      isDiscovering: this.isDiscovering,
      pointsProbe: this.pointsProbe ? { ...this.pointsProbe } : null,
      lastDiscoveredAt: this.lastDiscoveredAt,
      discoveredChannels: this.discoveredChannels.map((ch) => {
        const points = pointsMap[ch.id];
        const rewardMeta = this.channelRewardMeta.get(ch.id);
        return {
          ...ch,
          pinned: pinnedIds.has(ch.id),
          ...(typeof points === 'number' ? { points } : {}),
          ...(rewardMeta
            ? {
                minRewardCost: rewardMeta.minCost,
                ...(rewardMeta.title ? { minRewardTitle: rewardMeta.title } : {}),
              }
            : {}),
        };
      }),
      sources: this.sources.map((s) => ({ ...s })),
      openChannelIds: [...this.openOrder],
      focusedChannelId: this.focusedChannelId,
      catalogOpen: this.catalogOpen,
      toolbarHeight: LIVES_TOOLBAR_HEIGHT,
      panelRects: this.panelRects,
      panels: Object.fromEntries(
        [...this.panels].map(([id, panel]) => [
          id,
          { ...panel.state, pinned: pinnedIds.has(panel.state.channelId) },
        ]),
      ),
      lastNotification: this.lastNotification ? { ...this.lastNotification } : null,
    };
  }

  private notify(message: string, kind: 'info' | 'error' = 'info'): void {
    this.notificationSeq += 1;
    this.lastNotification = { id: this.notificationSeq, message, kind };
    this.onStateChange();
  }

  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    if (!active) {
      this.focusedChannelId = null;
      this.applyZoomForMode();
    } else {
      void this.refreshAuth();
    }
    this.layout();
  }

  setModalOpen(open: boolean): void {
    this.modalOpen = open;
    this.layout();
  }

  setCatalogOpen(open: boolean): void {
    this.catalogOpen = open;
    if (open) {
      this.focusedChannelId = null;
      this.applyZoomForMode();
    }
    this.layout();
  }

  async refreshAuth(): Promise<Record<LivePlatform, LiveAuthStatus>> {
    const profiles = this.getAppConfig().profiles;
    const targets: Array<{ key: string; partition: string }> = [
      ...profiles.map((p) => ({ key: p.id, partition: p.partition })),
      { key: LIVES_ISOLATED_PROFILE_KEY, partition: LIVES_PARTITION },
    ];
    const entries = await Promise.all(
      targets.map(async ({ key, partition }) => [key, await checkAllLiveAuth(partition)] as const),
    );
    const nextByProfile: Record<string, Record<LivePlatform, LiveAuthStatus>> = {};
    for (const [key, status] of entries) {
      nextByProfile[key] = status;
    }
    this.authByProfile = nextByProfile;
    const activeKey = resolveLiveProfileKey(this.resolveSessionProfileId());
    this.authStatus = nextByProfile[activeKey]
      ? { ...nextByProfile[activeKey] }
      : await checkAllLiveAuth(this.currentPartition());
    this.onStateChange();
    return this.authStatus;
  }

  async setSessionProfile(profileId: string | null): Promise<void> {
    const profiles = this.getAppConfig().profiles;
    const nextProfileId =
      profileId === null
        ? null
        : profiles.some((p) => p.id === profileId)
          ? profileId
          : profiles[0]?.id ?? null;

    if (nextProfileId === this.resolveSessionProfileId()) {
      await this.refreshAuth();
      return;
    }

    this.authManager.dispose();
    this.updateLivesConfig((prev) => ({
      ...prev,
      sessionProfileId: nextProfileId,
    }));

    // Keep streams already running on other profiles alive so multiple accounts
    // can farm Twitch/Kick drops simultaneously in parallel sessions.
    await this.refreshAuth();
    this.layout();

    const label = nextProfileId
      ? profiles.find((p) => p.id === nextProfileId)?.label ?? nextProfileId
      : L`Isolada (Lives)`;
    const hasOtherRunning = [...this.panels.values()].some(
      (panel) => panel.state.profileId !== nextProfileId,
    );
    this.notify(
      hasOtherRunning
        ? L`Sessão ativa das Lives: ${label} (lives de outros perfis continuam rodando).`
        : L`Sessão das Lives alterada para ${label}.`,
      'info',
    );
  }

  async openChannelExternal(channelId: string): Promise<void> {
    const openPanel = this.panels.get(channelId);
    const discovered = this.discoveredChannels.find((c) => c.id === channelId);
    const url = openPanel?.state.url ?? discovered?.url;
    if (!url || !isAllowedLiveExternalUrl(url)) {
      throw new Error(L`Canal inválido para abrir no navegador.`);
    }
    await shell.openExternal(url);
  }

  async openPlatformLogin(platform: LivePlatform, targetProfileId?: string | null): Promise<LiveAuthStatus> {
    const profileId =
      targetProfileId !== undefined ? targetProfileId : this.resolveSessionProfileId();
    const profileKey = resolveLiveProfileKey(profileId);
    const previousStatus = this.authByProfile[profileKey]?.[platform] ?? this.authStatus[platform];
    const partition = this.partitionForProfile(profileId);
    const updateStatus = (next: LiveAuthStatus) => {
      this.authByProfile[profileKey] = {
        ...(this.authByProfile[profileKey] ?? { twitch: 'unknown', kick: 'unknown' }),
        [platform]: next,
      };
      if (profileId === this.resolveSessionProfileId()) {
        this.authStatus[platform] = next;
      }
    };
    const status = await this.authManager.openLoginWindow(
      platform,
      partition,
      () => {
        updateStatus('authenticated');
        this.onStateChange();
      },
      () => {
        this.notify(
          L`Google bloqueou login novo no app — use e-mail/senha ou selecione um perfil já logado em "Sessão".`,
          'info',
        );
      },
    );
    updateStatus(status);
    // Reload open channels of that platform & profile only when transitioning into authenticated state.
    if (previousStatus !== 'authenticated' && status === 'authenticated') {
      for (const panel of this.panels.values()) {
        if (
          panel.state.platform === platform &&
          panel.state.profileId === profileId &&
          !panel.view.webContents.isDestroyed()
        ) {
          panel.view.webContents.reload();
        }
      }
    }
    this.onStateChange();
    return status;
  }

  async discoverChannels(force = true, probePoints = true): Promise<LiveChannel[]> {
    this.isDiscovering = true;
    this.onStateChange();
    try {
      const result = await this.discovery.discover(
        this.discoveryCtx,
        this.livesConfig.pinnedChannels,
        force,
      );
      this.discoveredChannels = result.channels;
      this.sources = result.sources;
      this.lastDiscoveredAt = result.discoveredAt;
      if (probePoints) {
        // Fill in card balances in the background so the list shows up now.
        const live = filterLiveChannelsByPlatform(
          result.channels.filter((c) => c.live === true),
          this.livesConfig.platformFilter ?? 'both',
        );
        void this.probeMissingPoints(live);
      }
      return result.channels;
    } finally {
      this.isDiscovering = false;
      this.onStateChange();
    }
  }

  /**
   * 1-click flow requested by the user:
   * 1. Discover online partner lives + check Twitch/Kick auth in parallel.
   * 2. Open lives whose platform is already authenticated.
   * 3. For any platform with online lives that is NOT authenticated yet, open the login
   *    popup first and automatically load those lives once login succeeds.
   */
  async loadOnlineLives(filterGameId?: string): Promise<LoadOnlineLivesResult> {
    const [channels, auth] = await Promise.all([
      this.discoverChannels(true, false),
      this.refreshAuth(),
    ]);

    const maxOpen = Math.min(
      MAX_OPEN_LIVE_STREAMS,
      Math.max(1, this.livesConfig.maxOpenStreams),
    );
    const supportedGameIds = getSupportedLiveGameIds(this.getAppConfig().games);
    const enabledGameIds = resolveEnabledLiveGameIds(
      this.livesConfig.enabledGamesByProfile,
      this.resolveSessionProfileId(),
      supportedGameIds,
    );
    if (!filterGameId && enabledGameIds.length === 0) {
      return {
        openedCount: 0,
        liveFoundCount: 0,
        authPrompted: [],
        message: L`Nenhum jogo marcado para carregar lives neste perfil. Marque ao menos 1 jogo em "Jogos das lives".`,
      };
    }
    const scopedChannels = filterGameId
      ? channels.filter((c) => c.gameIds.includes(filterGameId))
      : filterLiveChannelsByEnabledGames(channels, enabledGameIds);
    const liveCandidates = scopedChannels.filter((c) => c.live === true);
    const platformFiltered = filterLiveChannelsByPlatform(
      liveCandidates,
      this.livesConfig.platformFilter ?? 'both',
    );
    const fallbackPinned =
      !filterGameId && liveCandidates.length === 0
        ? channels.filter((c) => c.pinned)
        : [];

    // Measure channels we have not read yet (hidden probe windows,
    // authenticated platforms only) before choosing, so every channel card
    // can show its balance. Balances persist in the config, so later loads
    // stay fast; the points strategies also rank by these values.
    const sessionProfileId = this.resolveSessionProfileId();
    const probedCount = await this.probeMissingPoints(platformFiltered, sessionProfileId);
    const pointsProbeHint =
      probedCount > 0
        ? ` ${L`Saldo de pontos lido em ${probedCount} canal(is) (veja a lista de canais).`}`
        : '';
    const enrichedCandidates = platformFiltered.map((ch) => {
      const rewardMeta = this.channelRewardMeta.get(ch.id);
      return rewardMeta
        ? {
            ...ch,
            minRewardCost: rewardMeta.minCost,
            ...(rewardMeta.title ? { minRewardTitle: rewardMeta.title } : {}),
          }
        : ch;
    });
    const { selected: balancedLive, skippedUnauthenticatedPlatforms } =
      selectTargetLiveChannels(enrichedCandidates, auth, maxOpen, {
        strategy: this.livesConfig.selectionStrategy ?? 'fair',
        pointsByChannel: this.getPointsMapForProfile(sessionProfileId),
        redeemThresholds: this.livesConfig.redeemThresholds,
      });
    const targetList =
      platformFiltered.length > 0 ? balancedLive : fallbackPinned.slice(0, maxOpen);

    if (targetList.length === 0) {
      const gameLabel = filterGameId
        ? this.getAppConfig().games.find((g) => g.id === filterGameId)?.name ?? filterGameId
        : null;
      const filteredNotice =
        !filterGameId && enabledGameIds.length < supportedGameIds.length
          ? L`Nenhuma live parceira ao vivo nos jogos selecionados para este perfil.`
          : L`Nenhuma live parceira ao vivo agora. Adicione um canal manual ou abra um dos parceiros abaixo.`;
      return {
        openedCount: 0,
        liveFoundCount: 0,
        authPrompted: [],
        message: gameLabel
          ? L`Nenhuma live parceira de ${gameLabel} ao vivo agora.`
          : filteredNotice,
      };
    }

    const neededPlatforms = [...new Set(targetList.map((c) => c.platform))];
    const unauthenticatedPlatforms = neededPlatforms.filter(
      (p) => auth[p] !== 'authenticated',
    );

    let openedCount = 0;
    let alreadyOpenCount = 0;

    // Immediately open channels on platforms that are already authenticated
    for (const ch of targetList) {
      const panelKey = buildLivePanelKey(ch.id, sessionProfileId);
      if (this.panels.has(panelKey)) {
        alreadyOpenCount += 1;
      } else if (auth[ch.platform] === 'authenticated') {
        if (this.openChannelInternal(ch, sessionProfileId)) openedCount += 1;
      }
    }

    if (openedCount > 0 || alreadyOpenCount > 0) {
      this.ensureVisibleModeForLoading();
      this.catalogOpen = false;
      this.layout();
    }

    // Prompt login for unauthenticated platforms that actually have streams not yet open
    const authPrompted: LivePlatform[] = [];
    for (const platform of unauthenticatedPlatforms) {
      const pendingForPlatform = targetList.filter(
        (ch) =>
          ch.platform === platform &&
          !this.panels.has(buildLivePanelKey(ch.id, sessionProfileId)),
      );
      if (pendingForPlatform.length === 0) continue;
      authPrompted.push(platform);
      const nextStatus = await this.openPlatformLogin(platform, sessionProfileId);
      if (nextStatus === 'authenticated') {
        let openedNow = 0;
        for (const ch of pendingForPlatform) {
          if (this.openChannelInternal(ch, sessionProfileId)) {
            openedCount += 1;
            openedNow += 1;
          }
        }
        if (openedNow > 0) {
          this.ensureVisibleModeForLoading();
          this.catalogOpen = false;
          this.layout();
        }
      }
    }

    this.layout();

    if (liveCandidates.length > 0) {
      const skippedHint =
        skippedUnauthenticatedPlatforms.length > 0
          ? L` (Entre na ${skippedUnauthenticatedPlatforms
              .map((p) => (p === 'twitch' ? 'Twitch' : 'Kick'))
              .join(' / ')} se quiser abrir lives de lá também.)`
          : '';
      if (openedCount > 0) {
        return {
          openedCount,
          liveFoundCount: liveCandidates.length,
          authPrompted,
          message: L`${openedCount} live(s) ao vivo aberta(s) com áudio mutado no app.${pointsProbeHint}${skippedHint}`,
        };
      }
      if (alreadyOpenCount > 0) {
        return {
          openedCount: 0,
          liveFoundCount: liveCandidates.length,
          authPrompted,
          message: L`As ${alreadyOpenCount} live(s) ao vivo encontradas já estão abertas.${skippedHint}`,
        };
      }
      return {
        openedCount: 0,
        liveFoundCount: liveCandidates.length,
        authPrompted,
        message: L`Faça login na Twitch ou Kick para abrir as lives encontradas.`,
      };
    }

    return {
      openedCount,
      liveFoundCount: 0,
      authPrompted,
      message:
        openedCount > 0
          ? L`Nenhum parceiro ao vivo agora — abertos ${openedCount} canal(is) fixado(s).`
          : alreadyOpenCount > 0
            ? L`Os canais fixados já estão abertos.`
            : L`Nenhuma live aberta.`,
    };
  }

  openChannelFromGame(
    gameId: string,
    parsed: { platform: LivePlatform; slug: string; url: string },
    profileId?: string | null,
  ): boolean {
    const targetProfileId =
      profileId !== undefined ? profileId : this.resolveSessionProfileId();
    const id = buildLiveChannelId(parsed.platform, parsed.slug);
    const panelKey = buildLivePanelKey(id, targetProfileId);
    const existing = this.discoveredChannels.find((c) => c.id === id);
    const gameIds = existing
      ? existing.gameIds.includes(gameId)
        ? [...existing.gameIds]
        : [...existing.gameIds, gameId]
      : [gameId];

    const channel: LiveChannel = existing
      ? { ...existing, gameIds }
      : {
          id,
          platform: parsed.platform,
          slug: parsed.slug,
          name: parsed.slug,
          url: parsed.url,
          gameIds,
          live: true,
          pinned: false,
          source: 'auto',
          updatedAt: Date.now(),
        };

    if (!existing) {
      this.discoveredChannels = [channel, ...this.discoveredChannels];
    }

    const openedNow = this.openChannelInternal(channel, targetProfileId);
    const existingPanel = this.panels.get(panelKey);
    if (existingPanel && !existingPanel.state.gameIds.includes(gameId)) {
      existingPanel.state.gameIds.push(gameId);
    }
    this.ensureVisibleModeForLoading();
    this.layout();

    void this.refreshAuth().then(() => {
      const profileKey = resolveLiveProfileKey(targetProfileId);
      const auth = this.authByProfile[profileKey];
      if (!auth || auth[parsed.platform] !== 'authenticated') {
        void this.openPlatformLogin(parsed.platform, targetProfileId);
      }
    });

    this.notify(
      openedNow
        ? L`Live ${channel.name} aberta na aba Lives (mudo no app).`
        : L`Live ${channel.name} já está rodando na aba Lives.`,
      'info',
    );
    return true;
  }

  openChannel(
    input: string,
    fallbackPlatform: LivePlatform = 'twitch',
    pin = false,
  ): LiveChannel {
    const parsed = parseLiveChannelInput(input, fallbackPlatform);
    if (!parsed) {
      throw new Error(L`Canal inválido. Use um nome de canal ou link da Twitch/Kick.`);
    }
    const id = buildLiveChannelId(parsed.platform, parsed.slug);
    const existing = this.discoveredChannels.find((c) => c.id === id);
    const channel: LiveChannel = existing ?? {
      id,
      platform: parsed.platform,
      slug: parsed.slug,
      name: parsed.slug,
      url: parsed.url,
      gameIds: ['manual'],
      live: null,
      pinned: pin,
      source: 'manual',
      updatedAt: Date.now(),
    };

    if (pin) {
      this.setChannelPinned(channel.platform, channel.slug, channel.name, true);
    } else if (!existing) {
      this.discoveredChannels = [...this.discoveredChannels, channel];
    }

    this.ensureVisibleModeForLoading();
    this.openChannelInternal(channel);
    this.catalogOpen = false;
    if (this.focusedChannelId !== null) {
      this.focusedChannelId = null;
      this.applyZoomForMode();
    }
    this.layout();
    return channel;
  }

  openChannelById(channelId: string): void {
    const channel = this.discoveredChannels.find((c) => c.id === channelId);
    if (!channel) throw new Error(L`Canal não encontrado`);
    this.ensureVisibleModeForLoading();
    this.openChannelInternal(channel);
    this.catalogOpen = false;
    if (this.focusedChannelId !== null) {
      this.focusedChannelId = null;
      this.applyZoomForMode();
    }
    this.layout();
  }

  private ensureVisibleModeForLoading(): void {
    if (this.livesConfig.layoutMode === 'hidden') {
      this.updateLivesConfig((prev) => ({ ...prev, layoutMode: 'mini' }));
      this.applyZoomForMode();
    }
  }

  closeChannel(channelId: string): void {
    const panel = this.panels.get(channelId);
    if (!panel) return;
    this.removePanel(channelId, panel);
    const idx = this.openOrder.indexOf(channelId);
    if (idx !== -1) this.openOrder.splice(idx, 1);
    if (this.focusedChannelId === channelId) {
      this.focusedChannelId = null;
      this.applyZoomForMode();
    }
    this.layout();
  }

  closeAllChannels(): number {
    const count = this.panels.size;
    for (const [id, panel] of [...this.panels]) {
      this.removePanel(id, panel);
    }
    this.openOrder.length = 0;
    this.hibernatedChannels = [];
    this.focusedChannelId = null;
    this.applyZoomForMode();
    this.layout();
    return count;
  }

  /**
   * Truly frees 100% of Live RAM (0 MB) by saving open channels and destroying
   * every live WebContentsView + trimming live caches. Users can restore all
   * channels in 1 click via `restoreHibernatedChannels()`.
   */
  async hibernateAllChannels(): Promise<number> {
    if (this.openOrder.length === 0) return 0;
    const saved: Array<{ channel: LiveChannel; profileId: string | null }> = [];
    for (const id of [...this.openOrder]) {
      const panel = this.panels.get(id);
      if (!panel) continue;
      const existingDiscovered = this.discoveredChannels.find(
        (c) => c.id === panel.state.channelId,
      );
      saved.push({
        profileId: panel.state.profileId,
        channel: existingDiscovered ?? {
          id: panel.state.channelId,
          platform: panel.state.platform,
          slug: panel.state.slug,
          name: panel.state.name,
          url: panel.state.url,
          gameIds: [...panel.state.gameIds],
          live: null,
          pinned: panel.state.pinned,
          source: 'manual',
          updatedAt: Date.now(),
        },
      });
      this.removePanel(id, panel);
    }
    this.openOrder.length = 0;
    this.hibernatedChannels = saved;
    this.focusedChannelId = null;
    await this.trimMemory();
    this.applyZoomForMode();
    this.layout();
    this.notify(
      L`${saved.length} live(s) hibernada(s) (0 MB de RAM). Clique em Restaurar para reabrir todas.`,
      'info',
    );
    return saved.length;
  }

  restoreHibernatedChannels(): number {
    if (this.hibernatedChannels.length === 0) return 0;
    const toRestore = [...this.hibernatedChannels];
    this.hibernatedChannels = [];
    let opened = 0;
    for (const entry of toRestore) {
      if (this.openChannelInternal(entry.channel, entry.profileId)) opened += 1;
    }
    if (opened > 0) {
      this.catalogOpen = false;
      this.ensureVisibleModeForLoading();
    }
    this.layout();
    this.notify(`${opened} live(s) restaurada(s).`, 'info');
    return opened;
  }

  toggleEcoMode(): void {
    const nextEco = !(this.livesConfig.ecoMode ?? true);
    this.updateLivesConfig((prev) => ({ ...prev, ecoMode: nextEco }));
    this.syncLiveEcoRuntime();
    // Reload currently open lives so chat WS / emotes cleanly detach or reattach.
    for (const panel of this.panels.values()) {
      if (!panel.view.webContents.isDestroyed()) {
        panel.view.webContents.reload();
      }
    }
    this.notify(
      nextEco
        ? L`Modo Eco das Lives ativado: bloqueia chat/emotes/avatares mantendo drops ativos.`
        : L`Modo Eco das Lives desativado: páginas completas restauradas.`,
      'info',
    );
    this.onStateChange();
  }

  setLayoutMode(layoutMode: LiveLayoutMode): void {
    this.updateLivesConfig((prev) => ({ ...prev, layoutMode }));
    this.focusedChannelId = null;
    if (this.openOrder.length > 0) {
      this.catalogOpen = false;
    }
    this.applyZoomForMode();
    this.layout();
  }

  setMaxOpenStreams(maxOpenStreams: number): void {
    const clamped = Math.min(
      MAX_OPEN_LIVE_STREAMS,
      Math.max(1, Math.round(maxOpenStreams)),
    );
    this.updateLivesConfig((prev) => ({ ...prev, maxOpenStreams: clamped }));
    this.onStateChange();
  }

  setEnabledGames(gameIds: string[] | null): void {
    const profileKey = resolveLiveProfileKey(this.resolveSessionProfileId());
    const supported = getSupportedLiveGameIds(this.getAppConfig().games);
    const allowed = new Set(supported);

    this.updateLivesConfig((prev) => {
      const nextMap: Record<string, string[]> = { ...(prev.enabledGamesByProfile ?? {}) };
      if (gameIds === null) {
        delete nextMap[profileKey];
      } else {
        const clean: string[] = [];
        const seen = new Set<string>();
        for (const id of gameIds) {
          if (typeof id === 'string' && allowed.has(id) && !seen.has(id)) {
            seen.add(id);
            clean.push(id);
          }
        }
        if (clean.length === supported.length) {
          delete nextMap[profileKey];
        } else {
          nextMap[profileKey] = clean;
        }
      }
      const next: LivesConfig = { ...prev };
      if (Object.keys(nextMap).length > 0) {
        next.enabledGamesByProfile = nextMap;
      } else {
        delete next.enabledGamesByProfile;
      }
      return next;
    });
    this.onStateChange();
  }

  async toggleLowQualityTwitch(): Promise<void> {
    const nextLow = !(this.livesConfig.lowQualityTwitch ?? true);
    this.updateLivesConfig((prev) => ({ ...prev, lowQualityTwitch: nextLow }));
    for (const panel of this.panels.values()) {
      if (panel.view.webContents.isDestroyed()) continue;
      try {
        if (panel.state.platform === 'twitch') {
          await panel.view.webContents.executeJavaScript(
            nextLow
              ? `localStorage.setItem('video-quality', '{"default":"160p30"}')`
              : `localStorage.removeItem('video-quality')`,
          );
          panel.view.webContents.reload();
        } else if (panel.state.platform === 'kick') {
          await panel.view.webContents.executeJavaScript(
            nextLow
              ? `sessionStorage.setItem('stream_quality', '160'); localStorage.setItem('stream_quality', '160');`
              : `sessionStorage.removeItem('stream_quality'); localStorage.removeItem('stream_quality');`,
          );
          panel.view.webContents.reload();
        }
      } catch {
        // ignore if page isn't ready
      }
    }
    this.onStateChange();
  }

  setFocusedChannel(channelId: string | null): void {
    if (channelId !== null && !this.panels.has(channelId)) return;
    this.focusedChannelId = channelId;
    this.applyZoomForMode();
    this.layout();
  }

  toggleChannelMute(channelId: string): void {
    const panel = this.panels.get(channelId);
    if (!panel) throw new Error(L`Live não encontrada`);
    panel.state.isMuted = !panel.state.isMuted;
    panel.view.webContents.setAudioMuted(panel.state.isMuted);
    this.onStateChange();
  }

  muteAllChannels(): void {
    for (const panel of this.panels.values()) {
      panel.state.isMuted = true;
      if (!panel.view.webContents.isDestroyed()) {
        panel.view.webContents.setAudioMuted(true);
      }
    }
    this.onStateChange();
  }

  reloadChannel(channelId: string): void {
    const panel = this.panels.get(channelId);
    if (!panel) throw new Error(L`Live não encontrada`);
    panel.view.webContents.reload();
  }

  togglePinChannel(channelId: string): void {
    const panel = this.panels.get(channelId);
    const canonicalId = panel?.state.channelId ?? channelId;
    const disc = this.discoveredChannels.find((c) => c.id === canonicalId);
    const platform = panel?.state.platform ?? disc?.platform;
    const slug = panel?.state.slug ?? disc?.slug;
    const name = panel?.state.name ?? disc?.name ?? slug;
    if (!platform || !slug) throw new Error(L`Canal não encontrado`);

    const alreadyPinned = this.livesConfig.pinnedChannels.some(
      (c) => buildLiveChannelId(c.platform, c.slug) === canonicalId,
    );
    this.setChannelPinned(platform, slug, name, !alreadyPinned);
    this.onStateChange();
  }

  layout(): void {
    const { width, height } = this.window.getContentBounds();
    const topOffset = TOP_BAR_HEIGHT + LIVES_TOOLBAR_HEIGHT;

    this.panelRects = this.active
      ? computeLivePanelRects({
          width,
          height,
          topOffset,
          bottomOffset: BOTTOM_BAR_HEIGHT,
          panelHeaderHeight: PANEL_HEADER_HEIGHT,
          channelIds: this.openOrder,
          layoutMode: this.livesConfig.layoutMode,
          focusedChannelId: this.focusedChannelId,
        })
      : [];

    const visibleRects = new Map(this.panelRects.map((rect) => [rect.channelId, rect]));
    for (const [id, panel] of this.panels) {
      const rect =
        !this.modalOpen && !this.catalogOpen && this.active
          ? visibleRects.get(id)
          : undefined;
      panel.displayed = rect !== undefined;
      if (rect) {
        panel.bounds = {
          x: rect.x,
          y: rect.y + rect.headerHeight,
          width: rect.width,
          height: Math.max(0, rect.height - rect.headerHeight),
        };
      }
      panel.view.setBounds(panel.bounds);
      panel.view.setVisible(panel.displayed);
    }
    this.syncLiveEcoRuntime();

    this.onStateChange();
  }

  private readonly syncLiveEcoRuntime = (): void => {
    const ecoEnabled = this.livesConfig.ecoMode ?? true;
    const windowVisible =
      !this.window.isDestroyed() && this.window.isVisible() && !this.window.isMinimized();

    for (const [id, panel] of this.panels) {
      const wc = panel.view.webContents;
      if (wc.isDestroyed()) continue;
      const blockedSet = ensureLiveEcoRequestHook(wc.session);
      const isFocusedFull = this.focusedChannelId === id;
      const shouldBlockBloat =
        ecoEnabled && !isFocusedFull && this.livesConfig.layoutMode !== 'grid';
      if (shouldBlockBloat) {
        blockedSet.add(wc.id);
      } else {
        blockedSet.delete(wc.id);
      }

      const shouldPauseCss = ecoEnabled && (!panel.displayed || !windowVisible) && !isFocusedFull;
      panel.pauseCssDesired = shouldPauseCss;
      if (shouldPauseCss) {
        if (panel.pauseCssKeys.size === 0 && !panel.pauseCssInserting) {
          panel.pauseCssInserting = true;
          const gen = panel.pauseCssGen;
          void wc
            .insertCSS(PAUSE_ANIMATIONS_CSS)
            .then((cssKey) => {
              if (panel.pauseCssGen !== gen) {
                if (!wc.isDestroyed()) void wc.removeInsertedCSS(cssKey).catch(() => {});
                return;
              }
              panel.pauseCssInserting = false;
              const stillHidden =
                !panel.displayed ||
                this.window.isDestroyed() ||
                !this.window.isVisible() ||
                this.window.isMinimized();
              if (panel.pauseCssDesired && stillHidden && this.focusedChannelId !== id && !wc.isDestroyed()) {
                panel.pauseCssKeys.add(cssKey);
              } else if (!wc.isDestroyed()) {
                void wc.removeInsertedCSS(cssKey).catch(() => {});
              }
            })
            .catch(() => {
              if (panel.pauseCssGen === gen) panel.pauseCssInserting = false;
            });
        }
      } else {
        panel.pauseCssGen += 1;
        panel.pauseCssInserting = false;
        if (panel.pauseCssKeys.size > 0) {
          const keys = [...panel.pauseCssKeys];
          panel.pauseCssKeys.clear();
          for (const cssKey of keys) {
            void wc.removeInsertedCSS(cssKey).catch(() => {});
          }
        }
      }

      try {
        wc.setBackgroundThrottling(false);
      } catch {
        // ignore if the webContents is not ready
      }
    }
  };

  dispose(): void {
    if (!this.window.isDestroyed()) {
      this.window.removeListener('minimize', this.syncLiveEcoRuntime);
      this.window.removeListener('restore', this.syncLiveEcoRuntime);
      this.window.removeListener('hide', this.syncLiveEcoRuntime);
      this.window.removeListener('show', this.syncLiveEcoRuntime);
    }
    if (this.playerPollTimer) {
      clearInterval(this.playerPollTimer);
      this.playerPollTimer = null;
    }
    this.authManager.dispose();
    for (const [id, panel] of [...this.panels]) {
      this.removePanel(id, panel);
    }
    this.openOrder.length = 0;
  }

  setSelectionStrategy(strategy: LiveSelectionStrategy): void {
    if (this.livesConfig.selectionStrategy === strategy) return;
    this.updateLivesConfig((prev) => ({ ...prev, selectionStrategy: strategy }));
  }

  setPlatformFilter(filter: LivePlatformFilter): void {
    if ((this.livesConfig.platformFilter ?? 'both') === filter) return;
    this.updateLivesConfig((prev) => ({ ...prev, platformFilter: filter }));
  }

  /**
   * Reads channel-points balances for authenticated platforms:
   * 1. Twitch: 1 fast read-only GQL batch (no hidden windows, also reads real
   *    cheapest reward cost and refreshes stale balances in ~200 ms).
   * 2. Remaining unread channels (Kick, or Twitch if GQL failed): hidden probe
   *    windows, capped per call.
   * Calls are serialized so a list refresh and a load never duplicate probes.
   */
  private probeMissingPoints(channels: LiveChannel[], targetProfileId?: string | null): Promise<number> {
    const profileId =
      targetProfileId !== undefined ? targetProfileId : this.resolveSessionProfileId();
    const profileKey = resolveLiveProfileKey(profileId);
    const run = async (): Promise<number> => {
      let auth = this.authByProfile[profileKey];
      if (!auth || (auth.twitch === 'unknown' && auth.kick === 'unknown')) {
        await this.refreshAuth().catch(() => ({ ...this.authStatus }));
        auth = this.authByProfile[profileKey] ?? { ...this.authStatus };
      }

      let read = 0;
      const twitchChannels =
        auth.twitch === 'authenticated'
          ? channels.filter((c) => c.platform === 'twitch')
          : [];
      if (twitchChannels.length > 0) {
        const twitchSession = getLivesSession(this.partitionForProfile(profileId));
        const readings = await fetchTwitchPointsBatch(
          twitchSession,
          twitchChannels.map((c) => c.slug),
        );
        let updatedAny = false;
        for (const ch of twitchChannels) {
          const r = readings.get(ch.slug.toLowerCase());
          if (!r) continue;
          if (typeof r.minRewardCost === 'number') {
            this.channelRewardMeta.set(ch.id, {
              minCost: r.minRewardCost,
              ...(r.minRewardTitle ? { title: r.minRewardTitle } : {}),
            });
            updatedAny = true;
          }
          if (typeof r.balance === 'number') {
            read += 1;
            this.recordChannelPoints(ch.id, r.balance, profileId);
            updatedAny = true;
          }
        }
        if (updatedAny) this.onStateChange();
      }

      const known = this.getPointsMapForProfile(profileId);
      const toProbe = channels
        .filter((c) => auth[c.platform] === 'authenticated' && typeof known[c.id] !== 'number')
        .slice(0, MAX_POINTS_PROBES_PER_LOAD);
      if (toProbe.length === 0) return read;
      this.pointsProbe = { done: 0, total: toProbe.length };
      this.onStateChange();
      try {
        for (const channel of toProbe) {
          if (typeof this.getPointsMapForProfile(profileId)[channel.id] !== 'number') {
            const points = await this.probeChannelPoints(channel, profileId);
            if (points !== null) {
              read += 1;
              this.recordChannelPoints(channel.id, points, profileId);
            }
          }
          this.pointsProbe = { done: (this.pointsProbe?.done ?? 0) + 1, total: toProbe.length };
          this.onStateChange();
        }
      } finally {
        this.pointsProbe = null;
        this.onStateChange();
      }
      return read;
    };
    const next = this.pointsProbeChain.then(run, run);
    this.pointsProbeChain = next.catch(() => 0);
    return next;
  }

  private recordChannelPoints(
    channelId: string,
    points: number,
    targetProfileId?: string | null,
  ): void {
    const profileId =
      targetProfileId !== undefined ? targetProfileId : this.resolveSessionProfileId();
    const profileKey = resolveLiveProfileKey(profileId);
    const currentMap = this.getPointsMapForProfile(profileId);
    if (
      currentMap[channelId] === points &&
      this.livesConfig.pointsByProfile?.[profileKey]?.[channelId] === points
    ) {
      return;
    }
    const defaultProfileId = this.getAppConfig().profiles[0]?.id ?? null;
    const isDefaultProfile = profileId === defaultProfileId;
    this.updateLivesConfig((prev) => {
      const nextByProfile = {
        ...(prev.pointsByProfile ?? {}),
        [profileKey]: {
          ...resolvePointsByChannelForProfile(prev, profileId, defaultProfileId),
          [channelId]: points,
        },
      };
      return {
        ...prev,
        pointsByProfile: nextByProfile,
        ...(isDefaultProfile
          ? { pointsByChannel: { ...(prev.pointsByChannel ?? {}), [channelId]: points } }
          : {}),
      };
    });
  }

  /**
   * Loads a channel page in a hidden window just to read its points balance.
   * Returns null when the widget never renders (login wall, channel without
   * points, platform markup changed) — the channel then ranks as unknown.
   */
  private async probeChannelPoints(
    channel: LiveChannel,
    targetProfileId?: string | null,
  ): Promise<number | null> {
    const profileId =
      targetProfileId !== undefined ? targetProfileId : this.resolveSessionProfileId();
    const session = getLivesSession(this.partitionForProfile(profileId));
    // Deliberately NOT eco-blocked: the points widget lives in the chat
    // column, and blocking chat requests can keep it from ever rendering.
    ensureLiveEcoRequestHook(session);
    const win = new BrowserWindow({
      show: false,
      width: 1280,
      height: 800,
      webPreferences: {
        session,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
      },
    });
    const { webContents } = win;
    const readBalance = async (): Promise<number | null> => {
      try {
        const value = await Promise.race([
          webContents.executeJavaScript(CHANNEL_POINTS_SCRIPTS[channel.platform]),
          new Promise<unknown>((resolve) => setTimeout(() => resolve(null), 3000)),
        ]);
        return typeof value === 'number' && Number.isFinite(value) && value >= 0
          ? Math.round(value)
          : null;
      } catch {
        return null;
      }
    };
    try {
      webContents.setUserAgent(getCleanChromeUserAgent(webContents.getUserAgent()));
      await Promise.race([
        win.loadURL(channel.url),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('probe timeout')), 15_000),
        ),
      ]);
      for (let attempt = 0; attempt < 8; attempt += 1) {
        if (webContents.isDestroyed()) return null;
        const points = await readBalance();
        if (points !== null) return points;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      return null;
    } catch {
      return null;
    } finally {
      if (!win.isDestroyed()) win.close();
    }
  }

  private async scrapeChannelPoints(panel: LivePanel): Promise<void> {
    const wc = panel.view.webContents;
    if (wc.isDestroyed() || panel.state.isCrashed) return;
    const now = Date.now();
    if (panel.lastPointsScrapeAt && now - panel.lastPointsScrapeAt < POINTS_SCRAPE_INTERVAL_MS) return;
    panel.lastPointsScrapeAt = now;
    try {
      const value = await Promise.race([
        wc.executeJavaScript(CHANNEL_POINTS_SCRIPTS[panel.state.platform]),
        new Promise<unknown>((resolve) => setTimeout(() => resolve(null), 3000)),
      ]);
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        this.recordChannelPoints(panel.state.channelId, Math.round(value), panel.state.profileId);
      }
    } catch {
      // Transient navigation errors: keep the last known balance.
    }
  }

  private async pollPlayerStatuses(): Promise<void> {
    if (this.panels.size === 0) return;
    let changed = false;
    await Promise.all(
      [...this.panels.values()].map(async (panel) => {
        const wc = panel.view.webContents;
        if (wc.isDestroyed() || panel.state.isCrashed) return;
        try {
          const status = (await Promise.race([
            wc.executeJavaScript(`(() => {
              const videos = [...document.querySelectorAll('video')];
              const active = videos.find(v => v.readyState >= 2 && v.videoWidth > 0) || videos[0];
              if (!active) return 'unknown';
              if (active.paused) return 'paused';
              if (active.muted || active.volume === 0) return 'player-muted';
              return 'playing';
            })()`),
            new Promise<LivePlayerStatus>((resolve) => setTimeout(() => resolve(panel.state.playerStatus), 1500)),
          ])) as LivePlayerStatus;
          if (status !== panel.state.playerStatus) {
            panel.state.playerStatus = status;
            changed = true;
          }
        } catch {
          // ignore transient navigation errors
        }
        await this.scrapeChannelPoints(panel);
      }),
    );
    if (changed) this.onStateChange();
  }

  private setChannelPinned(
    platform: LivePlatform,
    slug: string,
    name: string | undefined,
    pinned: boolean,
  ): void {
    const id = buildLiveChannelId(platform, slug);
    this.updateLivesConfig((prev) => {
      const filtered = prev.pinnedChannels.filter(
        (c) => buildLiveChannelId(c.platform, c.slug) !== id,
      );
      if (pinned) {
        filtered.push({ platform, slug, name: name?.trim() || slug });
      }
      return { ...prev, pinnedChannels: filtered };
    });
    for (const openPanel of this.panels.values()) {
      if (openPanel.state.channelId === id) {
        openPanel.state.pinned = pinned;
      }
    }
    this.syncPinnedToDiscovered();
  }

  private hasAnyOpenPanelForChannel(channelId: string): boolean {
    for (const panel of this.panels.values()) {
      if (panel.state.channelId === channelId) return true;
    }
    return false;
  }

  private syncPinnedToDiscovered(): void {
    const pinned = this.livesConfig.pinnedChannels;
    const pinnedIds = new Set(pinned.map((c) => buildLiveChannelId(c.platform, c.slug)));
    const byId = new Map<string, LiveChannel>();
    for (const ch of this.discoveredChannels) {
      if (
        ch.source === 'manual' &&
        !pinnedIds.has(ch.id) &&
        !this.hasAnyOpenPanelForChannel(ch.id)
      ) {
        continue;
      }
      byId.set(ch.id, { ...ch, pinned: pinnedIds.has(ch.id) });
    }
    for (const pin of pinned) {
      const id = buildLiveChannelId(pin.platform, pin.slug);
      if (!byId.has(id)) {
        byId.set(id, {
          id,
          platform: pin.platform,
          slug: pin.slug,
          name: pin.name?.trim() || pin.slug,
          url: buildLiveChannelUrl(pin.platform, pin.slug),
          gameIds: ['manual'],
          live: null,
          pinned: true,
          source: 'manual',
          updatedAt: Date.now(),
        });
      }
    }
    this.discoveredChannels = [...byId.values()];
  }

  /**
   * Chromium shares zoomFactor across WebContents in the same session + origin,
   * so keep one consistent zoom across live tiles based on focus/layout mode.
   */
  private currentTargetZoom(): number {
    if (this.focusedChannelId !== null) return FULL_ZOOM;
    return this.livesConfig.layoutMode === 'mini' ? MINI_ZOOM : FULL_ZOOM;
  }

  async trimMemory(): Promise<number> {
    const partitions = new Set<string>([
      LIVES_PARTITION,
      this.currentPartition(),
      ...this.getAppConfig().profiles.map((p) => p.partition),
    ]);
    await Promise.all(
      [...partitions].map(async (partition) => {
        const liveSession = getLivesSession(partition);
        await liveSession.clearCache().catch(() => {});
        await liveSession.clearCodeCaches({}).catch(() => {});
      }),
    );
    return partitions.size;
  }

  private async syncCompactCss(panel: LivePanel): Promise<void> {
    const wc = panel.view.webContents;
    if (wc.isDestroyed()) return;
    const shouldBeCompact =
      this.focusedChannelId !== panel.state.panelKey &&
      this.livesConfig.layoutMode !== 'grid';
    if (shouldBeCompact && !panel.compactCssKey) {
      try {
        panel.compactCssKey = await wc.insertCSS(COMPACT_LIVE_CSS);
      } catch {
        // ignore if frame not ready yet
      }
    } else if (!shouldBeCompact && panel.compactCssKey) {
      const key = panel.compactCssKey;
      panel.compactCssKey = undefined;
      await wc.removeInsertedCSS(key).catch(() => {});
    }
  }

  private applyZoomForMode(): void {
    const zoom = this.currentTargetZoom();
    for (const panel of this.panels.values()) {
      if (panel.view.webContents.isDestroyed()) continue;
      panel.view.webContents.setZoomFactor(zoom);
      panel.state.zoomFactor = zoom;
      void this.syncCompactCss(panel);
    }
  }

  private openChannelInternal(channel: LiveChannel, targetProfileId?: string | null): boolean {
    const profileId =
      targetProfileId !== undefined ? targetProfileId : this.resolveSessionProfileId();
    const panelKey = buildLivePanelKey(channel.id, profileId);
    if (this.panels.has(panelKey)) {
      return false;
    }

    if (this.openOrder.length >= MAX_TOTAL_OPEN_LIVE_STREAMS) {
      // Evict the oldest unpinned stream, or oldest overall
      const evictId =
        this.openOrder.find((id) => !this.panels.get(id)?.state.pinned) ??
        this.openOrder[0];
      if (evictId) {
        const old = this.panels.get(evictId);
        if (old) this.removePanel(evictId, old);
        const idx = this.openOrder.indexOf(evictId);
        if (idx !== -1) this.openOrder.splice(idx, 1);
      }
    }

    const activePartition = this.partitionForProfile(profileId);
    const liveSession = getLivesSession(activePartition);
    const blockedSet = ensureLiveEcoRequestHook(liveSession);
    const view = new WebContentsView({
      webPreferences: {
        session: liveSession,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
      },
    });
    const { webContents } = view;
    if ((this.livesConfig.ecoMode ?? true) && this.livesConfig.layoutMode !== 'grid') {
      blockedSet.add(webContents.id);
    }
    this.hibernatedChannels = this.hibernatedChannels.filter(
      (entry) => !(entry.channel.id === channel.id && entry.profileId === profileId),
    );
    webContents.setUserAgent(getCleanChromeUserAgent(webContents.getUserAgent()));

    const initialMuted = this.livesConfig.muteByDefault;
    const initialZoom = this.currentTargetZoom();

    const state: LivePanelRuntimeState = {
      panelKey,
      profileId,
      channelId: channel.id,
      platform: channel.platform,
      slug: channel.slug,
      name: channel.name,
      url: channel.url,
      title: channel.name,
      gameIds: [...channel.gameIds],
      isLoading: true,
      isCrashed: false,
      errorText: null,
      isMuted: initialMuted,
      playerStatus: 'unknown',
      zoomFactor: initialZoom,
      hasPopup: false,
      pinned: channel.pinned,
    };

    const panel: LivePanel = {
      view,
      state,
      bounds: { x: 0, y: 0, width: 640, height: 380 },
      displayed: false,
      pauseCssKeys: new Set(),
      pauseCssDesired: false,
      pauseCssInserting: false,
      pauseCssGen: 0,
    };

    const update = (changes: Partial<LivePanelRuntimeState>) => {
      if (this.panels.get(panelKey) !== panel) return;
      Object.assign(state, changes);
      this.onStateChange();
    };

    view.setVisible(false);
    view.setBounds(panel.bounds);
    this.window.contentView.addChildView(view);
    this.panels.set(panelKey, panel);
    this.openOrder.push(panelKey);

    // CRITICAL: Mute at Electron WebContents level so Twitch/Kick player stays unmuted internally!
    webContents.setAudioMuted(initialMuted);
    webContents.setZoomFactor(initialZoom);

    restrictWebNavigation(webContents);
    this.popups.watch(`live:${panelKey}`, webContents, activePartition, (hasPopup) =>
      update({ hasPopup }),
    );

    // Refresh platform auth if the user signs in directly inside a live channel view.
    webContents.on('did-navigate', () => {
      const pKey = resolveLiveProfileKey(profileId);
      if (this.authByProfile[pKey]?.[channel.platform] !== 'authenticated') {
        void this.refreshAuth();
      }
    });

    webContents.on('did-start-loading', () => update({ isLoading: true, errorText: null }));
    let appliedInitialQuality = false;
    webContents.on('dom-ready', () => {
      panel.compactCssKey = undefined;
      panel.pauseCssGen += 1;
      panel.pauseCssKeys.clear();
      panel.pauseCssInserting = false;
      void this.syncCompactCss(panel);
      this.syncLiveEcoRuntime();
      if (
        channel.platform === 'twitch' &&
        !appliedInitialQuality &&
        !webContents.isDestroyed()
      ) {
        appliedInitialQuality = true;
        const enforceLowQuality = this.livesConfig.lowQualityTwitch ?? true;
        void webContents
          .executeJavaScript(
            `(() => {
              let changed = false;
              if (${enforceLowQuality ? 'true' : 'false'}) {
                if (localStorage.getItem('video-quality') !== '{"default":"160p30"}') {
                  localStorage.setItem('video-quality', '{"default":"160p30"}');
                  changed = true;
                }
              }
              if (localStorage.getItem('video-muted') !== '{"default":false}') {
                localStorage.setItem('video-muted', '{"default":false}');
                changed = true;
              }
              const vol = Number(localStorage.getItem('volume'));
              if (!Number.isFinite(vol) || vol <= 0) {
                localStorage.setItem('volume', '0.5');
                changed = true;
              }
              return changed;
            })()`,
          )
          .then((needsReload) => {
            if (needsReload && !webContents.isDestroyed()) {
              webContents.reload();
            }
          })
          .catch(() => {});
      } else if (
        channel.platform === 'kick' &&
        (this.livesConfig.lowQualityTwitch ?? true) &&
        !appliedInitialQuality &&
        !webContents.isDestroyed()
      ) {
        appliedInitialQuality = true;
        void webContents
          .executeJavaScript(
            `(() => {
              let changed = false;
              if (sessionStorage.getItem('stream_quality') !== '160') {
                sessionStorage.setItem('stream_quality', '160');
                changed = true;
              }
              if (localStorage.getItem('stream_quality') !== '160') {
                localStorage.setItem('stream_quality', '160');
                changed = true;
              }
              return changed;
            })()`,
          )
          .then((needsReload) => {
            if (needsReload && !webContents.isDestroyed()) {
              webContents.reload();
            }
          })
          .catch(() => {});
      }
    });
    webContents.on('did-stop-loading', () => {
      update({ isLoading: false });
      const targetZoom = this.currentTargetZoom();
      if (!webContents.isDestroyed() && webContents.getZoomFactor() !== targetZoom) {
        webContents.setZoomFactor(targetZoom);
        state.zoomFactor = targetZoom;
      }
      void this.syncCompactCss(panel);
      setTimeout(() => {
        void this.pollPlayerStatuses();
      }, 2500);
    });
    webContents.on('did-fail-load', (_event, code, description, _url, isMainFrame) => {
      if (isMainFrame && code !== -3) update({ isLoading: false, errorText: description });
    });
    webContents.on('page-title-updated', (_event, title) => update({ title }));
    webContents.on('did-navigate', (_event, url) => {
      update({ url, isCrashed: false });
      const targetZoom = this.currentTargetZoom();
      if (!webContents.isDestroyed()) webContents.setZoomFactor(targetZoom);
    });
    webContents.on('render-process-gone', (_event, details) => {
      update({ isCrashed: true, isLoading: false, errorText: details.reason });
    });
    webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown' || this.modalOpen) return;
      if (
        input.key === 'Escape' &&
        !input.control &&
        !input.meta &&
        !input.alt &&
        !input.shift &&
        this.focusedChannelId !== null
      ) {
        event.preventDefault();
        this.setFocusedChannel(null);
        return;
      }
      if (this.onTabShortcut?.(input)) event.preventDefault();
    });

    void webContents.loadURL(channel.url).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ERR_ABORTED' && !state.isCrashed && state.errorText === null) {
        update({ isLoading: false, errorText: error.message });
      }
    });

    return true;
  }

  private removePanel(channelId: string, panel: LivePanel): void {
    this.panels.delete(channelId);
    this.popups.closePopup(`live:${channelId}`);
    if (!this.window.isDestroyed()) {
      this.window.contentView.removeChildView(panel.view);
    }
    if (!panel.view.webContents.isDestroyed()) {
      liveEcoBlockedWebContentsBySession.get(panel.view.webContents.session)?.delete(
        panel.view.webContents.id,
      );
      panel.view.webContents.close();
    }
  }
}
