export type CpuSaverMode = 'balanced' | 'eco' | 'ultra' | 'off';

export const CPU_SAVER_MODES: readonly CpuSaverMode[] = [
  'balanced',
  'eco',
  'ultra',
  'off',
] as const;

export const DEFAULT_CPU_SAVER_MODE: CpuSaverMode = 'balanced';

export interface PanelCpuPlan {
  /** Effective mode after per-game override -> global default. */
  mode: CpuSaverMode;
  /** Target requestAnimationFrame FPS, or null for native uncapped rendering. */
  targetFps: number | null;
  /** Whether to inject reversible CSS animation/transition pausing. */
  pauseCssAnimations: boolean;
  /** Whether to suspend Web Audio (AudioContext) while muted to stop background audio thread CPU. */
  suspendAudio: boolean;
}

export function isCpuSaverMode(value: unknown): value is CpuSaverMode {
  return (
    value === 'balanced' ||
    value === 'eco' ||
    value === 'ultra' ||
    value === 'off'
  );
}

export function normalizeCpuSaverMode(
  value: unknown,
  fallback: CpuSaverMode = DEFAULT_CPU_SAVER_MODE,
): CpuSaverMode {
  return isCpuSaverMode(value) ? value : fallback;
}

export function nextCpuSaverMode(current: CpuSaverMode): CpuSaverMode {
  const idx = CPU_SAVER_MODES.indexOf(current);
  return CPU_SAVER_MODES[(idx + 1) % CPU_SAVER_MODES.length];
}

export function effectiveCpuSaverMode(
  gameMode: CpuSaverMode | undefined,
  globalMode: CpuSaverMode | undefined,
): CpuSaverMode {
  if (isCpuSaverMode(gameMode)) return gameMode;
  if (isCpuSaverMode(globalMode)) return globalMode;
  return DEFAULT_CPU_SAVER_MODE;
}

/**
 * Computes safe visual throttling parameters for a game panel.
 * Only requestAnimationFrame and CSS animations are paced — setTimeout,
 * setInterval, WebSockets and network requests are NEVER throttled so idle
 * farming, drops and server heartbeats continue at 100% normal speed.
 */
export function resolvePanelCpuPlan(input: {
  mode: CpuSaverMode;
  visible: boolean;
  keepBackgroundFps?: boolean;
  muted?: boolean;
}): PanelCpuPlan {
  const { mode, visible, keepBackgroundFps = false, muted = false } = input;
  const suspendAudio = muted;
  if (mode === 'off') {
    return { mode, targetFps: null, pauseCssAnimations: false, suspendAudio };
  }

  if (visible) {
    switch (mode) {
      case 'balanced':
        return { mode, targetFps: null, pauseCssAnimations: false, suspendAudio };
      case 'eco':
        return { mode, targetFps: 20, pauseCssAnimations: false, suspendAudio };
      case 'ultra':
        // Never inject CSS animation overrides on a visible panel — modal/dialog
        // entrance keyframes must play normally while rAF is capped at 10 FPS.
        return { mode, targetFps: 10, pauseCssAnimations: false, suspendAudio };
    }
  }

  // Hidden panel (inactive tab, unfocused profile, modal/summary open, or minimized to tray)
  if (keepBackgroundFps) {
    switch (mode) {
      case 'balanced':
        return { mode, targetFps: 30, pauseCssAnimations: false, suspendAudio };
      case 'eco':
        return { mode, targetFps: 15, pauseCssAnimations: true, suspendAudio };
      case 'ultra':
        return { mode, targetFps: 5, pauseCssAnimations: true, suspendAudio };
    }
  }

  switch (mode) {
    case 'balanced':
      return { mode, targetFps: 2, pauseCssAnimations: true, suspendAudio };
    case 'eco':
      return { mode, targetFps: 1, pauseCssAnimations: true, suspendAudio };
    case 'ultra':
      return { mode, targetFps: 0.5, pauseCssAnimations: true, suspendAudio };
  }
}

/**
 * Reversible CSS injected ONLY while a panel is hidden to halt continuous
 * GPU/CPU repaints from infinite CSS @keyframes loops.
 *
 * Uses near-zero duration + single iteration instead of `animation-play-state: paused`
 * so any modal/dialog mounted while hidden jumps straight to its visible end frame
 * (opacity: 1) and fires `animationend` cleanly instead of freezing invisible at 0%.
 */
export const PAUSE_ANIMATIONS_CSS = `
  *, *::before, *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    animation-delay: 0ms !important;
    transition-duration: 0.001ms !important;
    transition-delay: 0ms !important;
  }
`;

/**
 * Builds an idempotent JS snippet that installs/updates:
 * 1. A non-invasive requestAnimationFrame pacer (works even when installed at
 *    document-start before PixiJS/Phaser/React cache requestAnimationFrame).
 * 2. A Web Audio (AudioContext) auto-suspender so muted game tabs stop burning
 *    20%+ CPU per tab on AudioOutputDevice threads mixing silence.
 */
