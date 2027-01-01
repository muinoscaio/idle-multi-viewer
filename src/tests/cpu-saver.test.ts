import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as vm from 'node:vm';
import { validateAndNormalizeConfig } from '../config/store';
import {
  buildCpuSaverScript,
  effectiveCpuSaverMode,
  isCpuSaverMode,
  nextCpuSaverMode,
  normalizeCpuSaverMode,
  PAUSE_ANIMATIONS_CSS,
  resolvePanelCpuPlan,
} from '../shared/cpu-saver';
import { configFromOldVersion } from './fixtures';

describe('cpu saver', () => {
  it('validates, normalizes and cycles CPU saver modes cleanly', () => {
    assert.equal(isCpuSaverMode('balanced'), true);
    assert.equal(isCpuSaverMode('eco'), true);
    assert.equal(isCpuSaverMode('ultra'), true);
    assert.equal(isCpuSaverMode('off'), true);
    assert.equal(isCpuSaverMode('turbo'), false);

    assert.equal(normalizeCpuSaverMode('eco'), 'eco');
    assert.equal(normalizeCpuSaverMode('invalid'), 'balanced');

    assert.equal(nextCpuSaverMode('balanced'), 'eco');
    assert.equal(nextCpuSaverMode('eco'), 'ultra');
    assert.equal(nextCpuSaverMode('ultra'), 'off');
    assert.equal(nextCpuSaverMode('off'), 'balanced');

    assert.equal(effectiveCpuSaverMode('ultra', 'eco'), 'ultra');
    assert.equal(effectiveCpuSaverMode(undefined, 'eco'), 'eco');
    assert.equal(effectiveCpuSaverMode(undefined, undefined), 'balanced');
  });

  it('computes safe FPS and CSS pause plans for visible, hidden and keepBackgroundFps games', () => {
    // Balanced: full FPS when visible, 2 FPS + pause CSS when hidden
    assert.deepEqual(resolvePanelCpuPlan({ mode: 'balanced', visible: true }), {
      mode: 'balanced',
      targetFps: null,
      pauseCssAnimations: false,
      suspendAudio: false,
    });
    assert.deepEqual(resolvePanelCpuPlan({ mode: 'balanced', visible: false, muted: true }), {
      mode: 'balanced',
      targetFps: 2,
      pauseCssAnimations: true,
      suspendAudio: true,
    });

    // keepBackgroundFps protects physics/rAF-dependent games in background
    assert.deepEqual(
      resolvePanelCpuPlan({ mode: 'balanced', visible: false, keepBackgroundFps: true }),
      { mode: 'balanced', targetFps: 30, pauseCssAnimations: false, suspendAudio: false },
    );
    assert.deepEqual(
      resolvePanelCpuPlan({ mode: 'eco', visible: false, keepBackgroundFps: true, muted: true }),
      { mode: 'eco', targetFps: 15, pauseCssAnimations: true, suspendAudio: true },
    );

    // Eco & Ultra visible caps
    assert.deepEqual(resolvePanelCpuPlan({ mode: 'eco', visible: true }), {
      mode: 'eco',
      targetFps: 20,
      pauseCssAnimations: false,
      suspendAudio: false,
    });
    assert.deepEqual(resolvePanelCpuPlan({ mode: 'ultra', visible: true }), {
      mode: 'ultra',
      targetFps: 10,
      pauseCssAnimations: false,
      suspendAudio: false,
    });
    assert.deepEqual(resolvePanelCpuPlan({ mode: 'ultra', visible: false }), {
      mode: 'ultra',
      targetFps: 0.5,
      pauseCssAnimations: true,
      suspendAudio: false,
    });

    // Off disables FPS throttling while still honoring mute audio suspension
    assert.deepEqual(resolvePanelCpuPlan({ mode: 'off', visible: false, muted: true }), {
      mode: 'off',
      targetFps: null,
      pauseCssAnimations: false,
      suspendAudio: true,
    });

    assert.ok(!PAUSE_ANIMATIONS_CSS.includes('animation-play-state: paused'));
    assert.ok(PAUSE_ANIMATIONS_CSS.includes('animation-duration: 0.001ms'));
    assert.ok(PAUSE_ANIMATIONS_CSS.includes('animation-iteration-count: 1'));
  });

  it('injects an idempotent rAF pacer that paces frames, honors cancelAnimationFrame and restores native rAF', () => {
    let now = 1000;
    let nextNativeId = 1;
    let nextTimerId = 1;
    const nativeCallbacks = new Map<number, (ts: number) => void>();
    const timerCallbacks = new Map<number, { fn: () => void; delay: number }>();

    const sandbox: Record<string, unknown> = {
      performance: { now: () => now },
      document: { querySelectorAll: () => [] },
      requestAnimationFrame: (cb: (ts: number) => void) => {
        const id = nextNativeId++;
        nativeCallbacks.set(id, cb);
        return id;
      },
      cancelAnimationFrame: (id: number) => {
        nativeCallbacks.delete(id);
      },
      setTimeout: (fn: () => void, delay = 0) => {
        const id = nextTimerId++;
        timerCallbacks.set(id, { fn, delay });
        return id;
      },
      clearTimeout: (id: number) => {
        timerCallbacks.delete(id);
      },
    };
    sandbox.window = sandbox;

    const ctx = vm.createContext(sandbox);

    // Install at 2 FPS (500ms interval)
    vm.runInContext(buildCpuSaverScript(2), ctx);
    const ctrl = (sandbox as { __idleHubCpuSaver: { getFps: () => number | null } })
      .__idleHubCpuSaver;
    assert.equal(ctrl.getFps(), 2);

    const ran: number[] = [];
    const req = sandbox.requestAnimationFrame as (cb: (ts: number) => void) => number;
    const cancel = sandbox.cancelAnimationFrame as (id: number) => void;

    const id1 = req((ts) => ran.push(ts));
    const id2 = req((ts) => ran.push(ts + 1));
    cancel(id2);
    assert.equal(nativeCallbacks.size, 0, 'paced frames should use timer rather than 60Hz native rAF');
    assert.equal(timerCallbacks.size, 1);

    // Flush the first paced frame
    const [firstTimer] = [...timerCallbacks.values()];
    timerCallbacks.clear();
    now += firstTimer.delay;
    firstTimer.fn();
    assert.deepEqual(ran, [now]);
    assert.ok(id1 > 0);

    // Next frame should wait ~500ms
    const id3 = req((ts) => ran.push(ts));
    assert.ok(id3 > id1);
    const [secondTimer] = [...timerCallbacks.values()];
    assert.equal(secondTimer.delay, 500);

    // Switching back to native (null) cancels the slow 500ms timer and flushes immediately via native rAF
    vm.runInContext(buildCpuSaverScript(null), ctx);
    assert.equal(ctrl.getFps(), null);
    assert.equal(timerCallbacks.size, 0);
    assert.equal(nativeCallbacks.size, 1);

    const [nativeFlush] = [...nativeCallbacks.values()];
    nativeCallbacks.clear();
    now += 16;
    nativeFlush(now);
    assert.equal(ran.length, 2);
  });

  it('persists global and per-game cpuSaverMode safely in config store', () => {
    const base = configFromOldVersion();
    const normalized = validateAndNormalizeConfig({
      ...base,
      cpuSaverMode: 'eco',
      games: base.games.map((g) =>
        g.id === 'pokeidle' ? { ...g, cpuSaverMode: 'ultra' } : g,
      ),
    });
    assert.equal(normalized.cpuSaverMode, 'eco');
    assert.equal(
      normalized.games.find((g) => g.id === 'pokeidle')?.cpuSaverMode,
      'ultra',
    );

    const invalid = validateAndNormalizeConfig({
      ...base,
      cpuSaverMode: 'bogus',
      games: base.games.map((g) =>
        g.id === 'pokeidle' ? { ...g, cpuSaverMode: 'bogus' } : g,
      ),
    });
    assert.equal(invalid.cpuSaverMode, undefined);
    assert.equal(
      invalid.games.find((g) => g.id === 'pokeidle')?.cpuSaverMode,
      undefined,
    );
  });
});
