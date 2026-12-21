import {
  clipboard,
  Menu,
  shell,
  type BaseWindow,
  type BrowserWindow,
  type WebContents,
} from 'electron';
import { isExternalBrowserPopupUrl, isValidHttpUrl } from '../config/store';
import {
  parseInterceptableLiveChannelUrl,
  type LivePlatform,
} from '../shared/lives';
import { L } from '../shared/messages';
import {
  attachGoogle400Recovery,
  isGoogleEmbeddedRejectionUrl,
} from './sessions';

function attachPopupContextMenu(popup: BrowserWindow): void {
  popup.webContents.on('context-menu', () => {
    if (popup.isDestroyed() || popup.webContents.isDestroyed()) return;
    const currentUrl = popup.webContents.getURL();
    const canOpen = isValidHttpUrl(currentUrl);
    const menu = Menu.buildFromTemplate([
      {
        label: L`Abrir no navegador padrão`,
        enabled: canOpen,
        click: () => {
          if (canOpen) void shell.openExternal(currentUrl).catch(() => {});
        },
      },
      {
        label: L`Copiar endereço`,
        enabled: canOpen,
        click: () => {
          if (canOpen) clipboard.writeText(currentUrl);
        },
      },
      { type: 'separator' },
      {
        label: L`Recarregar`,
        click: () => {
          if (!popup.webContents.isDestroyed()) popup.webContents.reload();
        },
      },
    ]);
    menu.popup({ window: popup });
  });
}

function attachExternalBrowserHandoff(popup: BrowserWindow): void {
  let handedOff = false;
  const handoffIfNeeded = (url: string, event?: { preventDefault?: () => void }): void => {
    if (handedOff || !isExternalBrowserPopupUrl(url)) return;
    handedOff = true;
    event?.preventDefault?.();
    void shell.openExternal(url).catch(() => {});
    if (!popup.isDestroyed()) popup.close();
  };
  popup.webContents.on('will-navigate', (event, url) => handoffIfNeeded(url, event));
  popup.webContents.on('will-redirect', (event, url) => handoffIfNeeded(url, event));
  popup.webContents.on('did-navigate', (_event, url) => handoffIfNeeded(url));
}

export function restrictWebNavigation(contents: WebContents): void {
  const restrictMainFrame = (event: Electron.Event & { isMainFrame: boolean; url: string }): void => {
    if (event.isMainFrame && event.url !== 'about:blank' && !isValidHttpUrl(event.url)) {
      event.preventDefault();
    }
  };
  contents.on('will-frame-navigate', restrictMainFrame);
  contents.on('will-redirect', restrictMainFrame);
}

function parseWindowFeatures(features: string): { width?: number; height?: number } {
  const widthMatch = /(?:^|,)\s*width=(\d+)/i.exec(features);
  const heightMatch = /(?:^|,)\s*height=(\d+)/i.exec(features);
  const width = widthMatch ? Number(widthMatch[1]) : undefined;
  const height = heightMatch ? Number(heightMatch[1]) : undefined;
  return {
    width: width && Number.isFinite(width) && width >= 180 && width <= 1920 ? width : undefined,
    height: height && Number.isFinite(height) && height >= 120 && height <= 1200 ? height : undefined,
  };
}

export class PopupManager {
  private readonly windows = new Map<string, BrowserWindow>();

  constructor(private readonly parent: BaseWindow) {}

