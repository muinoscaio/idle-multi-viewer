import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateAndNormalizeConfig } from '../config/store';
import { computeLivePanelRects, LIVES_TOOLBAR_HEIGHT } from '../main/live-layout';
import { PANEL_HEADER_HEIGHT, TOP_BAR_HEIGHT } from '../main/layout';
import {
  buildLiveChannelId,
  isAllowedLiveExternalUrl,
  LIVES_PARTITION,
  parseInterceptableLiveChannelUrl,
  parseLiveChannelInput,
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
});
