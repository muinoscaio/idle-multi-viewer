import { app, type BaseWindow } from 'electron';
import { L } from '../shared/messages';
import { acquireInstanceLock } from './single-instance';
import { createMainWindow } from './window';

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// Keep RAM & disk footprint lean without pausing any idle game or live stream:
// - Disable BackForwardCache so Chromium doesn't retain frozen old page snapshots in RAM
// - Cap HTTP disk cache (100 MB) and media buffer cache (32 MB) per session
// - Cap per-renderer V8 old-space heap so multi-day idle tabs trigger GC proactively
app.commandLine.appendSwitch('disable-features', 'BackForwardCache');
// Games on high-refresh monitors would draw up to 144+ times per second each. Chromium divides the
// refresh rate down to roughly 60 FPS (144 Hz -> 72), easing the GPU; timers and game logic keep pace.
app.commandLine.appendSwitch('enable-features', 'ThrottleMainFrameTo60Hz');
app.commandLine.appendSwitch('disk-cache-size', String(100 * 1024 * 1024));
app.commandLine.appendSwitch('media-cache-size', String(32 * 1024 * 1024));
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=256');

// A second launch (e.g. clicking the icon while the hub sits in the tray) brings back the open hub:
// two hubs would share, and lock, the same logins.
if (!app.requestSingleInstanceLock()) {
  app.exit(0);
} else if (!acquireInstanceLock(app.getPath('userData'))) {
  // Another live hub holds the PID lock (e.g. a windowless tray process whose
  // Electron lock was already released). Yield instead of sharing profiles.
  app.releaseSingleInstanceLock();
  app.exit(0);
} else {
  let window: BaseWindow | undefined;
  app.on('second-instance', () => {
    if (!window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  });
  void app
    .whenReady()
    .then(() => {
      window = createMainWindow();
    })
    .catch((error: unknown) => {
      console.error(L`Falha ao iniciar o Idle Multi-Viewer`, error);
      app.exit(1);
    });
}
