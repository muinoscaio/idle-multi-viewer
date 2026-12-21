export type ActiveSection = 'games' | 'lives' | 'catalog';

/** Tabs people can switch off in Settings. */
export type OptionalTab = Exclude<ActiveSection, 'games'>;

export const OPTIONAL_TABS: readonly OptionalTab[] = ['catalog', 'lives'];

export type LivePlatform = 'twitch' | 'kick';

/** How "Carregar Lives Online" picks which streams to open. */
export type LiveSelectionStrategy = 'fair' | 'most-points' | 'nearest-redeem';

export const LIVE_SELECTION_STRATEGIES: readonly LiveSelectionStrategy[] = [
  'fair',
  'most-points',
  'nearest-redeem',
];

export function isLiveSelectionStrategy(value: unknown): value is LiveSelectionStrategy {
  return value === 'fair' || value === 'most-points' || value === 'nearest-redeem';
}

/** Which platforms "Carregar Lives Online" may open streams from. */
export type LivePlatformFilter = 'both' | LivePlatform;

export function isLivePlatformFilter(value: unknown): value is LivePlatformFilter {
  return value === 'both' || value === 'twitch' || value === 'kick';
}

export function filterLiveChannelsByPlatform(
  channels: readonly LiveChannel[],
  filter: LivePlatformFilter,
): LiveChannel[] {
  if (filter === 'both') return [...channels];
  return channels.filter((channel) => channel.platform === filter);
}

/** Channel-points balance that counts as "ready to redeem" per platform. */
export const DEFAULT_REDEEM_THRESHOLDS: Record<LivePlatform, number> = { twitch: 300, kick: 200 };

export type LiveLayoutMode = 'hidden' | 'mini' | 'grid';

export type LivePlayerStatus = 'playing' | 'player-muted' | 'paused' | 'unknown';

export type LiveAuthStatus = 'authenticated' | 'anonymous' | 'unknown';

export const LIVES_PARTITION = 'persist:lives';
export const LIVES_ISOLATED_PROFILE_KEY = '__isolated__';

export const MAX_OPEN_LIVE_STREAMS = 12;
/** Hard cap across all profiles farming simultaneously (e.g. 4 accounts × 6 lives). */
export const MAX_TOTAL_OPEN_LIVE_STREAMS = 24;
export const DEFAULT_MAX_OPEN_LIVE_STREAMS = 6;

export interface PinnedLiveChannel {
  platform: LivePlatform;
  slug: string;
  name?: string;
}

export interface LivesConfig {
  layoutMode: LiveLayoutMode;
  muteByDefault: boolean;
  lowQualityTwitch?: boolean;
  /** Eco mode for live streams: blocks chat WS/emotes/avatars while keeping drops/video alive. */
  ecoMode?: boolean;
  maxOpenStreams: number;
  /** Profile ID whose Electron partition is shared by Lives (`null` = isolated `persist:lives`). */
  sessionProfileId?: string | null;
  /** Per-profile game IDs selected for loading online lives (key = profileId or '__isolated__'; omitted = all supported games). */
  enabledGamesByProfile?: Record<string, string[]>;
  pinnedChannels: PinnedLiveChannel[];
  /** Which streams "Carregar Lives Online" prioritizes (points strategies use channels' balances). */
  selectionStrategy?: LiveSelectionStrategy;
  /** Points balance per platform that counts as redeem-ready for the nearest-redeem strategy. */
  redeemThresholds?: Record<LivePlatform, number>;
  /** Last known channel-points balance per channel id (`platform:slug`), legacy/default profile. */
  pointsByChannel?: Record<string, number>;
  /** Per-profile channel-points balances (`profileKey -> channelId -> points`). */
  pointsByProfile?: Record<string, Record<string, number>>;
  /** Version of the stored balances; older Twitch values are discarded. */
  pointsSchema?: number;
  /** Restrict loading to one platform; omitted means both. */
  platformFilter?: LivePlatformFilter;
}

