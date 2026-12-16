import * as fs from 'node:fs';
import * as path from 'node:path';
import { BaseWindow, Menu, nativeImage, Notification, Tray } from 'electron';

export interface AppTrayActions {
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
      this.tray.setToolTip('Idle Multi-Viewer — jogos e lives ativos');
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
      try {
        if (process.platform === 'win32' && this.tray) {
          this.tray.displayBalloon({
            title: 'Idle Multi-Viewer em segundo plano',
            content:
              'Seus jogos e lives continuam rodando na bandeja. Clique no ícone para reabrir ou com o botão direito para sair.',
          });
        } else if (Notification.isSupported()) {
          new Notification({
            title: 'Idle Multi-Viewer na bandeja',
            body: 'Seus jogos e lives continuam rodando em segundo plano. Clique no ícone da bandeja para voltar.',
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
    const isVisible = !this.window.isDestroyed() && this.window.isVisible() && !this.window.isMinimized();
    const muted = this.actions.isGlobalMuted();

    const menu = Menu.buildFromTemplate([
      {
        label: isVisible ? 'Ocultar para a bandeja' : 'Mostrar Idle Multi-Viewer',
        click: () => this.toggleWindow(),
      },
      { type: 'separator' },
      {
        label: muted ? '🔊 Ativar áudio global' : '🔇 Mutar áudio global',
        click: () => this.actions.onToggleGlobalMute(),
      },
      {
        label: '💤 Economizar RAM (hibernar inativos)',
        click: () => {
          void this.actions.onHibernateInactive();
        },
      },
      {
        label: '↻ Verificar atualizações',
        click: () => {
          this.showWindow();
          this.actions.onCheckUpdates();
        },
      },
      { type: 'separator' },
      {
        label: 'Sair completamente',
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