  watch(
    panelKey: string,
    contents: WebContents,
    partition: string,
    onChange: (hasPopup: boolean) => void,
    onLiveChannelUrl?: (channel: { platform: LivePlatform; slug: string; url: string }) => boolean,
    onGoogleBlocked?: () => void,
  ): void {
    const webPreferences = {
      partition,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInSubFrames: false,
      nodeIntegrationInWorker: false,
      webviewTag: false,
    };
    contents.setWindowOpenHandler(({ url, features }) => {
      if (url !== '' && url !== 'about:blank' && !isValidHttpUrl(url)) {
        return { action: 'deny' };
      }
      if (isExternalBrowserPopupUrl(url)) {
        void shell.openExternal(url).catch(() => {});
        return { action: 'deny' };
      }
      if (onLiveChannelUrl && isValidHttpUrl(url)) {
        const liveChannel = parseInterceptableLiveChannelUrl(url);
        if (liveChannel && onLiveChannelUrl(liveChannel)) {
          return { action: 'deny' };
        }
      }
      const popup = this.windows.get(panelKey);
      if (isValidHttpUrl(url) && popup && this.focusPopup(panelKey)) {
        void popup.loadURL(url).catch(() => {});
        return { action: 'deny' };
      }

      const requested = parseWindowFeatures(features ?? '');
      const isCompactPip =
        (url === '' || url === 'about:blank') &&
        requested.width !== undefined &&
        requested.width <= 720;

      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          parent: isCompactPip ? undefined : this.parent,
          alwaysOnTop: isCompactPip,
          modal: false,
          width: requested.width ?? 1100,
          height: requested.height ?? 780,
          autoHideMenuBar: true,
          webPreferences: {
            ...webPreferences,
            session: contents.session,
          },
        },
      };
    });

    contents.on('did-create-window', (popup) => {
      const previous = this.windows.get(panelKey);
      this.windows.set(panelKey, popup);
      restrictWebNavigation(popup.webContents);
      attachGoogle400Recovery(popup.webContents);
      attachPopupContextMenu(popup);
      attachExternalBrowserHandoff(popup);
      const watchPopupGoogleBlock = (targetWindow: BrowserWindow): void => {
        if (!onGoogleBlocked) return;
        let triggered = false;
        const inspect = (url: string): void => {
          if (triggered || !isGoogleEmbeddedRejectionUrl(url)) return;
          triggered = true;
          if (!targetWindow.isDestroyed()) targetWindow.close();
          onGoogleBlocked();
        };
        targetWindow.webContents.on('did-navigate', (_event, url) => inspect(url));
        targetWindow.webContents.on('did-redirect-navigation', (_event, url) => inspect(url));
      };
      watchPopupGoogleBlock(popup);
      const childPopups = new Set<BrowserWindow>();
      popup.webContents.setWindowOpenHandler(({ url }) => {
        if (url !== '' && url !== 'about:blank' && !isValidHttpUrl(url)) {
          return { action: 'deny' };
        }
        if (isExternalBrowserPopupUrl(url)) {
          void shell.openExternal(url).catch(() => {});
          return { action: 'deny' };
        }

        // OAuth callbacks use window.opener to return to the primary popup.
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            parent: popup,
            modal: false,
            width: 560,
            height: 700,
            autoHideMenuBar: true,
            webPreferences: {
              ...webPreferences,
              session: popup.webContents.session,
            },
          },
        };
      });
      popup.webContents.on('did-create-window', (childPopup) => {
        childPopups.add(childPopup);
        restrictWebNavigation(childPopup.webContents);
        attachGoogle400Recovery(childPopup.webContents);
        attachPopupContextMenu(childPopup);
        attachExternalBrowserHandoff(childPopup);
        watchPopupGoogleBlock(childPopup);
        childPopup.webContents.setWindowOpenHandler(({ url }) => {
          if (isValidHttpUrl(url)) void childPopup.loadURL(url).catch(() => {});
          return { action: 'deny' };
        });
        childPopup.once('closed', () => childPopups.delete(childPopup));
      });
      popup.once('closed', () => {
        for (const childPopup of childPopups) {
          if (!childPopup.isDestroyed()) childPopup.destroy();
        }
        if (this.windows.get(panelKey) !== popup) return;
        this.windows.delete(panelKey);
        onChange(false);
      });
      // A blank open needs its own window so the opener can set its location later.
      if (previous && !previous.isDestroyed()) previous.destroy();
      else onChange(true);
    });
  }

  focusPopup(panelKey: string): boolean {
    const popup = this.windows.get(panelKey);
    if (!popup || popup.isDestroyed()) return false;
    if (popup.isMinimized()) popup.restore();
    popup.focus();
    return true;
  }

  closePopup(panelKey: string): void {
    const popup = this.windows.get(panelKey);
    if (popup && !popup.isDestroyed()) popup.destroy();
  }
}