export interface LiveChannel {
  id: string;
  platform: LivePlatform;
  slug: string;
  name: string;
  url: string;
  gameIds: string[];
  live: boolean | null;
  viewers?: number;
  /** Last known platform channel-points balance for this channel, when read from an open panel. */
  points?: number;
  /** Cheapest active/in-stock channel reward cost when read from the platform (read-only). */
  minRewardCost?: number;
  /** Title of the cheapest active/in-stock channel reward when read from the platform. */
  minRewardTitle?: string;
  rewardsReady?: boolean;
  pinned: boolean;
  source: 'auto' | 'manual';
  updatedAt: number;
}

export interface LiveSourceDiagnostic {
  gameId: string;
  gameName: string;
  status: 'ok' | 'auth-required' | 'waiting-game' | 'error';
  liveCount: number;
  totalCount: number;
  message?: string;
}

export interface LivePanelRect {
  channelId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  headerHeight: number;
}

export interface LivePanelRuntimeState {
  /** Unique panel instance key (`profileKey::channelId`) supporting simultaneous multi-account streams. */
  panelKey: string;
  /** Profile ID whose Twitch/Kick session owns this stream (`null` = isolated `persist:lives`). */
  profileId: string | null;
  channelId: string;
  platform: LivePlatform;
  slug: string;
  name: string;
  url: string;
  title: string;
  gameIds: string[];
  isLoading: boolean;
  isCrashed: boolean;
  errorText: string | null;
  isMuted: boolean;
  playerStatus: LivePlayerStatus;
  zoomFactor: number;
  hasPopup: boolean;
  pinned: boolean;
}

export interface ParsedPartnerLiveEntry {
  platform: LivePlatform;
  slug: string;
  name: string;
  url: string;
  gameId: string;
  live: boolean | null;
  viewers?: number;
  rewardsReady?: boolean;
}

/**
 * Parses the JSON body returned by Poke Away's `GET /api/streaming/partners`.
 */
export function parsePokeAwayPartnersPayload(payload: string): ParsedPartnerLiveEntry[] {
  try {
    const parsed = JSON.parse(payload) as { partners?: unknown };
    if (!Array.isArray(parsed?.partners)) return [];
    const entries: ParsedPartnerLiveEntry[] = [];
    for (const raw of parsed.partners) {
      if (!raw || typeof raw !== 'object') continue;
      const rec = raw as Record<string, unknown>;
      const provider =
        rec.provider === 'twitch' || rec.provider === 'kick' ? rec.provider : null;
      if (!provider) continue;
      const channelUrl = typeof rec.channelUrl === 'string' ? rec.channelUrl.trim() : '';
      const parsedChannel = parseLiveChannelInput(channelUrl, provider);
      if (!parsedChannel || parsedChannel.platform !== provider) continue;
      const name =
        typeof rec.displayName === 'string' && rec.displayName.trim()
          ? rec.displayName.trim()
          : parsedChannel.slug;
      const status = typeof rec.status === 'string' ? rec.status.toLowerCase() : '';
      entries.push({
        platform: parsedChannel.platform,
        slug: parsedChannel.slug,
        name,
        url: parsedChannel.url,
        gameId: 'pokeaway',
        live: status === 'online' ? true : status === 'offline' ? false : null,
        viewers: typeof rec.viewers === 'number' ? rec.viewers : undefined,
        rewardsReady: true,
      });
    }
    return entries;
  } catch {
    return [];
  }
}

/**
 * Parses the JSON body PokeAFK answers to its own `POST /api/auth/live/links`.
 * Only the partner list is read; the player's linked accounts in the same body are ignored.
 */
