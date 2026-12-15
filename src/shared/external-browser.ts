import * as path from 'node:path';

export interface ExternalBrowserBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ExternalBrowserId = 'chrome' | 'edge' | 'brave' | 'chromium';

export function sanitizeProfileSlug(profileId: string): string {
  const safe = profileId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return safe || 'profile-1';
}

export function resolveExternalProfileDir(
  userDataDir: string,
  browserId: ExternalBrowserId,
  profileId: string,
): string {
  const slug = sanitizeProfileSlug(profileId);
  return path.join(userDataDir, 'browser-profiles', browserId, slug);
}

export function buildExternalBrowserArgs(options: {
  url: string;
  profileDir: string;
  bounds?: ExternalBrowserBounds;
  muted?: boolean;
  normalWindow?: boolean;
}): string[] {
  const args = [
    `--user-data-dir=${options.profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
  ];

  if (options.bounds) {
    const x = Math.round(options.bounds.x);
    const y = Math.round(options.bounds.y);
    const width = Math.max(360, Math.round(options.bounds.width));
    const height = Math.max(280, Math.round(options.bounds.height));
    args.push(`--window-position=${x},${y}`, `--window-size=${width},${height}`);
  }

  if (options.muted) {
    args.push('--mute-audio');
  }

  args.push(options.normalWindow ? options.url : `--app=${options.url}`);
  return args;
}
