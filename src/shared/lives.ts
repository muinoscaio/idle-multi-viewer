export type ActiveSection = 'games' | 'lives';

export type LivePlatform = 'twitch' | 'kick';

export type LiveLayoutMode = 'hidden' | 'mini' | 'grid';

export type LivePlayerStatus = 'playing' | 'player-muted' | 'paused' | 'unknown';

export type LiveAuthStatus = 'authenticated' | 'anonymous' | 'unknown';

export const LIVES_PARTITION = 'persist:lives';

export const MAX_OPEN_LIVE_STREAMS = 24;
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
  maxOpenStreams: number;
  /** Profile ID whose Electron partition is shared by Lives (`null` = isolated `persist:lives`). */
  sessionProfileId?: string | null;
  pinnedChannels: PinnedLiveChannel[];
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

export const GAMES_WITH_LIVE_DISCOVERY = new Set(['pokeidle', 'farmricochet', 'uoidle']);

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
  maxOpenStreams: number;
  sessionProfileId: string | null;
  auth: Record<LivePlatform, LiveAuthStatus>;
  isDiscovering: boolean;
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
export function selectTargetLiveChannels(
  liveCandidates: readonly LiveChannel[],
  auth: Record<LivePlatform, LiveAuthStatus>,
  maxOpen: number,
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

  const selected: LiveChannel[] = [];
  const seen = new Set<string>();

  const tryPush = (ch: LiveChannel): boolean => {
    if (selected.length >= limit || seen.has(ch.id)) return false;
    seen.add(ch.id);
    selected.push(ch);
    return true;
  };

  // Pass 1: pick the top live stream for each (platform, primary game) so every game
  // and every active platform gets represented before filling extra slots.
  const coveredPlatformGame = new Set<string>();
  const orderedPlatformQueues = activePlatforms.map((p) => byPlatform[p]);
  let maxLen = Math.max(...orderedPlatformQueues.map((q) => q.length), 0);

  for (let i = 0; i < maxLen && selected.length < limit; i += 1) {
    for (const queue of orderedPlatformQueues) {
      const ch = queue[i];
      if (!ch) continue;
      const primaryGame = ch.gameIds[0] ?? 'other';
      const key = `${ch.platform}:${primaryGame}`;
      if (!coveredPlatformGame.has(key)) {
        coveredPlatformGame.add(key);
        tryPush(ch);
      }
    }
  }

  // Pass 2: round-robin remaining channels across active platforms by viewer order.
  for (let i = 0; i < maxLen && selected.length < limit; i += 1) {
    for (const queue of orderedPlatformQueues) {
      const ch = queue[i];
      if (ch) tryPush(ch);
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
