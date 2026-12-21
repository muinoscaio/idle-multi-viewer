import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateAndNormalizeConfig } from '../config/store';
import { computeLivePanelRects, LIVES_TOOLBAR_HEIGHT } from '../main/live-layout';
import { parseTwitchPointsBatchResponse } from '../main/twitch-points';
import { BOTTOM_BAR_HEIGHT, PANEL_HEADER_HEIGHT, TOP_BAR_HEIGHT } from '../main/layout';
import {
  buildLiveChannelId,
  buildLivePanelKey,
  filterLiveChannelsByEnabledGames,
  filterLiveChannelsByPlatform,
  POINTS_PARSE_SOURCE,
  GAMES_WITH_LIVE_DISCOVERY,
  isAllowedLiveExternalUrl,
  LIVES_ISOLATED_PROFILE_KEY,
  LIVES_PARTITION,
  parseInterceptableLiveChannelUrl,
  parseLiveChannelInput,
  parseLivePanelKey,
  parseMisterFcLiveState,
  parsePokeAfkPartnersPayload,
  parsePokeAwayPartnersPayload,
  resolveEnabledLiveGameIds,
  resolvePointsByChannelForProfile,
  selectTargetLiveChannels,
  type LiveChannel,
} from '../shared/lives';

describe('parseLiveChannelInput', () => {
  it('parses full Twitch and Kick URLs cleanly', () => {
    assert.deepEqual(parseLiveChannelInput('https://www.twitch.tv/Gaules'), {
      platform: 'twitch',
      slug: 'Gaules',
      url: 'https://www.twitch.tv/Gaules',
    });
    assert.deepEqual(parseLiveChannelInput('kick.com/yuri-kc'), {
      platform: 'kick',
      slug: 'yuri-kc',
      url: 'https://kick.com/yuri-kc',
    });
  });

  it('parses bare channel names using fallback platform', () => {
    assert.deepEqual(parseLiveChannelInput('@muke', 'kick'), {
      platform: 'kick',
      slug: 'muke',
      url: 'https://kick.com/muke',
    });
    assert.equal(parseLiveChannelInput('https://evil.example.com/foo'), null);
    assert.equal(parseLiveChannelInput('javascript:alert(1)'), null);
  });

  it('builds canonical channel IDs case-insensitively', () => {
    assert.equal(buildLiveChannelId('twitch', 'Gaules'), 'twitch:gaules');
    assert.equal(buildLiveChannelId('kick', 'Yuri-KC'), 'kick:yuri-kc');
  });

  it('intercepts only direct Twitch/Kick channel links and ignores OAuth/login/VOD links', () => {
    assert.deepEqual(parseInterceptableLiveChannelUrl('https://www.twitch.tv/kennzy'), {
      platform: 'twitch',
      slug: 'kennzy',
      url: 'https://www.twitch.tv/kennzy',
    });
    assert.deepEqual(parseInterceptableLiveChannelUrl('https://kick.com/muke'), {
      platform: 'kick',
      slug: 'muke',
      url: 'https://kick.com/muke',
    });
    assert.equal(
      parseInterceptableLiveChannelUrl('https://id.twitch.tv/oauth2/authorize?client_id=123'),
      null,
    );
    assert.equal(
      parseInterceptableLiveChannelUrl('https://id.kick.com/oauth/authorize?client_id=123'),
      null,
    );
    assert.equal(parseInterceptableLiveChannelUrl('https://www.twitch.tv/login'), null);
    assert.equal(parseInterceptableLiveChannelUrl('https://www.twitch.tv/videos/12345'), null);
    assert.equal(parseInterceptableLiveChannelUrl('https://pokeidle.io/app'), null);
  });
});

