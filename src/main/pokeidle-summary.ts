import type { WebContents } from 'electron';
import {
  createPokeIdleTracker,
  ingestPokeIdleFrame,
  ingestPokeIdleStorage,
  POKEIDLE_SESSION_KEY_PREFIX,
  summarizePokeIdleTracker,
  type PokeIdleSummarySnapshot,
  type PokeIdleTracker,
} from '../shared/pokeidle';

const POLL_INTERVAL_MS = 5_000;
const ISOLATED_WORLD_ID = 1002;

/** Reads only the hunt-session counters; login tokens in localStorage are never touched. */
const READ_SESSIONS_SCRIPT = `(() => {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(${JSON.stringify(POKEIDLE_SESSION_KEY_PREFIX)})) {
      out[key] = localStorage.getItem(key);
    }
  }
  return out;
})()`;

function isPokeIdlePage(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'pokeidle.io' || host.endsWith('.pokeidle.io');
  } catch {
    return false;
  }
}

/** Passive, read-only tracker of the PokeIdle panels already open in the hub. */
export class PokeIdleSummaryManager {
  private readonly entries = new Map<string, { contents: WebContents; tracker: PokeIdleTracker }>();
  private timer: NodeJS.Timeout | null = null;
  private polling = false;
  private disposed = false;

  constructor(
    private readonly isVisible: () => boolean,
    private readonly onStateChange: () => void,
  ) {}

  get snapshot(): PokeIdleSummarySnapshot {
    const now = Date.now();
    const profiles: PokeIdleSummarySnapshot['profiles'] = {};
    for (const [profileId, { tracker }] of this.entries) {
      profiles[profileId] = summarizePokeIdleTracker(tracker, now);
    }
    return { profiles };
  }

  /** Call after the live-discovery observer, which owns enabling the debugger Network domain. */
  observe(profileId: string, contents: WebContents): void {
    if (this.disposed || contents.isDestroyed()) return;
    const tracker = createPokeIdleTracker(profileId);
    this.entries.set(profileId, { contents, tracker });

    const onMessage = (
      _event: Electron.Event,
      method: string,
      params: Record<string, unknown>,
    ): void => {
      if (method !== 'Network.webSocketFrameReceived') return;
      const payload = (params.response as { payloadData?: unknown } | undefined)?.payloadData;
      if (typeof payload === 'string') ingestPokeIdleFrame(tracker, payload);
    };
    contents.debugger.on('message', onMessage);
    contents.once('destroyed', () => {
      if (this.entries.get(profileId)?.contents === contents) this.entries.delete(profileId);
    });

    if (!this.timer) {
      this.timer = setInterval(() => void this.poll(), POLL_INTERVAL_MS);
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.entries.clear();
  }

  private async poll(): Promise<void> {
    if (this.polling || this.disposed || this.entries.size === 0) return;
    this.polling = true;
    try {
      await Promise.allSettled(
        [...this.entries.values()].map(async ({ contents, tracker }) => {
          if (contents.isDestroyed() || contents.isLoadingMainFrame() || contents.isCrashed()) return;
          if (!isPokeIdlePage(contents.getURL())) return;
          const raw: unknown = await Promise.race([
            contents.executeJavaScriptInIsolatedWorld(ISOLATED_WORLD_ID, [
              { code: READ_SESSIONS_SCRIPT },
            ]),
            new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS - 1_000, null)),
          ]);
          if (raw && typeof raw === 'object') {
            ingestPokeIdleStorage(tracker, raw as Record<string, string>);
          }
        }),
      );
    } finally {
      this.polling = false;
    }
    if (!this.disposed && this.isVisible()) this.onStateChange();
  }
}
