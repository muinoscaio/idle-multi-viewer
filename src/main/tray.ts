import * as fs from 'node:fs';
import * as path from 'node:path';
import { BaseWindow, Menu, nativeImage, Notification, Tray } from 'electron';
import { TRAY_STRINGS, type AppLanguage } from '../shared/i18n';

export interface AppTrayActions {
  getLanguage: () => AppLanguage;
  isGlobalMuted: () => boolean;
  onToggleGlobalMute: () => void;
  onHibernateInactive: () => Promise<number>;
  onCheckUpdates: () => void;
  onQuit: () => void;
}

function resolveTrayIconPath(): string | null {
  const candidates = [
    path.join(__dirname, '../assets/icon.png'),
    path.join(__dirname, '../../build/icon.png'),
    path.join(process.cwd(), 'build/icon.png'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // ignore
    }
  }
  return null;
}

export class AppTray {
  private tray: Tray | null = null;
  private hideHintShown = false;

  constructor(
    private readonly window: BaseWindow,
    private readonly actions: AppTrayActions,
  ) {
    this.init();
  }

  private init(): void {
    const iconPath = resolveTrayIconPath();
    if (!iconPath) return;

    try {
      const image = nativeImage.createFromPath(iconPath).resize({ width: 20, height: 20 });
      this.tray = new Tray(image);
      this.tray.setToolTip(TRAY_STRINGS[this.actions.getLanguage()].tooltip);
      this.tray.on('click', () => this.toggleWindow());
      this.tray.on('double-click', () => this.showWindow());
      this.refreshMenu();
    } catch {
      this.tray = null;
    }
  }

  get available(): boolean {
    return this.tray !== null;
  }

  showWindow(): void {
    if (this.window.isDestroyed()) return;
    if (this.window.isMinimized()) this.window.restore();
    this.window.show();
    this.window.focus();
    this.refreshMenu();
  }

  hideToTray(notifyFirstTime = true): void {
    if (this.window.isDestroyed()) return;
    this.window.hide();
    this.refreshMenu();

    if (notifyFirstTime && !this.hideHintShown) {
      this.hideHintShown = true;
      const strings = TRAY_STRINGS[this.actions.getLanguage()];
      try {
        if (process.platform === 'win32' && this.tray) {
          this.tray.displayBalloon({
            title: strings.balloonTitle,
            content: strings.balloonBody,
          });
        } else if (Notification.isSupported()) {
          new Notification({
            title: strings.notifyTitle,
            body: strings.notifyBody,
            silent: true,
          }).show();
        }
      } catch {
        // ignore notification errors on headless/restricted desktops
      }
    }
  }

  toggleWindow(): void {
    if (this.window.isDestroyed()) return;
    if (this.window.isVisible() && !this.window.isMinimized()) {
      this.hideToTray(false);
    } else {
      this.showWindow();
    }
  }

  refreshMenu(): void {
    if (!this.tray) return;
    const strings = TRAY_STRINGS[this.actions.getLanguage()];
    this.tray.setToolTip(strings.tooltip);
    const isVisible = !this.window.isDestroyed() && this.window.isVisible() && !this.window.isMinimized();
    const muted = this.actions.isGlobalMuted();

    const menu = Menu.buildFromTemplate([
      {
        label: isVisible ? strings.hideToTray : strings.showApp,
        click: () => this.toggleWindow(),
      },
      { type: 'separator' },
      {
        label: muted ? strings.unmuteGlobal : strings.muteGlobal,
        click: () => this.actions.onToggleGlobalMute(),
      },
      {
        label: strings.hibernateRam,
        click: () => {
          void this.actions.onHibernateInactive();
        },
      },
      {
        label: strings.checkUpdates,
        click: () => {
          this.showWindow();
          this.actions.onCheckUpdates();
        },
      },
      { type: 'separator' },
      {
        label: strings.quitAll,
        click: () => this.actions.onQuit(),
      },
    ]);

    this.tray.setContextMenu(menu);
  }

  dispose(): void {
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
  }
}