describe('computeLivePanelRects', () => {
  const topOffset = TOP_BAR_HEIGHT + LIVES_TOOLBAR_HEIGHT;

  it('returns empty rects in hidden mode unless a channel is focused', () => {
    const hiddenRects = computeLivePanelRects({
      width: 1600,
      height: 960,
      topOffset,
      panelHeaderHeight: PANEL_HEADER_HEIGHT,
      channelIds: ['twitch:kennzy', 'kick:muke'],
      layoutMode: 'hidden',
      focusedChannelId: null,
    });
    assert.equal(hiddenRects.length, 0);

    const focusedRects = computeLivePanelRects({
      width: 1600,
      height: 960,
      topOffset,
      panelHeaderHeight: PANEL_HEADER_HEIGHT,
      channelIds: ['twitch:kennzy', 'kick:muke'],
      layoutMode: 'hidden',
      focusedChannelId: 'kick:muke',
    });
    assert.equal(focusedRects.length, 1);
    assert.equal(focusedRects[0].width, 1600);
    assert.equal(focusedRects[0].height, 960 - topOffset);
  });

  it('tucks compact mini tiles into the bottom-right corner in mini mode', () => {
    const rects = computeLivePanelRects({
      width: 1600,
      height: 960,
      topOffset,
      panelHeaderHeight: PANEL_HEADER_HEIGHT,
      channelIds: ['twitch:kennzy', 'kick:muke'],
      layoutMode: 'mini',
      focusedChannelId: null,
    });

    assert.equal(rects.length, 2);
    for (const rect of rects) {
      assert.ok(rect.width <= 340);
      assert.ok(rect.height <= 220);
      assert.ok(rect.x > 800, `expected bottom-right corner x (${rect.x}) > 800`);
      assert.ok(rect.y > 600, `expected bottom-right corner y (${rect.y}) > 600`);
      assert.ok(rect.x + rect.width <= 1600);
      assert.ok(rect.y + rect.height <= 960);
    }

    const withBottom = computeLivePanelRects({
      width: 1600,
      height: 960,
      topOffset,
      bottomOffset: BOTTOM_BAR_HEIGHT,
      panelHeaderHeight: PANEL_HEADER_HEIGHT,
      channelIds: ['twitch:kennzy', 'kick:muke'],
      layoutMode: 'mini',
      focusedChannelId: null,
    });
    for (const rect of withBottom) {
      assert.ok(rect.y + rect.height <= 960 - BOTTOM_BAR_HEIGHT);
    }
  });

  it('renders up to 6 non-overlapping tiles in mini and grid modes', () => {
    const ids = ['twitch:a', 'twitch:b', 'kick:c', 'twitch:d', 'kick:e', 'twitch:f'];
    for (const layoutMode of ['mini', 'grid'] as const) {
      const rects = computeLivePanelRects({
        width: 1600,
        height: 960,
        topOffset,
        panelHeaderHeight: PANEL_HEADER_HEIGHT,
        channelIds: ids,
        layoutMode,
        focusedChannelId: null,
      });

      assert.equal(rects.length, 6);
      for (const rect of rects) {
        assert.ok(rect.x >= 0 && rect.y >= topOffset);
        assert.ok(rect.x + rect.width <= 1600);
        assert.ok(rect.y + rect.height <= 960);
      }
    }
  });

  it('allows up to 12 maxOpenStreams and defaults out-of-range values to 6 in config normalization', () => {
    const allowedCfg = validateAndNormalizeConfig({
      version: 1,
      activeGameId: 'pokeidle',
      globalMuted: false,
      profiles: [{ id: 'profile-1', label: 'P1', partition: 'persist:profile-1' }],
      games: [
        {
          id: 'pokeidle',
          name: 'PokeIdle',
          url: 'https://pokeidle.io/',
          profileIds: ['profile-1'],
          layoutMode: 'single-full',
        },
      ],
      lives: {
        layoutMode: 'mini',
        muteByDefault: true,
        maxOpenStreams: 12,
        pinnedChannels: [],
      },
    });
    assert.equal(allowedCfg.lives?.maxOpenStreams, 12);

    const overflowCfg = validateAndNormalizeConfig({
      version: 1,
      activeGameId: 'pokeidle',
      globalMuted: false,
      profiles: [{ id: 'profile-1', label: 'P1', partition: 'persist:profile-1' }],
      games: [
        {
          id: 'pokeidle',
          name: 'PokeIdle',
          url: 'https://pokeidle.io/',
          profileIds: ['profile-1'],
          layoutMode: 'single-full',
        },
      ],
      lives: {
        layoutMode: 'mini',
        muteByDefault: true,
        maxOpenStreams: 24,
        pinnedChannels: [],
      },
    });
    assert.equal(overflowCfg.lives?.maxOpenStreams, 6);
  });

  it('normalizes the lives selection strategy, redeem thresholds, and channel points', () => {
    const base = {
      version: 1,
      activeGameId: 'pokeidle',
      profiles: [{ id: 'profile-1', label: 'P1', partition: 'persist:profile-1' }],
      games: [
        {
          id: 'pokeidle',
          name: 'PokeIdle',
          url: 'https://pokeidle.io/',
          profileIds: ['profile-1'],
          layoutMode: 'single-full',
        },
      ],
    };
    const cfg = validateAndNormalizeConfig({
      ...base,
      lives: {
        layoutMode: 'mini',
        muteByDefault: true,
        maxOpenStreams: 6,
        pinnedChannels: [],
        selectionStrategy: 'nearest-redeem',
        platformFilter: 'kick',
        redeemThresholds: { twitch: 450 },
        pointsSchema: 2,
        pointsByChannel: {
          'twitch:Gaules': 290.6,
          'kick:muke': 190,
          'evil:x': 10,
          'twitch:bad slug': 10,
          'kick:nope': -5,
          'twitch:nan': 'lots',
        },
      },
    });
    assert.equal(cfg.lives?.selectionStrategy, 'nearest-redeem');
    assert.equal(cfg.lives?.platformFilter, 'kick');
    assert.deepEqual(cfg.lives?.redeemThresholds, { twitch: 450, kick: 200 });
    assert.deepEqual(cfg.lives?.pointsByChannel, { 'twitch:gaules': 291, 'kick:muke': 190 });

    // Old configs (no schema) had Twitch balances parsed from glued text: drop them.
    const legacy = validateAndNormalizeConfig({
      ...base,
      lives: {
        layoutMode: 'mini',
        muteByDefault: true,
        maxOpenStreams: 6,
        pinnedChannels: [],
        pointsByChannel: { 'twitch:rodil': 100610, 'kick:yoda': 290 },
      },
    });
    assert.deepEqual(legacy.lives?.pointsByChannel, { 'kick:yoda': 290 });
    assert.equal(legacy.lives?.pointsSchema, 2);

    const fallback = validateAndNormalizeConfig({
      ...base,
      lives: {
        layoutMode: 'mini',
        muteByDefault: true,
        maxOpenStreams: 6,
        pinnedChannels: [],
        selectionStrategy: 'bogus',
        platformFilter: 'youtube',
        redeemThresholds: { twitch: 0, kick: 'soon' },
      },
    });
    assert.equal(fallback.lives?.selectionStrategy, 'fair');
    assert.equal(fallback.lives?.platformFilter, 'both');
    assert.deepEqual(fallback.lives?.redeemThresholds, { twitch: 300, kick: 200 });
    assert.equal(fallback.lives?.pointsByChannel, undefined);
  });
});

