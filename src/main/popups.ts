import type { BaseWindow, BrowserWindow, WebContents } from 'electron';
import { isValidHttpUrl } from '../config/store';
import { attachGoogle400Recovery, getCleanChromeUserAgent } from './sessions';

export function restrictWebNavigation(contents: WebContents): void {
  const restrictMainFrame = (event: Electron.Event & { isMainFrame: boolean; url: string }): void => {
    if (event.isMainFrame && event.url !== 'about:blank' && !isValidHttpUrl(event.url)) {
      event.preventDefault();
    }
  };
  contents.on('will-frame-navigate', restrictMainFrame);
  contents.on('will-redirect', restrictMainFrame);
}

export class PopupManager {
  private readonly windows = new Map<string, BrowserWindow>();

  constructor(private readonly parent: BaseWindow) {}

  watch(
    panelKey: string,
    contents: WebContents,
    partition: string,
    onChange: (hasPopup: boolean) => void,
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
    contents.setWindowOpenHandler(({ url }) => {
      if (url !== '' && url !== 'about:blank' && !isValidHttpUrl(url)) {
        return { action: 'deny' };
      }
      const popup = this.windows.get(panelKey);
      if (isValidHttpUrl(url) && popup && this.focusPopup(panelKey)) {
        void popup.loadURL(url).catch(() => {});
        return { action: 'deny' };
      }

      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          parent: this.parent,
          modal: false,
          width: 1100,
          height: 780,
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
      popup.webContents.setUserAgent(getCleanChromeUserAgent(popup.webContents.getUserAgent()));
      restrictWebNavigation(popup.webContents);
      attachGoogle400Recovery(popup.webContents);
      const childPopups = new Set<BrowserWindow>();
      popup.webContents.setWindowOpenHandler(({ url }) => {
        if (url !== '' && url !== 'about:blank' && !isValidHttpUrl(url)) {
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
        childPopup.webContents.setUserAgent(getCleanChromeUserAgent(childPopup.webContents.getUserAgent()));
        restrictWebNavigation(childPopup.webContents);
        attachGoogle400Recovery(childPopup.webContents);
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