export function parsePokeAfkPartnersPayload(payload: string): ParsedPartnerLiveEntry[] {
  try {
    const parsed = JSON.parse(payload) as { open?: unknown; partners?: unknown } | null;
    // The game hides its partners while the stream bonus is closed.
    if (parsed?.open !== true || !Array.isArray(parsed.partners)) return [];
    const entries: ParsedPartnerLiveEntry[] = [];
    for (const raw of parsed.partners) {
      if (!raw || typeof raw !== 'object') continue;
      const rec = raw as Record<string, unknown>;
      const platform = rec.platform === 'twitch' || rec.platform === 'kick' ? rec.platform : null;
      if (!platform || typeof rec.login !== 'string') continue;
      const channel = parseLiveChannelInput(rec.login, platform);
      if (!channel || channel.platform !== platform) continue;
      entries.push({
        platform,
        slug: channel.slug,
        name: rec.login.trim(),
        url: channel.url,
        gameId: 'pokeafk',
        live: rec.live === true,
        viewers: typeof rec.viewers === 'number' ? rec.viewers : undefined,
        rewardsReady: true,
      });
    }
    return entries;
  } catch {
    return [];
  }
}

/**
 * Parses the payload returned by MisterFC's `acao('live.state')`.
 */
export function parseMisterFcLiveState(data: unknown): {
  enabled: boolean;
  entries: ParsedPartnerLiveEntry[];
} {
  if (!data || typeof data !== 'object') {
    return { enabled: false, entries: [] };
  }
  const rec = data as Record<string, unknown>;
  const enabled = Boolean(rec.ligado);
  const rawList = Array.isArray(rec.parceiros) ? rec.parceiros : [];
  const entries: ParsedPartnerLiveEntry[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    const login = typeof p.login === 'string' ? p.login.trim() : '';
    if (!login) continue;
    const parsedChannel = parseLiveChannelInput(login, 'twitch');
    if (!parsedChannel) continue;
    const name =
      typeof p.nome === 'string' && p.nome.trim() ? p.nome.trim() : parsedChannel.slug;
    entries.push({
      platform: 'twitch',
      slug: parsedChannel.slug,
      name,
      url: parsedChannel.url,
      gameId: 'misterfc',
      live: Boolean(p.aoVivo),
      viewers: typeof p.espectadores === 'number' ? p.espectadores : undefined,
      rewardsReady: true,
    });
  }
  return { enabled, entries };
}

export const GAMES_WITH_LIVE_DISCOVERY = new Set([
  'pokeidle',
  'farmricochet',
  'uoidle',
  'pokeaway',
  'pokeafk',
  'misterfc',
  'mineidle',
]);

export function resolveLiveProfileKey(profileId: string | null | undefined): string {
  if (typeof profileId === 'string' && profileId.trim().length > 0) {
    return profileId.trim();
  }
  return LIVES_ISOLATED_PROFILE_KEY;
}

export function getSupportedLiveGameIds(
  games: ReadonlyArray<{ id: string }>,
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const game of games) {
    if (GAMES_WITH_LIVE_DISCOVERY.has(game.id) && !seen.has(game.id)) {
      seen.add(game.id);
      result.push(game.id);
    }
  }
  return result;
}

export function resolveEnabledLiveGameIds(
  enabledGamesByProfile: Record<string, string[]> | undefined,
  profileId: string | null | undefined,
  supportedGameIds: readonly string[],
): string[] {
  const key = resolveLiveProfileKey(profileId);
  if (!enabledGamesByProfile || !Object.prototype.hasOwnProperty.call(enabledGamesByProfile, key)) {
    return [...supportedGameIds];
  }
  const saved = enabledGamesByProfile[key];
  if (!Array.isArray(saved)) return [...supportedGameIds];
  const allowed = new Set(supportedGameIds);
  const seen = new Set<string>();
  const resolved: string[] = [];
  for (const rawId of saved) {
    if (typeof rawId === 'string' && allowed.has(rawId) && !seen.has(rawId)) {
      seen.add(rawId);
      resolved.push(rawId);
    }
  }
  return resolved;
}

export function filterLiveChannelsByEnabledGames(
  channels: readonly LiveChannel[],
  enabledGameIds: readonly string[],
): LiveChannel[] {
  if (enabledGameIds.length === 0) return [];
  const allowed = new Set(enabledGameIds);
  return channels.filter((ch) => ch.gameIds.some((gid) => allowed.has(gid)));
}