export function buildCpuSaverScript(
  targetFps: number | null,
  suspendAudio = false,
): string {
  const fpsLiteral =
    typeof targetFps === 'number' && Number.isFinite(targetFps) && targetFps > 0 && targetFps < 60
      ? String(Math.round(targetFps * 100) / 100)
      : 'null';
  const suspendAudioLiteral = suspendAudio ? 'true' : 'false';

  return `(() => {
    const installOn = (win) => {
      try {
        if (!win || typeof win.requestAnimationFrame !== 'function') return;
        let ctrl = win.__idleHubCpuSaver;
        if (!ctrl) {
          const origRAF = win.requestAnimationFrame.bind(win);
          const origCAF = win.cancelAnimationFrame.bind(win);
          let targetFps = null;
          let audioSuspended = false;
          let nextId = 1;
          let lastRun = 0;
          let timerId = null;
          let nativePending = null;
          const queue = new Map();
          const nativeIds = new Map();
          const audioContexts = new Set();

          const applyAudioState = (ctx) => {
            try {
              if (!ctx || ctx.state === 'closed') {
                audioContexts.delete(ctx);
                return;
              }
              if (audioSuspended && ctx.state === 'running') {
                void ctx.suspend().catch(() => {});
              } else if (!audioSuspended && ctx.state === 'suspended') {
                void ctx.resume().catch(() => {});
              }
            } catch {}
          };

          const wrapAudioCtor = (prop) => {
            try {
              const Orig = win[prop];
              if (typeof Orig !== 'function' || Orig.__idleHubWrapped) return;
              const Wrapped = new Proxy(Orig, {
                construct(target, args, newTarget) {
                  const instance = Reflect.construct(target, args, newTarget);
                  audioContexts.add(instance);
                  if (audioSuspended) applyAudioState(instance);
                  return instance;
                },
              });
              Wrapped.__idleHubWrapped = true;
              win[prop] = Wrapped;
            } catch {}
          };
          wrapAudioCtor('AudioContext');
          wrapAudioCtor('webkitAudioContext');

          const flush = () => {
            timerId = null;
            nativePending = null;
            lastRun = win.performance ? win.performance.now() : Date.now();
            if (queue.size === 0) return;
            const batch = Array.from(queue.entries());
            queue.clear();
            const ts = lastRun;
            for (const [, cb] of batch) {
              try {
                cb(ts);
              } catch (err) {
                setTimeout(() => { throw err; }, 0);
              }
            }
          };

          const schedule = () => {
            if (queue.size === 0) return;
            if (targetFps === null) {
              if (timerId !== null) {
                clearTimeout(timerId);
                timerId = null;
              }
              if (nativePending === null) {
                nativePending = origRAF(() => flush());
              }
              return;
            }
            if (timerId !== null) return;
            const minInterval = 1000 / targetFps;
            const now = win.performance ? win.performance.now() : Date.now();
            const delay = Math.max(0, Math.round(minInterval - (now - lastRun)));
            timerId = setTimeout(flush, delay);
          };

          win.requestAnimationFrame = function(cb) {
            if (typeof cb !== 'function') return origRAF(cb);
            if (targetFps === null && queue.size === 0 && timerId === null) {
              const handle = nextId++;
              const nid = origRAF((ts) => {
                nativeIds.delete(handle);
                cb(ts);
              });
              nativeIds.set(handle, nid);
              return handle;
            }
            const handle = nextId++;
            queue.set(handle, cb);
            schedule();
            return handle;
          };

          win.cancelAnimationFrame = function(handle) {
            const nid = nativeIds.get(handle);
            if (nid !== undefined) {
              nativeIds.delete(handle);
              origCAF(nid);
              return;
            }
            queue.delete(handle);
            if (queue.size === 0) {
              if (timerId !== null) {
                clearTimeout(timerId);
                timerId = null;
              }
              if (nativePending !== null) {
                origCAF(nativePending);
                nativePending = null;
              }
            }
          };

          ctrl = {
            getFps: () => targetFps,
            isAudioSuspended: () => audioSuspended,
            setFps: (next) => {
              const normalized =
                typeof next === 'number' && Number.isFinite(next) && next > 0 && next < 60
                  ? next
                  : null;
              if (normalized === targetFps) return;
              targetFps = normalized;
              if (queue.size > 0) {
                if (timerId !== null) {
                  clearTimeout(timerId);
                  timerId = null;
                }
                schedule();
              }
            },
            setAudioSuspended: (next) => {
              const flag = Boolean(next);
              if (flag === audioSuspended) return;
              audioSuspended = flag;
              for (const ctx of Array.from(audioContexts)) {
                applyAudioState(ctx);
              }
            },
          };
          Object.defineProperty(win, '__idleHubCpuSaver', {
            value: ctrl,
            configurable: false,
            enumerable: false,
            writable: false,
          });
        }
        ctrl.setFps(${fpsLiteral});
        ctrl.setAudioSuspended(${suspendAudioLiteral});
      } catch {}
    };

    installOn(window);
    try {
      const frames = document.querySelectorAll('iframe');
      for (const frame of frames) {
        if (frame.contentWindow) installOn(frame.contentWindow);
      }
    } catch {}
  })();`;
}
