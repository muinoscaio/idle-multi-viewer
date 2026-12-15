import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateAndNormalizeConfig } from '../config/store';
import { computeLivePanelRects, LIVES_TOOLBAR_HEIGHT } from '../main/live-layout';
import { PANEL_HEADER_HEIGHT, TOP_BAR_HEIGHT } from '../main/layout';
import {
  buildLiveChannelId,
  LIVES_PARTITION,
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
});

describe('computeLivePanelRects', () => {
  const topOffset = TOP_BAR_HEIGHT + LIVES_TOOLBAR_HEIGHT;

  it('renders a compact pocket card when 1 stream is open in pocket mode', () => {
    const rects = computeLivePanelRects({
      width: 1600,
      height: 960,
      topOffset,
      panelHeaderHeight: PANEL_HEADER_HEIGHT,
      channelIds: ['twitch:gaules'],
      layoutMode: 'pocket',
      focusedChannelId: null,
    });

    assert.equal(rects.length, 1);
    assert.ok(rects[0].width < 1600);
    assert.ok(rects[0].height < 960 - topOffset);
    assert.ok(rects[0].y >= topOffset);
  });

  it('renders up to 6 non-overlapping tiles in pocket/grid modes', () => {
    const ids = ['twitch:a', 'twitch:b', 'kick:c', 'twitch:d', 'kick:e', 'twitch:f'];
    for (const layoutMode of ['pocket', 'grid'] as const) {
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

  it('expands focused channel to full usable area below toolbar', () => {
    const rects = computeLivePanelRects({
      width: 1600,
      height: 960,
      topOffset,
      panelHeaderHeight: PANEL_HEADER_HEIGHT,
      channelIds: ['twitch:a', 'kick:b'],
      layoutMode: 'pocket',
      focusedChannelId: 'kick:b',
    });

    assert.equal(rects.length, 1);
    assert.deepEqual(rects[0], {
      channelId: 'kick:b',
      x: 0,
      y: topOffset,
      width: 1600,
      height: 960 - topOffset,
      headerHeight: PANEL_HEADER_HEIGHT,
    });
  });
});

describe('config store lives support', () => {
  it('reserves persist:lives partition away from game profiles and preserves pinned channels', () => {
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
        layoutMode: 'grid',
        muteByDefault: true,
        maxOpenStreams: 6,
        pinnedChannels: [
          { platform: 'twitch', slug: 'Gaules', name: 'Gaules' },
          { platform: 'twitch', slug: 'gaules' }, // duplicate
          { platform: 'kick', slug: 'yuri-kc' },
        ],
      },
    });

    assert.notEqual(cfg.profiles[0].partition, LIVES_PARTITION);
    assert.equal(cfg.lives?.layoutMode, 'grid');
    assert.equal(cfg.lives?.maxOpenStreams, 6);
    assert.equal(cfg.lives?.pinnedChannels.length, 2);
  });
});
