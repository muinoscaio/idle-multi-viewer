import { app } from 'electron';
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
app.commandLine.appendSwitch('disk-cache-size', String(100 * 1024 * 1024));
app.commandLine.appendSwitch('media-cache-size', String(32 * 1024 * 1024));
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=256');

void app.whenReady().then(createMainWindow).catch((error: unknown) => {
  console.error('Falha ao iniciar o Idle Multi-Viewer', error);
  app.exit(1);
});
