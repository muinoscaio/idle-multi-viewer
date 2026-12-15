import { BaseWindow, BrowserWindow, session, type Session } from 'electron';
import {
  LIVES_PARTITION,
  type LiveAuthStatus,
  type LivePlatform,
} from '../shared/lives';
import { restrictWebNavigation } from './popups';
import { attachGoogle400Recovery, getCleanChromeUserAgent } from './sessions';

const configuredLiveSessions = new WeakSet<Session>();

export function getLivesSession(): Session {
  const liveSession = session.fromPartition(LIVES_PARTITION);
  if (!configuredLiveSessions.has(liveSession)) {
    const cleanUa = getCleanChromeUserAgent(liveSession.getUserAgent());
    liveSession.setUserAgent(cleanUa);

    liveSession.webRequest.onBeforeSendHeaders(
      {
        urls: [
          '*://*.google.com/*',
          '*://accounts.google.com/*',
          '*://*.gstatic.com/*',
          '*://*.twitch.tv/*',
          '*://*.kick.com/*',
        ],
      },
      (details, callback) => {
        const headers = { ...details.requestHeaders };
        headers['User-Agent'] = cleanUa;
        for (const headerName of Object.keys(headers)) {
          if (headerName.toLowerCase() === 'sec-ch-ua' && typeof headers[headerName] === 'string') {
            headers[headerName] = headers[headerName]
              .split(',')
              .filter((part) => !/electron/i.test(part))
              .join(',')
              .trim();
          }
        }
        callback({ requestHeaders: headers });
      },
    );

    const allowedPermissions = new Set([
      'storage-access',
      'clipboard-sanitized-write',
      'clipboard-read',
      'fullscreen',
    ]);
    liveSession.setPermissionRequestHandler((_contents, permission, callback) => {
      callback(allowedPermissions.has(permission));
    });
    liveSession.setPermissionCheckHandler((_contents, permission) =>
      allowedPermissions.has(permission),
    );
    configuredLiveSessions.add(liveSession);
  }
  return liveSession;
}

