import * as fs from 'node:fs';
import * as path from 'node:path';
import type { DetectedProfileAccount, DetectedProfileAccounts } from '../shared/profile-accounts';
import type { ProfileConfig } from '../shared/types';

/**
 * Best-effort scan of a profile partition's saved browser data (IndexedDB and
 * Local/Session Storage LevelDB files) for email addresses stored by a game.
 * Only some games keep the account email on disk (e.g. Firebase-based logins);
 * the rest keep only a session token, so nothing is found for them.
 */

const MAX_FILE_BYTES = 32 * 1024 * 1024;
const MAX_BYTES_PER_PROFILE = 96 * 1024 * 1024;
const EMAIL_RE = /[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const ORIGIN_RE = /_https?:\/\/([a-z0-9.-]+)/gi;
const INDEXED_DB_DIR_RE = /^https?_((?:[a-z0-9-]+\.)*[a-z0-9-]+)_\d+\.indexeddb\.leveldb$/i;
const JUNK_DOMAIN_SUFFIXES = [
  'googleusercontent.com',
  'sentry.io',
  'w3.org',
  'schema.org',
  'example.com',
  'example.org',
  'example.net',
];

function isPlausibleEmail(email: string): boolean {
  const at = email.lastIndexOf('@');
  const local = email.slice(0, at);
  const domain = email.slice(at + 1).toLowerCase();
  if (/^[\d.]+$/.test(local)) return false;
  if (!/\.[a-z]{2,}$/.test(domain)) return false;
  return !JUNK_DOMAIN_SUFFIXES.some((suffix) => domain === suffix || domain.endsWith(`.${suffix}`));
}

function emailsInText(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(EMAIL_RE)) {
    const email = match[0].toLowerCase();
    if (isPlausibleEmail(email)) found.add(email);
  }
  return [...found];
}

/** Emails in a flat storage file, each attributed to the closest origin written before it. */
function emailsByNearbyOrigin(text: string): Map<string, Set<string>> {
  const origins = [...text.matchAll(ORIGIN_RE)].map((match) => ({ index: match.index, host: match[1].toLowerCase() }));
  const byHost = new Map<string, Set<string>>();
  if (origins.length === 0) return byHost;
  for (const match of text.matchAll(EMAIL_RE)) {
    const email = match[0].toLowerCase();
    if (!isPlausibleEmail(email)) continue;
    let host: string | undefined;
    for (const origin of origins) {
      if (origin.index > match.index) break;
      if (match.index - origin.index <= 8192) host = origin.host;
    }
    if (host === undefined) continue;
    const set = byHost.get(host) ?? new Set<string>();
    set.add(email);
    byHost.set(host, set);
  }
  return byHost;
}

function readFilesRecursive(dir: string, budget: { remaining: number }): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const texts: string[] = [];
  for (const entry of entries) {
    if (budget.remaining <= 0) break;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      texts.push(...readFilesRecursive(full, budget));
    } else if (entry.isFile()) {
      try {
        const { size } = fs.statSync(full);
        if (size > MAX_FILE_BYTES || size > budget.remaining) continue;
        budget.remaining -= size;
        texts.push(fs.readFileSync(full).toString('latin1'));
      } catch {
        // Locked or vanished mid-scan: skip this file.
      }
    }
  }
  return texts;
}

function scanPartitionDir(partitionDir: string): DetectedProfileAccount[] {
  const budget = { remaining: MAX_BYTES_PER_PROFILE };
  const byHost = new Map<string, Set<string>>();
  const add = (host: string, emails: Iterable<string>): void => {
    const set = byHost.get(host) ?? new Set<string>();
    for (const email of emails) set.add(email);
    byHost.set(host, set);
  };

  // IndexedDB: one directory per origin, named after its host.
  const indexedDbRoot = path.join(partitionDir, 'IndexedDB');
  let indexedDbDirs: string[] = [];
  try {
    indexedDbDirs = fs.readdirSync(indexedDbRoot);
  } catch {
    indexedDbDirs = [];
  }
  for (const dirName of indexedDbDirs) {
    const host = INDEXED_DB_DIR_RE.exec(dirName)?.[1]?.toLowerCase();
    if (host === undefined) continue;
    for (const text of readFilesRecursive(path.join(indexedDbRoot, dirName), budget)) {
      add(host, emailsInText(text));
    }
  }

  // Local/Session Storage: flat files where the origin precedes its keys.
  const flatDirs = [
    path.join(partitionDir, 'Local Storage', 'leveldb'),
    path.join(partitionDir, 'Session Storage'),
  ];
  for (const dir of flatDirs) {
    for (const text of readFilesRecursive(dir, budget)) {
      for (const [host, emails] of emailsByNearbyOrigin(text)) add(host, emails);
    }
  }

  return [...byHost.entries()]
    .map(([host, emails]) => ({ host, emails: [...emails].sort() }))
    .filter((account) => account.emails.length > 0)
    .sort((a, b) => a.host.localeCompare(b.host));
}

export function detectProfileAccounts(
  partitionsRoot: string,
  profiles: readonly Pick<ProfileConfig, 'id' | 'partition'>[],
): DetectedProfileAccounts[] {
  return profiles.map((profile) => {
    const dirName = profile.partition.replace(/^persist:/, '');
    if (!/^[A-Za-z0-9_-]+$/.test(dirName)) return { profileId: profile.id, accounts: [] };
    return { profileId: profile.id, accounts: scanPartitionDir(path.join(partitionsRoot, dirName)) };
  });
}
