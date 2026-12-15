import { app } from 'electron';
import { getCleanChromeUserAgent } from './sessions';
import { createMainWindow } from './window';

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// Cap per-renderer V8 heap so multi-day idle tabs trigger GC instead of ballooning RAM
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=256');
app.userAgentFallback = getCleanChromeUserAgent(app.userAgentFallback);

void app.whenReady().then(createMainWindow).catch((error: unknown) => {
  console.error('Falha ao iniciar o Idle Multi-Viewer', error);
  app.exit(1);
});