describe('config store lives support', () => {
  it('reserves persist:lives partition away from game profiles and maps legacy pocket mode to mini', () => {
    const cfg = validateAndNormalizeConfig({
      version: 1,
      activeGameId: 'pokeidle',
      globalMuted: false,
      profiles: [
        { id: 'profile-1', label: 'P1', partition: LIVES_PARTITION },
      ],
      games: [
        {
          id: 'pokeidle',
          name: 'PokeIdle',
          url: 'https://pokeidle.io/',
          profileIds: ['profile-1'],
          layoutMode: 'single-full',
        },
      ],
      lives: {
        layoutMode: 'pocket',
        muteByDefault: true,
        lowQualityTwitch: true,
        maxOpenStreams: 6,
        pinnedChannels: [
          { platform: 'twitch', slug: 'Gaules', name: 'Gaules' },
          { platform: 'twitch', slug: 'gaules' }, // duplicate
          { platform: 'kick', slug: 'yuri-kc' },
        ],
      },
    });

    assert.notEqual(cfg.profiles[0].partition, LIVES_PARTITION);
    assert.equal(cfg.lives?.layoutMode, 'mini');
    assert.equal(cfg.lives?.lowQualityTwitch, true);
    assert.equal(cfg.lives?.maxOpenStreams, 6);
    assert.equal(cfg.lives?.sessionProfileId, 'profile-1');
    assert.equal(cfg.lives?.pinnedChannels.length, 2);
  });

  it('preserves explicit isolated session (null) and falls back when a profile is deleted', () => {
    const isolatedCfg = validateAndNormalizeConfig({
      version: 1,
      activeGameId: 'pokeidle',
      globalMuted: false,
      profiles: [{ id: 'profile-1', label: 'P1', partition: 'persist:profile-1' }],
      games: [
        {
          id: 'pokeidle',
          name: 'PokeIdle',
          url: 'https://pokeidle.io/',
          profileIds: ['profile-1'],
          layoutMode: 'single-full',
        },
      ],
      lives: {
        layoutMode: 'hidden',
        muteByDefault: true,
        maxOpenStreams: 4,
        sessionProfileId: null,
        pinnedChannels: [],
      },
    });
    assert.equal(isolatedCfg.lives?.sessionProfileId, null);

    const staleCfg = validateAndNormalizeConfig({
      ...isolatedCfg,
      lives: {
        ...isolatedCfg.lives,
        sessionProfileId: 'deleted-profile',
      },
    });
    assert.equal(staleCfg.lives?.sessionProfileId, 'profile-1');
  });

  it('validates external live URLs strictly to Twitch/Kick HTTP(S)', () => {
    assert.equal(isAllowedLiveExternalUrl('https://www.twitch.tv/kennzy'), true);
    assert.equal(isAllowedLiveExternalUrl('https://kick.com/muke'), true);
    assert.equal(isAllowedLiveExternalUrl('https://evil.example.com/twitch.tv'), false);
    assert.equal(isAllowedLiveExternalUrl('file:///etc/passwd'), false);
    assert.equal(isAllowedLiveExternalUrl('javascript:alert(1)'), false);
  });

  it('prioritizes authenticated platforms and balances Twitch + Kick without viewer starvation', () => {
    const mk = (
      platform: 'twitch' | 'kick',
      slug: string,
      gameId: string,
      viewers: number,
    ): LiveChannel => ({
      id: `${platform}:${slug}`,
      platform,
      slug,
      name: slug,
      url: platform === 'twitch' ? `https://www.twitch.tv/${slug}` : `https://kick.com/${slug}`,
      gameIds: [gameId],
      live: true,
      viewers,
      pinned: false,
      source: 'auto',
      updatedAt: 1,
    });

    const candidates: LiveChannel[] = [
      mk('kick', 'axt', 'pokeidle', 8000),
      mk('kick', 'biscoitao', 'pokeidle', 7500),
      mk('kick', 'yoda', 'pokeidle', 7000),
      mk('kick', 'yetz', 'pokeidle', 5000),
      mk('twitch', 'kennzy', 'pokeidle', 1600),
      mk('twitch', 'rodil', 'pokeidle', 1200),
      mk('kick', 'muke', 'farmricochet', 50),
      mk('twitch', 'mabiquacks', 'farmricochet', 7),
    ];

    // Case 1: Only Twitch authenticated -> opens Twitch lives across both games, never forces Kick login
    const twitchOnly = selectTargetLiveChannels(
      candidates,
      { twitch: 'authenticated', kick: 'anonymous' },
      4,
    );
    assert.deepEqual(
      twitchOnly.selected.map((c) => c.id),
      ['twitch:kennzy', 'twitch:mabiquacks', 'twitch:rodil'],
    );
    assert.deepEqual(twitchOnly.skippedUnauthenticatedPlatforms, ['kick']);

    // Case 2: Both platforms authenticated across all 3 games -> fills all 6 (game × platform) pairs!
    const withUoIdle: LiveChannel[] = [
      ...candidates,
      mk('twitch', 'uo_t1', 'uoidle', 30),
      mk('kick', 'uo_k1', 'uoidle', 20),
    ];
    const allSix = selectTargetLiveChannels(
      withUoIdle,
      { twitch: 'authenticated', kick: 'authenticated' },
      6,
    );
    assert.equal(allSix.selected.length, 6);
    assert.equal(allSix.selected.filter((c) => c.platform === 'twitch').length, 3);
    assert.equal(allSix.selected.filter((c) => c.platform === 'kick').length, 3);
    assert.ok(allSix.selected.some((c) => c.id === 'twitch:kennzy'));
    assert.ok(allSix.selected.some((c) => c.id === 'kick:axt'));
    assert.ok(allSix.selected.some((c) => c.id === 'twitch:mabiquacks'));
    assert.ok(allSix.selected.some((c) => c.id === 'kick:muke'));
    assert.ok(allSix.selected.some((c) => c.id === 'twitch:uo_t1'));
    assert.ok(allSix.selected.some((c) => c.id === 'kick:uo_k1'));
    assert.deepEqual(allSix.skippedUnauthenticatedPlatforms, []);
  });

  it('filters live candidates by platform', () => {
    const mk = (platform: 'twitch' | 'kick', slug: string): LiveChannel => ({
      id: `${platform}:${slug}`,
      platform,
      slug,
      name: slug,
      url: platform === 'twitch' ? `https://www.twitch.tv/${slug}` : `https://kick.com/${slug}`,
      gameIds: ['pokeidle'],
      live: true,
      pinned: false,
      source: 'auto',
      updatedAt: 1,
    });
    const candidates = [mk('twitch', 'a'), mk('kick', 'b'), mk('twitch', 'c')];
    assert.deepEqual(
      filterLiveChannelsByPlatform(candidates, 'both').map((c) => c.id),
      ['twitch:a', 'kick:b', 'twitch:c'],
    );
    assert.deepEqual(
      filterLiveChannelsByPlatform(candidates, 'twitch').map((c) => c.id),
      ['twitch:a', 'twitch:c'],
    );
    assert.deepEqual(
      filterLiveChannelsByPlatform(candidates, 'kick').map((c) => c.id),
      ['kick:b'],
    );
  });

  it('opens the highest-balance channels first in most-points mode', () => {
    const mk = (platform: 'twitch' | 'kick', slug: string, points?: number): LiveChannel => ({
      id: `${platform}:${slug}`,
      platform,
      slug,
      name: slug,
      url: platform === 'twitch' ? `https://www.twitch.tv/${slug}` : `https://kick.com/${slug}`,
      gameIds: ['pokeidle'],
      live: true,
      pinned: false,
      source: 'auto',
      updatedAt: 1,
      ...(points !== undefined ? { points } : {}),
    });
    const candidates = [
      mk('twitch', 'low'),
      mk('kick', 'high'),
      mk('twitch', 'unknown'),
      mk('kick', 'mid', 250),
    ];
    const both = selectTargetLiveChannels(
      candidates,
      { twitch: 'authenticated', kick: 'authenticated' },
      4,
      {
        strategy: 'most-points',
        pointsByChannel: { 'twitch:low': 10, 'kick:high': 900 },
      },
    );
    assert.deepEqual(both.selected.map((c) => c.id), [
      'kick:high',
      'kick:mid',
      'twitch:low',
      'twitch:unknown',
    ]);

    const twitchOnly = selectTargetLiveChannels(
      candidates,
      { twitch: 'authenticated', kick: 'anonymous' },
      4,
      {
        strategy: 'most-points',
        pointsByChannel: { 'twitch:low': 10, 'kick:high': 900 },
      },
    );
    assert.deepEqual(twitchOnly.selected.map((c) => c.id), ['twitch:low', 'twitch:unknown']);
    assert.deepEqual(twitchOnly.skippedUnauthenticatedPlatforms, ['kick']);
  });

  it('opens redeem-ready then closest-to-threshold channels first in nearest-redeem mode', () => {
    const mk = (platform: 'twitch' | 'kick', slug: string): LiveChannel => ({
      id: `${platform}:${slug}`,
      platform,
      slug,
      name: slug,
      url: platform === 'twitch' ? `https://www.twitch.tv/${slug}` : `https://kick.com/${slug}`,
      gameIds: ['pokeidle'],
      live: true,
      pinned: false,
      source: 'auto',
      updatedAt: 1,
    });
    const candidates = [
      mk('twitch', 'a'),
      mk('twitch', 'b'),
      mk('kick', 'c'),
      mk('kick', 'd'),
      mk('twitch', 'e'),
    ];
    const result = selectTargetLiveChannels(
      candidates,
      { twitch: 'authenticated', kick: 'authenticated' },
      5,
      {
        strategy: 'nearest-redeem',
        pointsByChannel: {
          'twitch:a': 290,
          'twitch:b': 500,
          'kick:c': 190,
          'kick:d': 50,
        },
      },
    );
    assert.deepEqual(result.selected.map((c) => c.id), [
      'twitch:b',
      'twitch:a',
      'kick:c',
      'kick:d',
      'twitch:e',
    ]);
  });

  it('reads only the partner channels from the PokeAFK answer', () => {
    const body = {
      open: true,
      links: [{ platform: 'twitch', login: 'player_account' }],
      partners: [
        { platform: 'twitch', login: 'Streamer_One', live: true, viewers: 42 },
        { platform: 'kick', login: 'streamer-two', live: false, viewers: 0 },
        { platform: 'youtube', login: 'other', live: true, viewers: 1 },
        { platform: 'twitch' },
      ],
    };
    const entries = parsePokeAfkPartnersPayload(JSON.stringify(body));
    assert.deepEqual(
      entries.map((e) => [e.platform, e.slug, e.gameId, e.live, e.viewers]),
      [
        ['twitch', 'Streamer_One', 'pokeafk', true, 42],
        ['kick', 'streamer-two', 'pokeafk', false, 0],
      ],
    );
    assert.equal(JSON.stringify(entries).includes('player_account'), false);
    assert.deepEqual(parsePokeAfkPartnersPayload(JSON.stringify({ ...body, open: false })), []);
    assert.deepEqual(parsePokeAfkPartnersPayload('<html>'), []);
  });

  it('parses Poke Away and MisterFC partner payloads cleanly and registers all live-discovery games', () => {
    for (const gid of ['pokeidle', 'farmricochet', 'uoidle', 'pokeaway', 'pokeafk', 'misterfc', 'mineidle']) {
      assert.ok(GAMES_WITH_LIVE_DISCOVERY.has(gid), `${gid} should support live discovery`);
    }

    const pokeAwayEntries = parsePokeAwayPartnersPayload(
      JSON.stringify({
        partners: [
          {
            provider: 'twitch',
            broadcasterId: '123',
            displayName: 'Bergol',
            channelUrl: 'https://www.twitch.tv/bergolbola',
            status: 'online',
          },
          {
            provider: 'kick',
            broadcasterId: '456',
            displayName: 'StreamerKick',
            channelUrl: 'https://kick.com/streamer-kick',
            status: 'offline',
          },
          {
            provider: 'twitch',
            broadcasterId: '789',
            displayName: 'Invalid',
            channelUrl: 'https://kick.com/wrong-provider',
            status: 'online',
          },
        ],
      }),
    );
    assert.equal(pokeAwayEntries.length, 2);
    assert.deepEqual(pokeAwayEntries[0], {
      platform: 'twitch',
      slug: 'bergolbola',
      name: 'Bergol',
      url: 'https://www.twitch.tv/bergolbola',
      gameId: 'pokeaway',
      live: true,
      viewers: undefined,
      rewardsReady: true,
    });
    assert.equal(pokeAwayEntries[1]?.platform, 'kick');
    assert.equal(pokeAwayEntries[1]?.live, false);

    const misterFc = parseMisterFcLiveState({
      ligado: true,
      parceiros: [
        { login: 'botr0x', nome: 'Botr0x', aoVivo: true, espectadores: 84 },
        { login: 'offline_dev', nome: 'OfflineDev', aoVivo: false },
      ],
    });
    assert.equal(misterFc.enabled, true);
    assert.equal(misterFc.entries.length, 2);
    assert.deepEqual(misterFc.entries[0], {
      platform: 'twitch',
      slug: 'botr0x',
      name: 'Botr0x',
      url: 'https://www.twitch.tv/botr0x',
      gameId: 'misterfc',
      live: true,
      viewers: 84,
      rewardsReady: true,
    });
    assert.equal(misterFc.entries[1]?.live, false);
  });

  it('persists and resolves per-profile enabled live games cleanly and filters channels', () => {
    const cfg = validateAndNormalizeConfig({
      version: 1,
      activeGameId: 'pokeidle',
      globalMuted: false,
      profiles: [
        { id: 'profile-1', label: 'P1', partition: 'persist:profile-1' },
        { id: 'profile-2', label: 'P2', partition: 'persist:profile-2' },
      ],
      games: [
        { id: 'pokeidle', name: 'PokeIdle', url: 'https://pokeidle.io/', profileIds: ['profile-1'], layoutMode: 'single-full' },
        { id: 'uoidle', name: 'UOIdle', url: 'https://uoidle.com/', profileIds: ['profile-1'], layoutMode: 'single-full' },
        { id: 'misterfc', name: 'MisterFC', url: 'https://misterfc.io/', profileIds: ['profile-1'], layoutMode: 'single-full' },
      ],
      lives: {
        layoutMode: 'mini',
        muteByDefault: true,
        maxOpenStreams: 6,
        sessionProfileId: 'profile-1',
        pinnedChannels: [],
        enabledGamesByProfile: {
          'profile-1': ['pokeidle', 'misterfc', 'invalid-game', 'pokeidle'],
          [LIVES_ISOLATED_PROFILE_KEY]: ['uoidle'],
          'deleted-profile': ['pokeidle'],
        },
      },
    });

    assert.deepEqual(cfg.lives?.enabledGamesByProfile, {
      'profile-1': ['pokeidle', 'misterfc'],
      [LIVES_ISOLATED_PROFILE_KEY]: ['uoidle'],
    });

    const supported = ['pokeidle', 'uoidle', 'misterfc'];
    assert.deepEqual(
      resolveEnabledLiveGameIds(cfg.lives?.enabledGamesByProfile, 'profile-1', supported),
      ['pokeidle', 'misterfc'],
    );
    // Unconfigured profile-2 defaults to all supported games
    assert.deepEqual(
      resolveEnabledLiveGameIds(cfg.lives?.enabledGamesByProfile, 'profile-2', supported),
      ['pokeidle', 'uoidle', 'misterfc'],
    );
    assert.deepEqual(
      resolveEnabledLiveGameIds(cfg.lives?.enabledGamesByProfile, null, supported),
      ['uoidle'],
    );

    const channels: LiveChannel[] = [
      { id: 'twitch:a', platform: 'twitch', slug: 'a', name: 'A', url: 'https://www.twitch.tv/a', gameIds: ['pokeidle'], live: true, pinned: false, source: 'auto', updatedAt: 1 },
      { id: 'kick:b', platform: 'kick', slug: 'b', name: 'B', url: 'https://kick.com/b', gameIds: ['uoidle'], live: true, pinned: false, source: 'auto', updatedAt: 1 },
      { id: 'twitch:c', platform: 'twitch', slug: 'c', name: 'C', url: 'https://www.twitch.tv/c', gameIds: ['misterfc'], live: true, pinned: false, source: 'auto', updatedAt: 1 },
    ];
    assert.deepEqual(
      filterLiveChannelsByEnabledGames(channels, ['pokeidle', 'misterfc']).map((c) => c.slug),
      ['a', 'c'],
    );
    assert.deepEqual(filterLiveChannelsByEnabledGames(channels, []), []);
  });

  it('keys live panels per profile and stores independent points balances per account', () => {
    const key1 = buildLivePanelKey('twitch:rodil', 'profile-1');
    const key2 = buildLivePanelKey('twitch:rodil', 'profile-2');
    const keyIso = buildLivePanelKey('kick:yoda', null);
    assert.notEqual(key1, key2);
    assert.deepEqual(parseLivePanelKey(key1), { profileKey: 'profile-1', channelId: 'twitch:rodil' });
    assert.deepEqual(parseLivePanelKey(key2), { profileKey: 'profile-2', channelId: 'twitch:rodil' });
    assert.deepEqual(parseLivePanelKey(keyIso), { profileKey: LIVES_ISOLATED_PROFILE_KEY, channelId: 'kick:yoda' });
    assert.equal(parseLivePanelKey('twitch:rodil'), null);

    const cfg = validateAndNormalizeConfig({
      version: 1,
      activeGameId: 'pokeidle',
      globalMuted: false,
      profiles: [
        { id: 'profile-1', label: 'P1', partition: 'persist:profile-1' },
        { id: 'profile-2', label: 'P2', partition: 'persist:profile-2' },
      ],
      games: [
        { id: 'pokeidle', name: 'PokeIdle', url: 'https://pokeidle.io/', profileIds: ['profile-1', 'profile-2'], layoutMode: 'grid-2' },
      ],
      lives: {
        layoutMode: 'mini',
        muteByDefault: true,
        maxOpenStreams: 6,
        sessionProfileId: 'profile-1',
        pinnedChannels: [],
        pointsSchema: 2,
        pointsByChannel: { 'twitch:rodil': 710 },
        pointsByProfile: {
          'profile-1': { 'twitch:Rodil': 710, 'kick:yoda': 290 },
          'profile-2': { 'twitch:rodil': 140, 'kick:yoda': 50 },
          'deleted-profile': { 'twitch:rodil': 999 },
        },
      },
    });

    assert.deepEqual(cfg.lives?.pointsByProfile, {
      'profile-1': { 'twitch:rodil': 710, 'kick:yoda': 290 },
      'profile-2': { 'twitch:rodil': 140, 'kick:yoda': 50 },
    });
    assert.deepEqual(
      resolvePointsByChannelForProfile(cfg.lives!, 'profile-1', 'profile-1'),
      { 'twitch:rodil': 710, 'kick:yoda': 290 },
    );
    assert.deepEqual(
      resolvePointsByChannelForProfile(cfg.lives!, 'profile-2', 'profile-1'),
      { 'twitch:rodil': 140, 'kick:yoda': 50 },
    );
    assert.deepEqual(
      resolvePointsByChannelForProfile(cfg.lives!, null, 'profile-1'),
      {},
    );
  });
});