const RESERVED_LIVE_SLUGS = new Set([
  'login',
  'signup',
  'register',
  'oauth',
  'oauth2',
  'authorize',
  'auth',
  'api',
  'settings',
  'directory',
  'browse',
  'following',
  'downloads',
  'videos',
  'clips',
  'p',
  'u',
  'jobs',
  'turbo',
  'terms',
  'privacy',
  'help',
  'categories',
  'search',
  'subscriptions',
  'inventory',
  'drops',
  'wallet',
  'dashboard',
  'popout',
  'embed',
  'moderator',
  'transactions',
]);

/**
 * Strictly detects direct Twitch/Kick channel URLs safe to redirect from game
 * windows into the Lives tab. Explicitly ignores OAuth (`id.twitch.tv`,
 * `id.kick.com`), login/settings pages, VODs, clips, and multi-segment URLs.
 */
export function parseInterceptableLiveChannelUrl(
  rawUrl: string,
): { platform: LivePlatform; slug: string; url: string } | null {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl.trim())) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    let platform: LivePlatform | null = null;
    if (host === 'twitch.tv' || host === 'm.twitch.tv') {
      platform = 'twitch';
    } else if (host === 'kick.com') {
      platform = 'kick';
    }
    if (!platform) return null;

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length !== 1) return null;
    const slug = segments[0].trim();
    if (!/^[a-zA-Z0-9_-]{2,40}$/.test(slug)) return null;
    if (RESERVED_LIVE_SLUGS.has(slug.toLowerCase())) return null;

    return {
      platform,
      slug,
      url: buildLiveChannelUrl(platform, slug),
    };
  } catch {
    return null;
  }
}

export interface LivesSnapshot {
  layoutMode: LiveLayoutMode;
  muteByDefault: boolean;
  lowQualityTwitch: boolean;
  ecoMode: boolean;
  hibernatedCount: number;
  maxOpenStreams: number;
  selectionStrategy: LiveSelectionStrategy;
  redeemThresholds: Record<LivePlatform, number>;
  platformFilter: LivePlatformFilter;
  sessionProfileId: string | null;
  /** Game IDs with live discovery that exist in the user's hub. */
  supportedGameIds: string[];
  /** Effective game IDs selected to load online lives for the active session profile. */
  enabledGameIds: string[];
  auth: Record<LivePlatform, LiveAuthStatus>;
  /** Auth status per profile key (`profileId` or `__isolated__`) for multi-account live farming. */
  authByProfile: Record<string, Record<LivePlatform, LiveAuthStatus>>;
  /** Number of currently open streams per profile key. */
  openCountByProfile: Record<string, number>;
  isDiscovering: boolean;
  /** Background channel-points probe progress, null when idle. */
  pointsProbe?: { done: number; total: number } | null;
  lastDiscoveredAt: number | null;
  discoveredChannels: LiveChannel[];
  sources: LiveSourceDiagnostic[];
  openChannelIds: string[];
  focusedChannelId: string | null;
  catalogOpen: boolean;
  toolbarHeight: number;
  panelRects: LivePanelRect[];
  panels: Record<string, LivePanelRuntimeState>;
  lastNotification?: { id: number; message: string; kind: 'info' | 'error' } | null;
}

export interface LoadOnlineLivesResult {
  openedCount: number;
  liveFoundCount: number;
  authPrompted: LivePlatform[];
  message: string;
}

export function buildLiveChannelId(platform: LivePlatform, slug: string): string {
  return `${platform}:${slug.trim().toLowerCase()}`;
}

export function buildLivePanelKey(channelId: string, profileId: string | null | undefined): string {
  return `${resolveLiveProfileKey(profileId)}::${channelId}`;
}

export function parseLivePanelKey(
  panelKey: string,
): { profileKey: string; channelId: string } | null {
  const sep = panelKey.indexOf('::');
  if (sep <= 0) return null;
  const profileKey = panelKey.slice(0, sep);
  const channelId = panelKey.slice(sep + 2);
  if (!channelId) return null;
  return { profileKey, channelId };
}

