export type ActiveSection = 'games' | 'lives';

export type LivePlatform = 'twitch' | 'kick';

export type LiveLayoutMode = 'hidden' | 'mini' | 'grid';

export type LivePlayerStatus = 'playing' | 'player-muted' | 'paused' | 'unknown';

export type LiveAuthStatus = 'authenticated' | 'anonymous' | 'unknown';

export const LIVES_PARTITION = 'persist:lives';

export const MAX_OPEN_LIVE_STREAMS = 6;
export const DEFAULT_MAX_OPEN_LIVE_STREAMS = 4;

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

export interface LivesSnapshot {
  layoutMode: LiveLayoutMode;
  muteByDefault: boolean;
  lowQualityTwitch: boolean;
  maxOpenStreams: number;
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
