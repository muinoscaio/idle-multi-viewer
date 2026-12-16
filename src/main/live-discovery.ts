import type { WebContents } from 'electron';
import {
  buildLiveChannelId,
  buildLiveChannelUrl,
  parseLiveChannelInput,
  type LiveChannel,
  type LivePlatform,
  type LiveSourceDiagnostic,
  type PinnedLiveChannel,
} from '../shared/lives';
import type { AppConfig, ProfileConfig } from '../shared/types';
import { getProfileSession } from './sessions';

interface DiscoveredEntry {
  platform: LivePlatform;
  slug: string;
  name: string;
  url: string;
  gameId: string;
  live: boolean | null;
  viewers?: number;
  rewardsReady?: boolean;
}

export interface LiveDiscoveryResult {
  channels: LiveChannel[];
  sources: LiveSourceDiagnostic[];
  discoveredAt: number;
}

export interface LiveDiscoveryContext {
  getConfig: () => AppConfig;
  getGameWebContents: (gameId: string) => WebContents[];
}

interface PokeIdleCache {
  twitch: DiscoveredEntry[];
  kick: DiscoveredEntry[];
  updatedAt: number;
}

const DISCOVERY_TIMEOUT_MS = 7000;
const DISCOVERY_CACHE_TTL_MS = 35_000;

export class LiveDiscoveryService {
  private readonly attachedPokeIdle = new WeakSet<WebContents>();
  private pokeIdleCache: PokeIdleCache | null = null;
  private lastResult: LiveDiscoveryResult | null = null;
  private lastGameIdsSignature = '';

  /**
   * Passively observes incoming PokeIdle WebSocket text frames via Electron's
   * read-only CDP Network domain to cache `twitch.oficiais` and `kick.oficiais`.
   * Never modifies page JS or sends any messages; fails silently if DevTools
   * attaches or debugger is unavailable.
   */
  observePokeIdleWebContents(contents: WebContents): void {
    if (this.attachedPokeIdle.has(contents) || contents.isDestroyed()) return;
    this.attachedPokeIdle.add(contents);

    try {
      if (!contents.debugger.isAttached()) {
        contents.debugger.attach('1.3');
      }
      void contents.debugger
        .sendCommand('Network.enable', {
          maxTotalBufferSize: 0,
          maxResourceBufferSize: 0,
          maxPostDataSize: 0,
        })
        .catch(() => {});

      const onMessage = (
        _event: Electron.Event,
        method: string,
        params: Record<string, unknown>,
      ) => {
        if (method !== 'Network.webSocketFrameReceived') return;
        const response = params.response as { payloadData?: unknown } | undefined;
        const payload = response?.payloadData;
        if (typeof payload !== 'string' || payload.length < 16) return;
        // Refresh cache freshness on any PokeIdle `estado` delta frame even when `oficiais` didn't change
        if (this.pokeIdleCache && payload.includes('"t":"estado"')) {
          this.pokeIdleCache.updatedAt = Date.now();
        }
        if (!payload.includes('"oficiais"') || (!payload.includes('"twitch"') && !payload.includes('"kick"'))) {
          return;
        }
        this.ingestPokeIdlePayload(payload);
      };

      contents.debugger.on('message', onMessage);
      contents.once('destroyed', () => {
        try {
          contents.debugger.off('message', onMessage);
          if (contents.debugger.isAttached()) contents.debugger.detach();
        } catch {
          // ignore cleanup errors
        }
      });
    } catch {
      // Debugger unavailable (e.g., DevTools attached); ignore gracefully.
    }
  }