export function resolvePointsByChannelForProfile(
  lives: Pick<LivesConfig, 'pointsByChannel' | 'pointsByProfile' | 'sessionProfileId'>,
  profileId: string | null | undefined,
  defaultProfileId?: string | null,
): Record<string, number> {
  const key = resolveLiveProfileKey(profileId);
  const scoped = lives.pointsByProfile?.[key];
  if (scoped) return scoped;
  const fallbackKey = resolveLiveProfileKey(
    defaultProfileId !== undefined ? defaultProfileId : (lives.sessionProfileId ?? 'profile-1'),
  );
  if (key === fallbackKey && lives.pointsByChannel) {
    return lives.pointsByChannel;
  }
  return {};
}

export function buildLiveChannelUrl(platform: LivePlatform, slug: string): string {
  const clean = encodeURIComponent(slug.trim());
  return platform === 'twitch'
    ? `https://www.twitch.tv/${clean}`
    : `https://kick.com/${clean}`;
}

export function parseLiveChannelInput(
  rawInput: string,
  fallbackPlatform: LivePlatform = 'twitch',
): { platform: LivePlatform; slug: string; url: string } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const maybeUrl = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(?:www\.)?(?:twitch\.tv|kick\.com)\//i.test(trimmed)
      ? `https://${trimmed}`
      : null;

  if (maybeUrl) {
    try {
      const parsed = new URL(maybeUrl);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      const segments = parsed.pathname.split('/').filter(Boolean);
      const slug = segments[0]?.trim();
      if (!slug || !/^[a-zA-Z0-9_-]{2,40}$/.test(slug)) return null;
      if (host === 'twitch.tv' || host === 'm.twitch.tv') {
        return { platform: 'twitch', slug, url: buildLiveChannelUrl('twitch', slug) };
      }
      if (host === 'kick.com') {
        return { platform: 'kick', slug, url: buildLiveChannelUrl('kick', slug) };
      }
      return null;
    } catch {
      return null;
    }
  }

  const cleanSlug = trimmed.replace(/^@/, '');
  if (!/^[a-zA-Z0-9_-]{2,40}$/.test(cleanSlug)) return null;
  return {
    platform: fallbackPlatform,
    slug: cleanSlug,
    url: buildLiveChannelUrl(fallbackPlatform, cleanSlug),
  };
}

/**
 * Selects up to `maxOpen` live channels balancing across platforms (Twitch & Kick)
 * and games so high-viewer channels on one platform never starve the other.
 * When at least one live platform is already authenticated, prioritizes
 * authenticated platforms first.
 */
export interface LiveSelectionOptions {
  strategy?: LiveSelectionStrategy;
  pointsByChannel?: Record<string, number>;
  redeemThresholds?: Partial<Record<LivePlatform, number>>;
}