describe('channel points label parsing', () => {
  // eslint-disable-next-line no-eval
  const parse = eval(POINTS_PARSE_SOURCE) as (t: unknown) => number | null;
  it('reads plain, grouped and abbreviated balances', () => {
    assert.equal(parse('1234'), 1234);
    assert.equal(parse('1.234'), 1234);
    assert.equal(parse('12,3K'), 12300);
    assert.equal(parse('1.2k'), 1200);
    assert.equal(parse('1,2 mil pontos'), 1200);
    assert.equal(parse('3M'), 3000000);
    assert.equal(parse('Saldo: 850 pontos'), 850);
    assert.equal(parse('5 minutes'), 5);
    assert.equal(parse('sem numero'), null);
    assert.equal(parse(null), null);
  });

  it('parses read-only Twitch GQL batch balances and cheapest active reward cost', () => {
    const map = parseTwitchPointsBatchResponse({
      data: {
        users: [
          {
            login: 'Rodil',
            channel: {
              self: { communityPoints: { balance: 710 } },
              communityPointsSettings: {
                customRewards: [
                  { title: 'Disabled cheap', cost: 50, isEnabled: false, isPaused: false, isInStock: true },
                  { title: 'Paused cheap', cost: 100, isEnabled: true, isPaused: true, isInStock: true },
                  { title: 'Out of stock', cost: 150, isEnabled: true, isPaused: false, isInStock: false },
                  { title: 'XP 3h', cost: 800, isEnabled: true, isPaused: false, isInStock: true },
                  { title: 'XP 1h', cost: 350, isEnabled: true, isPaused: false, isInStock: true },
                ],
              },
            },
          },
          {
            login: 'kennzy',
            channel: {
              self: { communityPoints: { balance: 260 } },
              communityPointsSettings: { customRewards: [] },
            },
          },
          null,
        ],
      },
    });
    assert.deepEqual(map.get('rodil'), {
      balance: 710,
      minRewardCost: 350,
      minRewardTitle: 'XP 1h',
    });
    assert.deepEqual(map.get('kennzy'), { balance: 260 });
    assert.equal(map.size, 2);

    const channels: LiveChannel[] = [
      { id: 'twitch:a', platform: 'twitch', slug: 'a', name: 'A', url: 'https://www.twitch.tv/a', gameIds: ['pokeidle'], live: true, points: 240, minRewardCost: 500, pinned: false, source: 'auto', updatedAt: 1 },
      { id: 'twitch:b', platform: 'twitch', slug: 'b', name: 'B', url: 'https://www.twitch.tv/b', gameIds: ['pokeidle'], live: true, points: 220, minRewardCost: 250, pinned: false, source: 'auto', updatedAt: 1 },
    ];
    const picked = selectTargetLiveChannels(
      channels,
      { twitch: 'authenticated', kick: 'anonymous' },
      2,
      { strategy: 'nearest-redeem', redeemThresholds: { twitch: 300, kick: 200 } },
    );
    // Channel B needs only 30 pts to hit its real 250-pt reward; A needs 260 pts for its 500-pt reward.
    assert.deepEqual(picked.selected.map((c) => c.slug), ['b', 'a']);
  });
});