  private ingestPokeIdlePayload(payload: string): void {
    try {
      const parsed = JSON.parse(payload) as {
        t?: unknown;
        estado?: {
          twitch?: { oficiais?: unknown };
          kick?: { oficiais?: unknown };
        };
      };
      const estado = parsed?.estado;
      if (!estado || typeof estado !== 'object') return;

      const prev = this.pokeIdleCache ?? { twitch: [], kick: [], updatedAt: 0 };
      let changed = false;

      if (Array.isArray(estado.twitch?.oficiais)) {
        const nextTwitch: DiscoveredEntry[] = [];
        for (const item of estado.twitch.oficiais) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;
          const login = typeof rec.login === 'string' ? rec.login.trim() : '';
          if (!login) continue;
          const name = typeof rec.nome === 'string' && rec.nome.trim() ? rec.nome.trim() : login;
          nextTwitch.push({
            platform: 'twitch',
            slug: login,
            name,
            url: buildLiveChannelUrl('twitch', login),
            gameId: 'pokeidle',
            live: Boolean(rec.aoVivo),
            viewers: typeof rec.espectadores === 'number' ? rec.espectadores : undefined,
            rewardsReady: rec.ativo === undefined ? true : Boolean(rec.ativo),
          });
        }
        prev.twitch = nextTwitch;
        changed = true;
      }

      if (Array.isArray(estado.kick?.oficiais)) {
        const nextKick: DiscoveredEntry[] = [];
        for (const item of estado.kick.oficiais) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;
          const slug = typeof rec.slug === 'string' ? rec.slug.trim() : '';
          if (!slug) continue;
          const name = typeof rec.nome === 'string' && rec.nome.trim() ? rec.nome.trim() : slug;
          nextKick.push({
            platform: 'kick',
            slug,
            name,
            url: buildLiveChannelUrl('kick', slug),
            gameId: 'pokeidle',
            live: Boolean(rec.aoVivo),
            viewers: typeof rec.espectadores === 'number' ? rec.espectadores : undefined,
            rewardsReady: rec.ativo === undefined ? true : Boolean(rec.ativo),
          });
        }
        prev.kick = nextKick;
        changed = true;
      }

