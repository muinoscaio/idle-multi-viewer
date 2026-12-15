import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { validateAndNormalizeConfig } from '../config/store';
import {
  buildExternalBrowserArgs,
  resolveExternalProfileDir,
  sanitizeProfileSlug,
} from '../shared/external-browser';

test('sanitizeProfileSlug and resolveExternalProfileDir isolate directories per browser and profile', () => {
  assert.equal(sanitizeProfileSlug('../Profile 2!!'), 'profile2');
  const chromeDir = resolveExternalProfileDir('/tmp/user-data', 'chrome', 'profile-1');
  const edgeDir = resolveExternalProfileDir('/tmp/user-data', 'edge', 'profile-1');
  assert.equal(chromeDir, path.join('/tmp/user-data', 'browser-profiles', 'chrome', 'profile-1'));
  assert.equal(edgeDir, path.join('/tmp/user-data', 'browser-profiles', 'edge', 'profile-1'));
  assert.notEqual(chromeDir, edgeDir);
});

test('buildExternalBrowserArgs builds grid bounds, mute and app/normal window flags cleanly', () => {
  const appArgs = buildExternalBrowserArgs({
    url: 'https://farmricochet.com/?ref=3mpxqi34',
    profileDir: '/tmp/p1',
    bounds: { x: 10.4, y: 20.6, width: 800, height: 450 },
    muted: true,
    normalWindow: false,
  });
  assert.deepEqual(appArgs, [
    '--user-data-dir=/tmp/p1',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-position=10,21',
    '--window-size=800,450',
    '--mute-audio',
    '--app=https://farmricochet.com/?ref=3mpxqi34',
  ]);

  const normalArgs = buildExternalBrowserArgs({
    url: 'https://farmricochet.com/?ref=3mpxqi34',
    profileDir: '/tmp/p1',
    normalWindow: true,
  });
  assert.equal(normalArgs[normalArgs.length - 1], 'https://farmricochet.com/?ref=3mpxqi34');
});

test('config store defaults Farm Ricochet to external Chrome/Edge mode and preserves explicit user override', () => {
  const defaultCfg = validateAndNormalizeConfig({});
  const farmDefault = defaultCfg.games.find((g) => g.id === 'farmricochet');
  const pokeDefault = defaultCfg.games.find((g) => g.id === 'pokeidle');
  assert.equal(farmDefault?.launchMode, 'external');
  assert.equal(pokeDefault?.launchMode, undefined);

  const overrideCfg = validateAndNormalizeConfig({
    ...defaultCfg,
    games: defaultCfg.games.map((g) =>
      g.id === 'farmricochet' ? { ...g, launchMode: 'embedded' as const } : g,
    ),
  });
  assert.equal(overrideCfg.games.find((g) => g.id === 'farmricochet')?.launchMode, 'embedded');
});