function knownPoints(
  channel: LiveChannel,
  pointsByChannel: Record<string, number> | undefined,
): number | undefined {
  const value = pointsByChannel?.[channel.id] ?? channel.points;
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

/**
 * Orders live candidates by channel-points balance. Channels whose balance was
 * never read keep their discovery order at the end, so an unread channel never
 * jumps ahead of a measured one.
 */
export function rankLiveChannelsByPoints(
  candidates: readonly LiveChannel[],
  pointsByChannel: Record<string, number> | undefined,
  strategy: Exclude<LiveSelectionStrategy, 'fair'>,
  redeemThresholds?: Partial<Record<LivePlatform, number>>,
): LiveChannel[] {
  const thresholds = { ...DEFAULT_REDEEM_THRESHOLDS, ...redeemThresholds };
  return candidates
    .map((channel, index) => ({ channel, index, points: knownPoints(channel, pointsByChannel) }))
    .sort((a, b) => {
      if (strategy === 'most-points') {
        const byPoints = (b.points ?? -1) - (a.points ?? -1);
        return byPoints !== 0 ? byPoints : a.index - b.index;
      }
      const distance = (entry: { channel: LiveChannel; points: number | undefined }): number => {
        if (entry.points === undefined) return Number.POSITIVE_INFINITY;
        const target =
          typeof entry.channel.minRewardCost === 'number' &&
          Number.isFinite(entry.channel.minRewardCost) &&
          entry.channel.minRewardCost > 0
            ? entry.channel.minRewardCost
            : thresholds[entry.channel.platform];
        return Math.max(0, target - entry.points);
      };
      const byDistance = distance(a) - distance(b);
      if (byDistance !== 0) return byDistance;
      const byPoints = (b.points ?? -1) - (a.points ?? -1);
      return byPoints !== 0 ? byPoints : a.index - b.index;
    })
    .map((entry) => entry.channel);
}

export function selectTargetLiveChannels(
  liveCandidates: readonly LiveChannel[],
  auth: Record<LivePlatform, LiveAuthStatus>,
  maxOpen: number,
  options?: LiveSelectionOptions,
): { selected: LiveChannel[]; skippedUnauthenticatedPlatforms: LivePlatform[] } {
  const limit = Math.max(1, maxOpen);
  if (liveCandidates.length === 0) {
    return { selected: [], skippedUnauthenticatedPlatforms: [] };
  }

  const byPlatform: Record<LivePlatform, LiveChannel[]> = {
    twitch: liveCandidates.filter((c) => c.platform === 'twitch'),
    kick: liveCandidates.filter((c) => c.platform === 'kick'),
  };

  const platformsWithLives = (['twitch', 'kick'] as const).filter(
    (p) => byPlatform[p].length > 0,
  );
  const authedPlatforms = platformsWithLives.filter((p) => auth[p] === 'authenticated');
  const unauthedPlatforms = platformsWithLives.filter((p) => auth[p] !== 'authenticated');

  // If the user already authenticated at least one platform that has live streams,
  // fill exclusively from authenticated platforms first (avoiding unwanted login popups
  // for a platform the user hasn't connected).
  const activePlatforms = authedPlatforms.length > 0 ? authedPlatforms : platformsWithLives;
  const skippedUnauthenticatedPlatforms =
    authedPlatforms.length > 0 ? unauthedPlatforms : [];

  if (options?.strategy === 'most-points' || options?.strategy === 'nearest-redeem') {
    const ranked = rankLiveChannelsByPoints(
      liveCandidates.filter((c) => activePlatforms.includes(c.platform)),
      options.pointsByChannel,
      options.strategy,
      options.redeemThresholds,
    );
    return { selected: ranked.slice(0, limit), skippedUnauthenticatedPlatforms };
  }

  const selected: LiveChannel[] = [];
  const seen = new Set<string>();

  const tryPush = (ch: LiveChannel): boolean => {
    if (selected.length >= limit || seen.has(ch.id)) return false;
    seen.add(ch.id);
    selected.push(ch);
    return true;
  };

  // Build round-robin buckets per (game, platform) so every game AND both platforms
  // (Twitch & Kick) receive fair coverage before any single game or platform takes extra slots.
  const buckets: LiveChannel[][] = [];
  const bucketByKey = new Map<string, LiveChannel[]>();

  // Discover distinct games in appearance order while interleaving platforms per game.
  const seenGames: string[] = [];
  for (const ch of liveCandidates) {
    if (!activePlatforms.includes(ch.platform)) continue;
    const gids = ch.gameIds.length > 0 ? ch.gameIds : ['other'];
    for (const g of gids) {
      if (!seenGames.includes(g)) seenGames.push(g);
    }
  }

  for (const gameId of seenGames) {
    for (const platform of activePlatforms) {
      const key = `${gameId}:${platform}`;
      const list = byPlatform[platform].filter((c) => c.gameIds.includes(gameId));
      if (list.length > 0) {
        bucketByKey.set(key, list);
        buckets.push(list);
      }
    }
  }

  // Round-robin across all (game, platform) buckets:
  // Round 0 covers 1 stream from EVERY (game, platform) pair (up to all 6 pairs:
  // PokeIdle/Farm Ricochet/UOIdle × Twitch/Kick).
  // Subsequent rounds distribute any remaining slots evenly across all buckets.
  const maxBucketLen = Math.max(...buckets.map((b) => b.length), 0);
  for (let round = 0; round < maxBucketLen && selected.length < limit; round += 1) {
    for (const bucket of buckets) {
      const ch = bucket[round];
      if (ch) tryPush(ch);
    }
  }

  // Final safety pass in case any channel wasn't matched by game buckets
  for (const platform of activePlatforms) {
    for (const ch of byPlatform[platform]) {
      if (selected.length >= limit) break;
      tryPush(ch);
    }
  }

  return { selected, skippedUnauthenticatedPlatforms };
}

/**
 * Validates that an external URL opened from the Lives UI points exclusively
 * to an HTTP(S) Twitch or Kick host.
 */
export function isAllowedLiveExternalUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'twitch.tv' ||
      host.endsWith('.twitch.tv') ||
      host === 'kick.com' ||
      host.endsWith('.kick.com')
    );
  } catch {
    return false;
  }
}

