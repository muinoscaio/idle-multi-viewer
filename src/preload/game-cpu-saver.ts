import { webFrame } from 'electron';

// Sandboxed game preload: runs at document-start BEFORE any game bundle
// (PixiJS, Phaser, Three.js, React, Vite) can cache window.requestAnimationFrame
// or instantiate Web Audio AudioContext instances.
const DOCUMENT_START_HOOK = `(() => {
  try {
    if (window.__idleHubCpuSaver || typeof window.requestAnimationFrame !== 'function') return;
    const origRAF = window.requestAnimationFrame.bind(window);
    const origCAF = window.cancelAnimationFrame.bind(window);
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
        const Orig = window[prop];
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
        window[prop] = Wrapped;
      } catch {}
    };
    wrapAudioCtor('AudioContext');
    wrapAudioCtor('webkitAudioContext');

    const flush = () => {
      timerId = null;
      nativePending = null;
      lastRun = window.performance ? window.performance.now() : Date.now();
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
      const now = window.performance ? window.performance.now() : Date.now();
      const delay = Math.max(0, Math.round(minInterval - (now - lastRun)));
      timerId = setTimeout(flush, delay);
    };

    window.requestAnimationFrame = function(cb) {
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

    window.cancelAnimationFrame = function(handle) {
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

    const ctrl = {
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
    Object.defineProperty(window, '__idleHubCpuSaver', {
      value: ctrl,
      configurable: false,
      enumerable: false,
      writable: false,
    });
  } catch {}
})();`;

try {
  void webFrame.executeJavaScript(DOCUMENT_START_HOOK).catch(() => {});
} catch {
  // ignore in restricted contexts
}
