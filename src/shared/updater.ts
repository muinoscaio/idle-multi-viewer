export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'up-to-date'
  | 'error';

export interface UpdateSnapshot {
  currentVersion: string;
  latestVersion: string | null;
  status: UpdateStatus;
  releaseUrl: string;
  releaseNotes: string | null;
  assetName: string | null;
  downloadPercent: number;
  error: string | null;
}

export interface GithubReleaseAsset {
  name: string;
  browser_download_url: string;
  size?: number;
}

export const GITHUB_REPO = 'muinoscaio/idle-multi-viewer';
export const GITHUB_RELEASES_LATEST_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RELEASES_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;

export function normalizeSemver(raw: string): [number, number, number] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/i.exec(raw.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * Returns > 0 if `latest` is newer than `current`, 0 if equal, < 0 if older.
 */
export function compareSemver(latest: string, current: string): number {
  const a = normalizeSemver(latest);
  const b = normalizeSemver(current);
  if (!a || !b) return 0;
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

export function isTrustedGithubDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'github.com' ||
      host === 'objects.githubusercontent.com' ||
      host === 'release-assets.githubusercontent.com' ||
      host.endsWith('.githubusercontent.com')
    );
  } catch {
    return false;
  }
}

/** The per-game copies (Idle-Multi-Viewer-huntera-Setup-Win64.exe) are for first installs, not updates. */
function isGameCopy(name: string): boolean {
  return /^Idle-Multi-Viewer-[a-z][a-z0-9]*-(Setup-Win64\.exe|Linux-x86_64\.AppImage)$/i.test(name);
}

export function selectReleaseAsset(
  assets: readonly GithubReleaseAsset[],
  platform: NodeJS.Platform,
  isWindowsPortable: boolean,
): GithubReleaseAsset | null {
  const valid = assets.filter(
    (asset) =>
      typeof asset.name === 'string' &&
      typeof asset.browser_download_url === 'string' &&
      isTrustedGithubDownloadUrl(asset.browser_download_url) &&
      !isGameCopy(asset.name),
  );

  if (platform === 'win32') {
    const portable = valid.find((a) => /portable.*win64\.exe$/i.test(a.name));
    const setup = valid.find((a) => /setup.*win64\.exe$/i.test(a.name));
    if (isWindowsPortable) return portable ?? setup ?? null;
    return setup ?? portable ?? null;
  }

  if (platform === 'linux') {
    return valid.find((a) => /\.AppImage$/i.test(a.name)) ?? null;
  }

  if (platform === 'darwin') {
    return valid.find((a) => /\.dmg$/i.test(a.name)) ?? null;
  }

  return null;
}

export interface LinuxAppImageEnvCheck {
  hasFuseDevice: boolean;
  hasLibFuse2: boolean;
  noNewPrivs: boolean;
  appArmorRestrictsUserNs: boolean;
  parentUsedNoSandbox: boolean;
}

export interface LinuxAppImageLaunchPlan {
  args: string[];
  extractAndRun: boolean;
}

/**
 * Decides safe launch flags for a downloaded Linux AppImage so auto-update works
 * on Ubuntu 22.04/24.04+ (missing libfuse2 or AppArmor userns restrictions) and
 * inside NoNewPrivs environments where SUID fusermount cannot run.
 */
export function buildLinuxAppImageLaunchPlan(
  check: LinuxAppImageEnvCheck,
): LinuxAppImageLaunchPlan {
  const extractAndRun =
    !check.hasFuseDevice || !check.hasLibFuse2 || check.noNewPrivs;
  const args: string[] = [];
  if (check.appArmorRestrictsUserNs || check.parentUsedNoSandbox) {
    args.push('--no-sandbox');
  }
  return { args, extractAndRun };
}
