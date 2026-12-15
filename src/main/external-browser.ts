import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { app, shell } from 'electron';
import { isValidHttpUrl } from '../config/store';

export interface ExternalBrowserLaunchResult {
  browserName: string;
  isolated: boolean;
  profileDir?: string;
}

interface BrowserCandidate {
  name: string;
  executablePath: string;
}

function getBrowserCandidates(): BrowserCandidate[] {
  if (process.platform === 'win32') {
    const programFiles = process.env.PROGRAMFILES || 'C:\\Program Files';
    const programFilesX86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
    const localAppData = process.env.LOCALAPPDATA || '';
    const list: BrowserCandidate[] = [
      { name: 'Google Chrome', executablePath: path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      { name: 'Google Chrome', executablePath: path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      { name: 'Microsoft Edge', executablePath: path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
      { name: 'Microsoft Edge', executablePath: path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
      { name: 'Brave', executablePath: path.join(programFiles, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe') },
    ];
    if (localAppData) {
      list.splice(
        2,
        0,
        { name: 'Google Chrome', executablePath: path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      );
      list.push({
        name: 'Brave',
        executablePath: path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      });
    }
    return list;
  }

  if (process.platform === 'darwin') {
    return [
      { name: 'Google Chrome', executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
      { name: 'Microsoft Edge', executablePath: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' },
      { name: 'Brave', executablePath: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' },
      { name: 'Chromium', executablePath: '/Applications/Chromium.app/Contents/MacOS/Chromium' },
    ];
  }

  return [
    { name: 'Google Chrome', executablePath: '/usr/bin/google-chrome' },
    { name: 'Google Chrome', executablePath: '/usr/bin/google-chrome-stable' },
    { name: 'Microsoft Edge', executablePath: '/usr/bin/microsoft-edge' },
    { name: 'Microsoft Edge', executablePath: '/usr/bin/microsoft-edge-stable' },
    { name: 'Brave', executablePath: '/usr/bin/brave-browser' },
    { name: 'Chromium', executablePath: '/usr/bin/chromium' },
    { name: 'Chromium', executablePath: '/usr/bin/chromium-browser' },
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

export function sanitizeProfileSlug(profileId: string): string {
  const safe = profileId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return safe || 'profile-1';
}

/**
 * Opens a game URL in the user's real installed Chrome/Edge/Brave browser using
 * an isolated `--user-data-dir` per profile (P1–P4) so Google Sign-In works
 * natively without colliding with the user's daily browser tabs or other profiles.
 */
export async function openProfileInExternalBrowser(options: {
  url: string;
  profileId: string;
  userDataDir?: string;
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
  const profileDir = path.join(baseDir, 'browser-profiles', sanitizeProfileSlug(options.profileId));
  fs.mkdirSync(profileDir, { recursive: true });

  const child = spawn(
    browser.executablePath,
    [
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      `--app=${options.url}`,
    ],
    {
      detached: true,
      stdio: 'ignore',
    },
  );
  child.unref();

  return {
    browserName: browser.name,
    isolated: true,
    profileDir,
  };
}