      if (changed) {
        prev.updatedAt = Date.now();
        this.pokeIdleCache = prev;
      }
    } catch {
      // ignore non-JSON or malformed frames
    }
  }

  async discover(
    ctx: LiveDiscoveryContext,
    pinnedChannels: readonly PinnedLiveChannel[],
    force = false,
  ): Promise<LiveDiscoveryResult> {
    const config = ctx.getConfig();
    const activeGameIds = new Set(config.games.map((g) => g.id));
    const gameIdsSignature = [...activeGameIds].sort().join(',');

    if (
      !force &&
      this.lastResult &&
      this.lastGameIdsSignature === gameIdsSignature &&
      Date.now() - this.lastResult.discoveredAt < DISCOVERY_CACHE_TTL_MS
    ) {
      return this.mergeWithPinned(this.lastResult, pinnedChannels);
    }

    const tasks: Array<{
      id: string;
      name: string;
      promise: Promise<{ entries: DiscoveredEntry[]; diagnostic: LiveSourceDiagnostic }>;
    }> = [];

    if (activeGameIds.has('pokeidle')) {
      tasks.push({
        id: 'pokeidle',
        name: 'PokeIdle',
        promise: this.discoverPokeIdle(ctx),
      });
    }
    if (activeGameIds.has('farmricochet')) {
      tasks.push({
        id: 'farmricochet',
        name: 'Farm Ricochet',
        promise: this.discoverFarmRicochet(config),
      });
    }
    if (activeGameIds.has('uoidle')) {
      tasks.push({
        id: 'uoidle',
        name: 'UOIdle',
        promise: this.discoverUoIdle(ctx),
      });
    }

    const settledList = await Promise.allSettled(tasks.map((t) => t.promise));

    const entries: DiscoveredEntry[] = [];
    const sources: LiveSourceDiagnostic[] = [];

    tasks.forEach((task, index) => {
      const settled = settledList[index];
      if (settled && settled.status === 'fulfilled') {
        entries.push(...settled.value.entries);
        sources.push(settled.value.diagnostic);
      } else {
        sources.push({
          gameId: task.id,
          gameName: task.name,
          status: 'error',
          liveCount: 0,
          totalCount: 0,
          message: 'Falha ao consultar canais parceiros.',
        });
      }
    });

    const discoveredAt = Date.now();
    const channels = this.aggregateChannels(entries, pinnedChannels, discoveredAt);
    const result: LiveDiscoveryResult = { channels, sources, discoveredAt };
    this.lastResult = result;
    this.lastGameIdsSignature = gameIdsSignature;
    return result;
  }

  private mergeWithPinned(
    base: LiveDiscoveryResult,
    pinnedChannels: readonly PinnedLiveChannel[],
  ): LiveDiscoveryResult {
    const pinnedSet = new Set(
      pinnedChannels.map((c) => buildLiveChannelId(c.platform, c.slug)),
    );
    const map = new Map<string, LiveChannel>();
    for (const ch of base.channels) {
      if (ch.source === 'manual' && !pinnedSet.has(ch.id)) continue;
      map.set(ch.id, { ...ch, pinned: pinnedSet.has(ch.id) });
    }
    for (const pin of pinnedChannels) {
      const id = buildLiveChannelId(pin.platform, pin.slug);
      const existing = map.get(id);
      if (existing) {
        existing.pinned = true;
      } else {
        map.set(id, {
          id,
          platform: pin.platform,
          slug: pin.slug,
          name: pin.name?.trim() || pin.slug,
          url: buildLiveChannelUrl(pin.platform, pin.slug),
          gameIds: ['manual'],
          live: null,
          pinned: true,
          source: 'manual',
          updatedAt: base.discoveredAt,
        });
      }
    }
    return {
      ...base,
      channels: this.sortChannels([...map.values()]),
    };
  }

  private async discoverPokeIdle(
    ctx: LiveDiscoveryContext,
  ): Promise<{ entries: DiscoveredEntry[]; diagnostic: LiveSourceDiagnostic }> {
    const views = ctx.getGameWebContents('pokeidle');
    if (this.pokeIdleCache && Date.now() - this.pokeIdleCache.updatedAt < 30 * 60_000) {
      const entries = [...this.pokeIdleCache.twitch, ...this.pokeIdleCache.kick];
      const liveCount = entries.filter((e) => e.live === true).length;
      return {
        entries,
        diagnostic: {
          gameId: 'pokeidle',
          gameName: 'PokeIdle',
          status: 'ok',
          liveCount,
          totalCount: entries.length,
          message:
            liveCount > 0
              ? `${liveCount} ao vivo agora`
              : `${entries.length} parceiro(s) (nenhum ao vivo agora)`,
        },
      };
    }

    if (views.length === 0) {
      return {
        entries: [],
        diagnostic: {
          gameId: 'pokeidle',
          gameName: 'PokeIdle',
          status: 'waiting-game',
          liveCount: 0,
          totalCount: 0,
          message: 'Abra a aba PokeIdle logado para puxar os canais parceiros.',
        },
      };
    }

    return {
      entries: [],
      diagnostic: {
        gameId: 'pokeidle',
        gameName: 'PokeIdle',
        status: 'waiting-game',
        liveCount: 0,
        totalCount: 0,
        message: 'Aguardando sincronização do PokeIdle (recarregue a aba se já estava aberta).',
      },
    };
  }

  private async discoverFarmRicochet(
    config: AppConfig,
  ): Promise<{ entries: DiscoveredEntry[]; diagnostic: LiveSourceDiagnostic }> {
    const farmGame = config.games.find((g) => g.id === 'farmricochet');
    const orderedProfileIds = [
      ...(farmGame?.profileIds ?? []),
      ...config.profiles.map((p) => p.id),
    ];
    const seen = new Set<string>();
    const profiles: ProfileConfig[] = [];
    for (const pid of orderedProfileIds) {
      if (seen.has(pid)) continue;
      seen.add(pid);
      const match = config.profiles.find((p) => p.id === pid);
      if (match) profiles.push(match);
    }

    let gotUnauthorized = false;
    let lastError = false;

    for (const profile of profiles) {
      const profileSession = getProfileSession(profile);
      try {
        const [twitchRes, kickRes] = await Promise.all([
          profileSession.fetch('https://api.farmricochet.com/api/v1/creator-streams/partners/twitch', {
            credentials: 'include',
            signal: AbortSignal.timeout(DISCOVERY_TIMEOUT_MS),
          }),
          profileSession.fetch('https://api.farmricochet.com/api/v1/creator-streams/partners/kick', {
            credentials: 'include',
            signal: AbortSignal.timeout(DISCOVERY_TIMEOUT_MS),
          }),
        ]);

        if (twitchRes.status === 401 && kickRes.status === 401) {
          gotUnauthorized = true;
          continue;
        }

        const entries: DiscoveredEntry[] = [];
        for (const [platform, res] of [
          ['twitch', twitchRes],
          ['kick', kickRes],
        ] as const) {
          if (!res.ok) continue;
          const body = (await res.json()) as { channels?: unknown[] };
          if (!Array.isArray(body?.channels)) continue;
          for (const raw of body.channels) {
            if (!raw || typeof raw !== 'object') continue;
            const rec = raw as Record<string, unknown>;
            const rawUrl = typeof rec.url === 'string' ? rec.url : '';
            const parsed = parseLiveChannelInput(rawUrl, platform);
            if (!parsed) continue;
            const name =
              typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : parsed.slug;
            const rewardCodes = Array.isArray(rec.rewardCodes) ? rec.rewardCodes : [];
            entries.push({
              platform: parsed.platform,
              slug: parsed.slug,
              name,
              url: parsed.url,
              gameId: 'farmricochet',
              live: Boolean(rec.live),
              viewers: typeof rec.viewers === 'number' ? rec.viewers : undefined,
              rewardsReady: rewardCodes.length > 0,
            });
          }
        }

        if (twitchRes.ok || kickRes.ok) {
          const liveCount = entries.filter((e) => e.live === true).length;
          return {
            entries,
            diagnostic: {
              gameId: 'farmricochet',
              gameName: 'Farm Ricochet',
              status: 'ok',
              liveCount,
              totalCount: entries.length,
              message:
                liveCount > 0
                  ? `${liveCount} ao vivo agora`
                  : `${entries.length} parceiro(s) (nenhum ao vivo agora)`,
            },
          };
        }
      } catch {
        lastError = true;
      }
    }

    if (gotUnauthorized) {
      return {
        entries: [],
        diagnostic: {
          gameId: 'farmricochet',
          gameName: 'Farm Ricochet',
          status: 'auth-required',
          liveCount: 0,
          totalCount: 0,
          message: 'Entre na aba Farm Ricochet para listar os canais parceiros.',
        },
      };
    }

    return {
      entries: [],
      diagnostic: {
        gameId: 'farmricochet',
        gameName: 'Farm Ricochet',
        status: lastError ? 'error' : 'auth-required',
        liveCount: 0,
        totalCount: 0,
        message: lastError
          ? 'API do Farm Ricochet indisponível no momento.'
          : 'Entre no Farm Ricochet para detectar parceiros.',
      },
    };
  }

  private async discoverUoIdle(
    ctx: LiveDiscoveryContext,
  ): Promise<{ entries: DiscoveredEntry[]; diagnostic: LiveSourceDiagnostic }> {
    const entries: DiscoveredEntry[] = [];
    let kickChecked = false;
    let twitchChecked = false;

    // 1. Public Kick endpoint (no auth required)
    try {
      const kickRes = await fetch('https://api.uoidle.com/kick', {
        signal: AbortSignal.timeout(DISCOVERY_TIMEOUT_MS),
      });
      if (kickRes.ok) {
        kickChecked = true;
        const data = (await kickRes.json()) as {
          canal?: unknown;
          url?: unknown;
          aoVivo?: unknown;
          espectadores?: unknown;
        };
        const parsed =
          typeof data?.url === 'string'
            ? parseLiveChannelInput(data.url, 'kick')
            : typeof data?.canal === 'string'
              ? parseLiveChannelInput(data.canal, 'kick')
              : null;
        if (parsed) {
          entries.push({
            platform: 'kick',
            slug: parsed.slug,
            name: typeof data.canal === 'string' && data.canal.trim() ? data.canal.trim() : parsed.slug,
            url: parsed.url,
            gameId: 'uoidle',
            live: data.aoVivo === true,
            viewers: typeof data.espectadores === 'number' ? data.espectadores : undefined,
            rewardsReady: true,
          });
        }
      }
    } catch {
      // ignore public Kick error
    }

    // 2. Authenticated Twitch official channels (executed safely inside UOIdle origin; token never leaves page)
    const uoViews = ctx.getGameWebContents('uoidle');
    for (const wc of uoViews) {
      if (wc.isDestroyed()) continue;
      const currentUrl = wc.getURL();
      if (!/^https:\/\/(?:www\.)?uoidle\.com\b/i.test(currentUrl)) continue;
      try {
        const canais = (await Promise.race([
          wc.executeJavaScript(`(async () => {
            const token = localStorage.getItem('uo-idle-token');
            if (!token) return null;
            const res = await fetch('https://api.uoidle.com/twitch/status', {
              headers: { Authorization: 'Bearer ' + token },
              signal: AbortSignal.timeout(5000)
            });
            if (!res.ok) return null;
            const data = await res.json();
            const list = Array.isArray(data?.canais) ? data.canais : [];
            return list.map(c => ({
              login: typeof c?.login === 'string' ? c.login : '',
              aoVivo: Boolean(c?.aoVivo)
            })).filter(c => c.login);
          })()`),
          new Promise<null>((resolve) =>
            setTimeout(() => resolve(null), DISCOVERY_TIMEOUT_MS),
          ),
        ])) as Array<{ login: string; aoVivo: boolean }> | null;

        if (Array.isArray(canais)) {
          twitchChecked = true;
          for (const c of canais) {
            entries.push({
              platform: 'twitch',
              slug: c.login,
              name: c.login,
              url: buildLiveChannelUrl('twitch', c.login),
              gameId: 'uoidle',
              live: c.aoVivo,
              rewardsReady: true,
            });
          }
          break;
        }
      } catch {
        // ignore JS execution error
      }
    }

    const liveCount = entries.filter((e) => e.live === true).length;
    if (kickChecked || twitchChecked) {
      return {
        entries,
        diagnostic: {
          gameId: 'uoidle',
          gameName: 'UOIdle',
          status: 'ok',
          liveCount,
          totalCount: entries.length,
          message: twitchChecked
            ? liveCount > 0
              ? `${liveCount} ao vivo agora`
              : `${entries.length} canal(is) (nenhum ao vivo agora)`
            : liveCount > 0
              ? `${liveCount} ao vivo na Kick (abra UOIdle p/ Twitch)`
              : 'Kick offline (abra UOIdle logado p/ Twitch)',
        },
      };
    }

    return {
      entries: [],
      diagnostic: {
        gameId: 'uoidle',
        gameName: 'UOIdle',
        status: 'error',
        liveCount: 0,
        totalCount: 0,
        message: 'Não foi possível consultar canais do UOIdle agora.',
      },
    };
  }

  private aggregateChannels(
    entries: DiscoveredEntry[],
    pinnedChannels: readonly PinnedLiveChannel[],
    updatedAt: number,
  ): LiveChannel[] {
    const pinnedSet = new Set(
      pinnedChannels.map((c) => buildLiveChannelId(c.platform, c.slug)),
    );
    const canonicalMergeKey = (platform: LivePlatform, slug: string): string => {
      const normalizedSlug =
        platform === 'kick'
          ? slug.trim().toLowerCase().replace(/_/g, '-')
          : slug.trim().toLowerCase();
      return `${platform}:${normalizedSlug}`;
    };

    const byKey = new Map<string, LiveChannel>();

    for (const entry of entries) {
      const id = buildLiveChannelId(entry.platform, entry.slug);
      const mergeKey = canonicalMergeKey(entry.platform, entry.slug);
      const existing = byKey.get(mergeKey);
      if (existing) {
        if (!existing.gameIds.includes(entry.gameId)) {
          existing.gameIds.push(entry.gameId);
        }
        if (entry.live === true) existing.live = true;
        else if (existing.live === null && entry.live === false) existing.live = false;
        if (typeof entry.viewers === 'number') {
          existing.viewers = Math.max(existing.viewers ?? 0, entry.viewers);
        }
        if (entry.rewardsReady) existing.rewardsReady = true;
      } else {
        byKey.set(mergeKey, {
          id,
          platform: entry.platform,
          slug: entry.slug,
          name: entry.name,
          url: entry.url,
          gameIds: [entry.gameId],
          live: entry.live,
          viewers: entry.viewers,
          rewardsReady: entry.rewardsReady,
          pinned: pinnedSet.has(id),
          source: 'auto',
          updatedAt,
        });
      }
    }

    for (const pin of pinnedChannels) {
      const id = buildLiveChannelId(pin.platform, pin.slug);
      const mergeKey = canonicalMergeKey(pin.platform, pin.slug);
      const existing = byKey.get(mergeKey);
      if (existing) {
        existing.pinned = true;
      } else {
        byKey.set(mergeKey, {
          id,
          platform: pin.platform,
          slug: pin.slug,
          name: pin.name?.trim() || pin.slug,
          url: buildLiveChannelUrl(pin.platform, pin.slug),
          gameIds: ['manual'],
          live: null,
          pinned: true,
          source: 'manual',
          updatedAt,
        });
      }
    }

    return this.sortChannels([...byKey.values()]);
  }

  private sortChannels(channels: LiveChannel[]): LiveChannel[] {
    const gameCount = (ch: LiveChannel) =>
      ch.gameIds.filter((gid) => gid !== 'manual').length;
    return channels.sort((a, b) => {
      const liveRank = (v: boolean | null) => (v === true ? 2 : v === null ? 1 : 0);
      const diff = liveRank(b.live) - liveRank(a.live);
      if (diff !== 0) return diff;
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const multiDiff = gameCount(b) - gameCount(a);
      if (multiDiff !== 0) return multiDiff;
      const viewersDiff = (b.viewers ?? -1) - (a.viewers ?? -1);
      if (viewersDiff !== 0) return viewersDiff;
      return a.name.localeCompare(b.name);
    });
  }
}