/**
 * Pure URL filter for Live Eco Mode.
 * Strictly blocks high-memory bloat (chat WebSockets, 7TV/BTTV/FFZ/Twitch emotes,
 * user avatars, badges, and video thumbnails) ONLY for non-focused Live WebContents,
 * while NEVER blocking HLS video playback, auth, GQL, Spade, or drop-tracking endpoints.
 */
export function shouldBlockLiveEcoRequest(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();

    // Never touch HLS playlists/segments or video delivery CDNs
    if (
      path.endsWith('.m3u8') ||
      path.endsWith('.ts') ||
      path.endsWith('.m4s') ||
      host.includes('usher.ttvnw.net') ||
      host.includes('video-weaver') ||
      host.includes('video-edge') ||
      host.includes('live-video.net')
    ) {
      return false;
    }

    // Chat WebSockets (Twitch IRC WS & Kick Pusher WS)
    if (
      host === 'irc-ws.chat.twitch.tv' ||
      host === 'irc-ws-r.chat.twitch.tv' ||
      /^ws-[a-z0-9-]+\.pusher\.com$/.test(host)
    ) {
      return true;
    }

    // Third-party chat emote/badge CDNs (7TV, BetterTTV, FrankerFaceZ)
    if (
      host === 'cdn.7tv.app' ||
      host === 'events.7tv.io' ||
      host === '7tv.io' ||
      host === 'cdn.betterttv.net' ||
      host === 'api.betterttv.net' ||
      host === 'cdn.frankerfacez.com' ||
      host === 'api.frankerfacez.com'
    ) {
      return true;
    }

    // Twitch static emote, badge, avatar, boxart, and preview thumbnails
    if (host === 'static-cdn.jtvnw.net') {
      return (
        path.startsWith('/emoticons/') ||
        path.startsWith('/badges/') ||
        path.startsWith('/jtv_user_pictures/') ||
        path.startsWith('/previews-ttv/') ||
        path.startsWith('/ttv-boxart/')
      );
    }

    // Kick user avatars, channel banners, emotes, and video thumbnails
    if (host === 'files.kick.com' || host === 'images.kick.com') {
      return (
        path.startsWith('/images/user/') ||
        path.startsWith('/images/channel/') ||
        path.startsWith('/images/emotes/') ||
        path.startsWith('/video_thumbnails/')
      );
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Parses a points label such as "1234", "1.234", "12,3K", "1,2 mil" or "3M".
 * Exported as source so the same logic runs inside the stream pages and tests.
 */
export const POINTS_PARSE_SOURCE =
  "(t)=>{const s=String(t||'').toLowerCase().replace(/\\s+/g,' ');"
  + "const m=s.match(/(\\d[\\d.,]*)\\s*(k|mil|mi|m|b)?(?![a-z])/);if(!m)return null;"
  + "let num=m[1];const suf=m[2]||'';"
  + "if(suf){num=num.replace(',', '.');const v=parseFloat(num);if(!Number.isFinite(v))return null;"
  + "const mult=suf==='k'||suf==='mil'?1e3:suf==='b'?1e9:1e6;return Math.round(v*mult);}"
  + "const n=parseInt(num.replace(/[^0-9]/g,''),10);return Number.isFinite(n)?n:null;}";
