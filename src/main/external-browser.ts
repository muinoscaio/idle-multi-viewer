import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { app, shell } from 'electron';
import { isValidHttpUrl } from '../config/store';
import {
  buildExternalBrowserArgs,
  resolveExternalProfileDir,
  type ExternalBrowserBounds,
  type ExternalBrowserId,
} from '../shared/external-browser';

export interface ExternalBrowserLaunchResult {
  browserName: string;
  isolated: boolean;
  profileDir?: string;
}

export interface BrowserCandidate {
  id: ExternalBrowserId;
  name: string;
  executablePath: string;
}

function getBrowserCandidates(): BrowserCandidate[] {
  if (process.platform === 'win32') {
    const programFiles = process.env.PROGRAMFILES || 'C:\\Program Files';
    const programFilesX86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
    const localAppData = process.env.LOCALAPPDATA || '';
    const list: BrowserCandidate[] = [
      { id: 'chrome', name: 'Google Chrome', executablePath: path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      { id: 'chrome', name: 'Google Chrome', executablePath: path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      { id: 'edge', name: 'Microsoft Edge', executablePath: path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
      { id: 'edge', name: 'Microsoft Edge', executablePath: path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
      { id: 'brave', name: 'Brave', executablePath: path.join(programFiles, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe') },
    ];
    if (localAppData) {
      list.splice(
        2,
        0,
        { id: 'chrome', name: 'Google Chrome', executablePath: path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      );
      list.push({
        id: 'brave',
        name: 'Brave',
        executablePath: path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      });
    }
    return list;
  }

  if (process.platform === 'darwin') {
    return [
      { id: 'chrome', name: 'Google Chrome', executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
      { id: 'edge', name: 'Microsoft Edge', executablePath: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' },
      { id: 'brave', name: 'Brave', executablePath: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' },
      { id: 'chromium', name: 'Chromium', executablePath: '/Applications/Chromium.app/Contents/MacOS/Chromium' },
    ];
  }

  return [
    { id: 'chrome', name: 'Google Chrome', executablePath: '/usr/bin/google-chrome' },
    { id: 'chrome', name: 'Google Chrome', executablePath: '/usr/bin/google-chrome-stable' },
    { id: 'edge', name: 'Microsoft Edge', executablePath: '/usr/bin/microsoft-edge' },
    { id: 'edge', name: 'Microsoft Edge', executablePath: '/usr/bin/microsoft-edge-stable' },
    { id: 'brave', name: 'Brave', executablePath: '/usr/bin/brave-browser' },
    { id: 'chromium', name: 'Chromium', executablePath: '/usr/bin/chromium' },
    { id: 'chromium', name: 'Chromium', executablePath: '/usr/bin/chromium-browser' },
  ];
}

export function findInstalledChromiumBrowser(): BrowserCandidate | null {
  for (const candidate of getBrowserCandidates()) {
    try {
      if (fs.existsSync(candidate.executablePath)) {
        return candidate;
      }
    } catch {
      // ignore inaccessible paths
    }
  }
  return null;
}

function spawnDetachedSafe(executablePath: string, args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const child = spawn(executablePath, args, {
        detached: true,
        stdio: 'ignore',
      });
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      child.once('error', () => done(false));
      child.once('spawn', () => {
        child.unref();
        done(true);
      });
    } catch {
      resolve(false);
    }
  });
}

export async function openProfileInExternalBrowser(options: {
  url: string;
  profileId: string;
  userDataDir?: string;
  bounds?: ExternalBrowserBounds;
  muted?: boolean;
  normalWindow?: boolean;
}): Promise<ExternalBrowserLaunchResult> {
  if (!isValidHttpUrl(options.url)) {
    throw new Error('URL inválida para abrir no navegador externo.');
  }

  const browser = findInstalledChromiumBrowser();
  if (!browser) {
    await shell.openExternal(options.url);
    return { browserName: 'navegador padrão', isolated: false };
  }

  const baseDir = options.userDataDir || app.getPath('userData');
  const profileDir = resolveExternalProfileDir(baseDir, browser.id, options.profileId);
  fs.mkdirSync(profileDir, { recursive: true });

  const args = buildExternalBrowserArgs({
    url: options.url,
    profileDir,
    bounds: options.bounds,
    muted: options.muted,
    normalWindow: options.normalWindow,
  });

  const spawned = await spawnDetachedSafe(browser.executablePath, args);
  if (!spawned) {
    await shell.openExternal(options.url);
    return { browserName: 'navegador padrão', isolated: false };
  }

  return {
    browserName: browser.name,
    isolated: true,
    profileDir,
  };
}