export async function checkPlatformAuth(platform: LivePlatform): Promise<LiveAuthStatus> {
  const liveSession = getLivesSession();
  try {
    if (platform === 'twitch') {
      const cookies = await liveSession.cookies.get({ domain: 'twitch.tv' });
      const hasAuthToken = cookies.some(
        (c) => c.name === 'auth-token' && typeof c.value === 'string' && c.value.trim().length > 8,
      );
      if (hasAuthToken) return 'authenticated';
      const hasLoginCookie = cookies.some(
        (c) => (c.name === 'login' || c.name === 'twilight-user') && c.value.trim().length > 0,
      );
      return hasLoginCookie ? 'authenticated' : 'anonymous';
    }

    const cookies = await liveSession.cookies.get({ domain: 'kick.com' });
    const sessionCookie = cookies.find(
      (c) =>
        c.name === 'session_token' &&
        typeof c.value === 'string' &&
        c.value.trim().length > 8,
    );
    if (sessionCookie) {
      // Confirm with Kick user endpoint using Bearer token (decoded from session_token) when reachable.
      try {
        const bearer = decodeURIComponent(sessionCookie.value);
        const res = await liveSession.fetch('https://kick.com/api/v1/user', {
          credentials: 'include',
          headers: { Authorization: `Bearer ${bearer}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(3500),
        });
        if (res.status === 401) return 'anonymous';
        if (res.ok) {
          const data = (await res.json()) as { id?: unknown; username?: unknown } | null;
          if (data && (data.id !== undefined || data.username)) return 'authenticated';
        }
      } catch {
        // Network/CF fallback to session_token presence
      }
      return 'authenticated';
    }
    return 'anonymous';
  } catch {
    return 'unknown';
  }
}

export async function checkAllLiveAuth(): Promise<Record<LivePlatform, LiveAuthStatus>> {
  const [twitch, kick] = await Promise.all([
    checkPlatformAuth('twitch'),
    checkPlatformAuth('kick'),
  ]);
  return { twitch, kick };
}

export class LiveAuthManager {
  private readonly loginWindows = new Map<LivePlatform, BrowserWindow>();

  constructor(private readonly parent: BaseWindow) {}

  async openLoginWindow(
    platform: LivePlatform,
    onAuthenticated?: (platform: LivePlatform) => void,
  ): Promise<LiveAuthStatus> {
    const existing = this.loginWindows.get(platform);
    if (existing && !existing.isDestroyed()) {
      if (existing.isMinimized()) existing.restore();
      existing.focus();
      return checkPlatformAuth(platform);
    }

    const liveSession = getLivesSession();
    const cleanUa = getCleanChromeUserAgent(liveSession.getUserAgent());
    const loginUrl =
      platform === 'twitch' ? 'https://www.twitch.tv/login' : 'https://kick.com/';
    const title =
      platform === 'twitch'
        ? 'Entrar na Twitch — Idle Multi-Viewer'
        : 'Entrar na Kick — Idle Multi-Viewer';

    return new Promise<LiveAuthStatus>((resolve) => {
      const win = new BrowserWindow({
        parent: this.parent,
        width: 560,
        height: 740,
        title,
        autoHideMenuBar: true,
        webPreferences: {
          session: liveSession,
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
        },
      });
      this.loginWindows.set(platform, win);
      win.webContents.setUserAgent(cleanUa);
      restrictWebNavigation(win.webContents);
      attachGoogle400Recovery(win.webContents);

      const childPopups = new Set<BrowserWindow>();
      win.webContents.setWindowOpenHandler(({ url }) => {
        if (url !== '' && url !== 'about:blank' && !/^https?:\/\//i.test(url)) {
          return { action: 'deny' };
        }
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            parent: win,
            modal: false,
            width: 520,
            height: 680,
            autoHideMenuBar: true,
            webPreferences: {
              session: liveSession,
              sandbox: true,
              contextIsolation: true,
              nodeIntegration: false,
            },
          },
        };
      });
      win.webContents.on('did-create-window', (child) => {
        childPopups.add(child);
        child.webContents.setUserAgent(cleanUa);
        restrictWebNavigation(child.webContents);
        attachGoogle400Recovery(child.webContents);
        child.once('closed', () => childPopups.delete(child));
      });
      win.on('page-title-updated', (event) => event.preventDefault());

      let settled = false;
      let pollTimer: NodeJS.Timeout | null = null;
      const finish = (status: LiveAuthStatus) => {
        if (settled) return;
        settled = true;
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        resolve(status);
      };

      const checkAndAutoClose = async () => {
        if (settled || win.isDestroyed()) return;
        const status = await checkPlatformAuth(platform);
        if (status === 'authenticated') {
          onAuthenticated?.(platform);
          finish('authenticated');
          if (!win.isDestroyed()) win.close();
        }
      };

      win.webContents.on('did-navigate', () => {
        void checkAndAutoClose();
      });
      win.webContents.on('did-navigate-in-page', () => {
        void checkAndAutoClose();
      });
      pollTimer = setInterval(() => {
        void checkAndAutoClose();
      }, 2000);

      win.once('closed', () => {
        for (const child of childPopups) {
          if (!child.isDestroyed()) child.destroy();
        }
        this.loginWindows.delete(platform);
        if (!settled) {
          void checkPlatformAuth(platform).then((status) => {
            if (status === 'authenticated') onAuthenticated?.(platform);
            finish(status);
          });
        }
      });

      void win.loadURL(loginUrl).catch((error: NodeJS.ErrnoException) => {
        if (error?.code === 'ERR_ABORTED') return;
        if (!win.isDestroyed()) win.destroy();
      });
    });
  }

  dispose(): void {
    for (const win of this.loginWindows.values()) {
      if (!win.isDestroyed()) win.destroy();
    }
    this.loginWindows.clear();
  }
}
