import * as fs from 'node:fs';
import * as path from 'node:path';
import { isCpuSaverMode } from '../shared/cpu-saver';
import { normalizeLanguage } from '../shared/i18n';
import { normalizeHunteraAlertsConfig } from '../shared/huntera';
import { normalizeReminderTimers } from '../shared/timers';
import {
  buildLiveChannelId,
  DEFAULT_MAX_OPEN_LIVE_STREAMS,
  DEFAULT_REDEEM_THRESHOLDS,
  isLivePlatformFilter,
  isLiveSelectionStrategy,
  GAMES_WITH_LIVE_DISCOVERY,
  LIVES_ISOLATED_PROFILE_KEY,
  LIVES_PARTITION,
  MAX_OPEN_LIVE_STREAMS,
  OPTIONAL_TABS,
  type LiveLayoutMode,
  type LivePlatform,
  type LivesConfig,
  type PinnedLiveChannel,
} from '../shared/lives';
import {
  LAYOUT_MODES,
  type AppConfig,
  type AppTheme,
  type GameConfig,
  type LayoutMode,
  type ProfileConfig,
  type ProfileId,
} from '../shared/types';
import {
  createDefaultConfig,
  DEFAULT_GAMES,
  DEFAULT_LIVES_CONFIG,
  DEFAULT_PROFILES,
} from './defaults';
import { accountLimitFor } from '../shared/catalog';
import { isValidZoom } from '../shared/zoom';
import { CATALOG_TAB, isReservedShortcut, LIVES_TAB, normalizeShortcut } from '../shared/shortcuts';

/** Bump when stored channel-point values must be re-read. */
const POINTS_SCHEMA = 2;

const MAX_GAME_PROFILES = 8;
const VALID_LAYOUT_MODES = new Set<string>(LAYOUT_MODES);
const DEFAULT_GAMES_BY_ID = new Map<string, GameConfig>(
  DEFAULT_GAMES.map((game) => [game.id, game]),
);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Checks whether a string is a valid HTTP or HTTPS URL.
 * Rejects dangerous or local schemes such as `javascript:`, `file:`, or `data:`.
 */
export function isValidHttpUrl(candidate: unknown): candidate is string {
  if (typeof candidate !== 'string') {
    return false;
  }
  const trimmed = candidate.trim();
  if (!trimmed) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * External sites whose human verification (e.g. Cloudflare Turnstile on voting
 * portals like IdleHub.io) fails inside embedded Electron popups and must open
 * in the user's real default browser instead.
 */
const EXTERNAL_BROWSER_POPUP_HOSTS = new Set(['idlehub.io']);

export function isExternalBrowserPopupUrl(candidate: unknown): candidate is string {
  if (!isValidHttpUrl(candidate)) return false;
  try {
    const host = new URL(candidate).hostname.toLowerCase().replace(/^www\./, '');
    if (EXTERNAL_BROWSER_POPUP_HOSTS.has(host)) return true;
    for (const domain of EXTERNAL_BROWSER_POPUP_HOSTS) {
      if (host.endsWith(`.${domain}`)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function resolveUniquePartition(
  rawPartition: string | null,
  id: string,
  defaultPartition: string | undefined,
  seenPartitions: Set<string>,
): string {
  const validRaw =
    rawPartition &&
    rawPartition.startsWith('persist:') &&
    rawPartition !== LIVES_PARTITION &&
    rawPartition.slice('persist:'.length).trim().length > 0
      ? rawPartition
      : null;

  let candidate = validRaw ?? defaultPartition ?? `persist:${id}`;
  if (!seenPartitions.has(candidate)) {
    seenPartitions.add(candidate);
    return candidate;
  }

  const basePartition = `persist:${id}`;
  candidate = basePartition;
  let suffix = 2;
  while (seenPartitions.has(candidate)) {
    candidate = `${basePartition}-${suffix}`;
    suffix += 1;
  }
  seenPartitions.add(candidate);
  return candidate;
}

function normalizeProfiles(rawProfiles: unknown): ProfileConfig[] {
  if (!Array.isArray(rawProfiles)) {
    return DEFAULT_PROFILES.map((profile) => ({ ...profile }));
  }

  const seenIds = new Set<string>();
  const seenPartitions = new Set<string>();
  const normalized: ProfileConfig[] = [];

  for (const item of rawProfiles) {
    if (!isPlainObject(item)) {
      continue;
    }
    const id = asNonEmptyString(item.id);
    if (!id || seenIds.has(id)) {
      continue;
    }
    seenIds.add(id);

    const defaultMatch = DEFAULT_PROFILES.find((p) => p.id === id);
    const label = asNonEmptyString(item.label) ?? defaultMatch?.label ?? id;
    const rawPartition = asNonEmptyString(item.partition);
    const partition = resolveUniquePartition(
      rawPartition,
      id,
      defaultMatch?.partition,
      seenPartitions,
    );
    const hint =
      asNonEmptyString(item.chromeProfileHint) ?? defaultMatch?.chromeProfileHint;

    const profile: ProfileConfig = {
      id,
      label,
      partition,
    };
    if (hint) {
      profile.chromeProfileHint = hint;
    }
    normalized.push(profile);
  }

  if (normalized.length === 0) {
    return DEFAULT_PROFILES.map((profile) => ({ ...profile }));
  }

  return normalized;
}

function defaultLayoutForCount(count: number): LayoutMode {
  if (count <= 1) {
    return 'single-full';
  }
  if (count === 3) {
    return 'three-wide';
  }
  return 'grid-2x2';
}

function normalizeProfileIds(
  rawIds: unknown,
  validProfileIds: Set<string>,
  fallbackIds: readonly ProfileId[],
): ProfileId[] {
  const seen = new Set<string>();
  const result: ProfileId[] = [];

  if (Array.isArray(rawIds)) {
    for (const entry of rawIds) {
      const id = asNonEmptyString(entry);
      if (id && validProfileIds.has(id) && !seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    }
  }

  if (result.length === 0) {
    for (const fallbackId of fallbackIds) {
      if (validProfileIds.has(fallbackId) && !seen.has(fallbackId)) {
        seen.add(fallbackId);
        result.push(fallbackId);
      }
    }
  }

  if (result.length === 0) {
    const firstValid = validProfileIds.values().next().value;
    if (firstValid) {
      result.push(firstValid);
    }
  }

  return result;
}

function normalizeGame(
  rawGame: unknown,
  validProfileIds: Set<string>,
  seenGameIds: Set<string>,
): GameConfig | null {
  if (!isPlainObject(rawGame)) {
    return null;
  }

  const id = asNonEmptyString(rawGame.id);
  if (!id || seenGameIds.has(id)) {
    return null;
  }

  const defaultGame = DEFAULT_GAMES_BY_ID.get(id);
  const rawUrl = asNonEmptyString(rawGame.url);
  const url =
    rawUrl && isValidHttpUrl(rawUrl)
      ? rawUrl
      : defaultGame && isValidHttpUrl(defaultGame.url)
        ? defaultGame.url
        : null;

  if (!url) {
    return null;
  }

  seenGameIds.add(id);

  const name = asNonEmptyString(rawGame.name) ?? defaultGame?.name ?? id;

  // The catalog wins over the saved value, so a rule change reaches existing installs.
  const accountLimit = accountLimitFor(id);
  let maxProfiles = accountLimit;
  if (
    maxProfiles === undefined &&
    typeof rawGame.maxProfiles === 'number' &&
    Number.isInteger(rawGame.maxProfiles) &&
    rawGame.maxProfiles >= 1
  ) {
    maxProfiles = Math.min(rawGame.maxProfiles, MAX_GAME_PROFILES);
  } else if (maxProfiles === undefined && defaultGame?.maxProfiles !== undefined) {
    maxProfiles = Math.min(defaultGame.maxProfiles, MAX_GAME_PROFILES);
  }

  const fallbackProfiles = defaultGame?.profileIds ?? [];
  let profileIds = normalizeProfileIds(
    rawGame.profileIds,
    validProfileIds,
    fallbackProfiles,
  );

  // Someone already over a game's account limit keeps their profiles; only adding more is blocked.
  const effectiveMaxProfiles =
    accountLimit !== undefined ? MAX_GAME_PROFILES : (maxProfiles ?? MAX_GAME_PROFILES);
  if (profileIds.length > effectiveMaxProfiles) {
    profileIds = profileIds.slice(0, effectiveMaxProfiles);
  }

  const rawLayout = asNonEmptyString(rawGame.layoutMode);
  const layoutMode: LayoutMode =
    rawLayout && VALID_LAYOUT_MODES.has(rawLayout)
      ? (rawLayout as LayoutMode)
      : defaultGame?.layoutMode ?? defaultLayoutForCount(profileIds.length);

  const accentColor =
    asNonEmptyString(rawGame.accentColor) ?? defaultGame?.accentColor;

  const keepBackgroundFps =
    typeof rawGame.keepBackgroundFps === 'boolean'
      ? rawGame.keepBackgroundFps
      : defaultGame?.keepBackgroundFps;

  const launchMode =
    rawGame.launchMode === 'embedded' || rawGame.launchMode === 'external'
      ? rawGame.launchMode
      : defaultGame?.launchMode;

  const game: GameConfig = {
    id,
    name,
    url,
    profileIds,
    layoutMode,
  };

  if (maxProfiles !== undefined) {
    game.maxProfiles = maxProfiles;
  }
  if (accentColor) {
    game.accentColor = accentColor;
  }
  if (keepBackgroundFps !== undefined) {
    game.keepBackgroundFps = keepBackgroundFps;
  }
  if (launchMode !== undefined) {
    game.launchMode = launchMode;
  }
  if (typeof rawGame.autoOpenOnStart === 'boolean') {
    game.autoOpenOnStart = rawGame.autoOpenOnStart;
  }
  if (isCpuSaverMode(rawGame.cpuSaverMode)) {
    game.cpuSaverMode = rawGame.cpuSaverMode;
  }
  if (rawGame.pinned === false) {
    game.pinned = false;
  }
  if (isValidZoom(rawGame.zoomFactor)) {
    game.zoomFactor = rawGame.zoomFactor;
  }
  if (isPlainObject(rawGame.zoomByProfile)) {
    const entries = Object.entries(rawGame.zoomByProfile).filter(
      (entry): entry is [string, number] => validProfileIds.has(entry[0]) && isValidZoom(entry[1]),
    );
    if (entries.length > 0) game.zoomByProfile = Object.fromEntries(entries);
  }

  return game;
}

function normalizeGames(
  rawGames: unknown,
  validProfileIds: Set<string>,
): GameConfig[] {
  if (!Array.isArray(rawGames)) {
    return [];
  }

  const seenGameIds = new Set<string>();
  const normalized: GameConfig[] = [];

  for (const item of rawGames) {
    const game = normalizeGame(item, validProfileIds, seenGameIds);
    if (game) {
      normalized.push(game);
    }
  }

  return normalized;
}

function normalizeLivesConfig(
  rawLives: unknown,
  validProfileIds: Set<string>,
): LivesConfig {
  const defaultSessionProfileId = validProfileIds.values().next().value ?? null;
  if (!isPlainObject(rawLives)) {
    return {
      ...DEFAULT_LIVES_CONFIG,
      sessionProfileId: defaultSessionProfileId,
      pinnedChannels: [],
    };
  }
  const layoutMode: LiveLayoutMode =
    rawLives.layoutMode === 'hidden' ||
    rawLives.layoutMode === 'mini' ||
    rawLives.layoutMode === 'grid'
      ? rawLives.layoutMode
      : rawLives.layoutMode === 'pocket'
        ? 'mini'
        : DEFAULT_LIVES_CONFIG.layoutMode;
  const muteByDefault =
    typeof rawLives.muteByDefault === 'boolean'
      ? rawLives.muteByDefault
      : DEFAULT_LIVES_CONFIG.muteByDefault;
  const lowQualityTwitch =
    typeof rawLives.lowQualityTwitch === 'boolean'
      ? rawLives.lowQualityTwitch
      : true;
  const maxOpenStreams =
    typeof rawLives.maxOpenStreams === 'number' &&
    Number.isInteger(rawLives.maxOpenStreams) &&
    rawLives.maxOpenStreams >= 1 &&
    rawLives.maxOpenStreams <= MAX_OPEN_LIVE_STREAMS
      ? rawLives.maxOpenStreams
      : DEFAULT_MAX_OPEN_LIVE_STREAMS;

  let sessionProfileId: string | null;
  if (rawLives.sessionProfileId === null || rawLives.sessionProfileId === '') {
    sessionProfileId = null;
  } else if (
    typeof rawLives.sessionProfileId === 'string' &&
    validProfileIds.has(rawLives.sessionProfileId.trim())
  ) {
    sessionProfileId = rawLives.sessionProfileId.trim();
  } else {
    sessionProfileId = defaultSessionProfileId;
  }

  const pinnedChannels: PinnedLiveChannel[] = [];
  const seen = new Set<string>();
  if (Array.isArray(rawLives.pinnedChannels)) {
    for (const item of rawLives.pinnedChannels) {
      if (!isPlainObject(item)) continue;
      const platform: LivePlatform | null =
        item.platform === 'twitch' || item.platform === 'kick' ? item.platform : null;
      const slug = asNonEmptyString(item.slug);
      if (!platform || !slug || !/^[a-zA-Z0-9_-]{2,40}$/.test(slug)) continue;
      const id = buildLiveChannelId(platform, slug);
      if (seen.has(id)) continue;
      seen.add(id);
      const name = asNonEmptyString(item.name);
      pinnedChannels.push(name ? { platform, slug, name } : { platform, slug });
    }
  }

  const enabledGamesByProfile: Record<string, string[]> = {};
  if (isPlainObject(rawLives.enabledGamesByProfile)) {
    for (const [rawKey, rawList] of Object.entries(rawLives.enabledGamesByProfile)) {
      const key = rawKey.trim();
      if (key !== LIVES_ISOLATED_PROFILE_KEY && !validProfileIds.has(key)) continue;
      if (!Array.isArray(rawList)) continue;
      const cleanList: string[] = [];
      const seenGames = new Set<string>();
      for (const item of rawList) {
        const gid = asNonEmptyString(item);
        if (!gid || !GAMES_WITH_LIVE_DISCOVERY.has(gid) || seenGames.has(gid)) continue;
        seenGames.add(gid);
        cleanList.push(gid);
      }
      enabledGamesByProfile[key] = cleanList;
    }
  }

  const selectionStrategy = isLiveSelectionStrategy(rawLives.selectionStrategy)
    ? rawLives.selectionStrategy
    : 'fair';
  const platformFilter = isLivePlatformFilter(rawLives.platformFilter)
    ? rawLives.platformFilter
    : 'both';
  const rawThresholds = isPlainObject(rawLives.redeemThresholds) ? rawLives.redeemThresholds : {};
  const thresholdFor = (platform: LivePlatform): number => {
    const value = rawThresholds[platform];
    return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 1_000_000
      ? value
      : DEFAULT_REDEEM_THRESHOLDS[platform];
  };
  const redeemThresholds: Record<LivePlatform, number> = {
    twitch: thresholdFor('twitch'),
    kick: thresholdFor('kick'),
  };

  const sanitizePointsMap = (rawMap: unknown): Record<string, number> => {
    const out: Record<string, number> = {};
    if (!isPlainObject(rawMap)) return out;
    for (const [rawKey, rawValue] of Object.entries(rawMap)) {
      if (Object.keys(out).length >= 500) break;
      const [platformRaw, slugRaw] = rawKey.split(':');
      const platform: LivePlatform | null =
        platformRaw === 'twitch' || platformRaw === 'kick' ? platformRaw : null;
      const slug = asNonEmptyString(slugRaw);
      if (!platform || !slug || !/^[a-zA-Z0-9_-]{2,40}$/.test(slug)) continue;
      if (typeof rawValue !== 'number' || !Number.isFinite(rawValue) || rawValue < 0) continue;
      // Schema < 2 stored Twitch balances parsed from glued text (wrong); drop them.
      if (platform === 'twitch' && rawLives.pointsSchema !== POINTS_SCHEMA) continue;
      out[buildLiveChannelId(platform, slug)] = Math.round(rawValue);
    }
    return out;
  };

  const pointsByChannel = sanitizePointsMap(rawLives.pointsByChannel);
  const pointsByProfile: Record<string, Record<string, number>> = {};
  if (isPlainObject(rawLives.pointsByProfile)) {
    for (const [rawProfileKey, rawMap] of Object.entries(rawLives.pointsByProfile)) {
      const profileKey = rawProfileKey.trim();
      if (profileKey !== LIVES_ISOLATED_PROFILE_KEY && !validProfileIds.has(profileKey)) continue;
      const cleanMap = sanitizePointsMap(rawMap);
      if (Object.keys(cleanMap).length > 0) {
        pointsByProfile[profileKey] = cleanMap;
      }
    }
  }

  const result: LivesConfig = {
    layoutMode,
    muteByDefault,
    lowQualityTwitch,
    maxOpenStreams,
    sessionProfileId,
    pinnedChannels,
    selectionStrategy,
    redeemThresholds,
    platformFilter,
    pointsSchema: POINTS_SCHEMA,
  };
  if (Object.keys(pointsByChannel).length > 0) {
    result.pointsByChannel = pointsByChannel;
  }
  if (Object.keys(pointsByProfile).length > 0) {
    result.pointsByProfile = pointsByProfile;
  }
  if (Object.keys(enabledGamesByProfile).length > 0) {
    result.enabledGamesByProfile = enabledGamesByProfile;
  }
  if (typeof rawLives.ecoMode === 'boolean') {
    result.ecoMode = rawLives.ecoMode;
  }
  return result;
}

/**
 * Validates and normalizes an untrusted configuration object, merging missing
 * fields with safe defaults, rejecting unsafe URLs, and enforcing `maxProfiles`.
 */
export function validateAndNormalizeConfig(raw: unknown): AppConfig {
  if (!isPlainObject(raw)) {
    return createDefaultConfig();
  }

  const profiles = normalizeProfiles(raw.profiles);
  const validProfileIds = new Set<string>(profiles.map((p) => p.id));
  const games = normalizeGames(raw.games, validProfileIds);

  const requestedActiveId = asNonEmptyString(raw.activeGameId);
  const activeGameId =
    requestedActiveId && games.some((g) => g.id === requestedActiveId)
      ? requestedActiveId
      : (games[0]?.id ?? '');

  const globalMuted =
    typeof raw.globalMuted === 'boolean' ? raw.globalMuted : false;
  const minimizeToTray =
    typeof raw.minimizeToTray === 'boolean' ? raw.minimizeToTray : true;
  const theme: AppTheme = raw.theme === 'light' ? 'light' : 'dark';
  const language =
    raw.language !== undefined ? normalizeLanguage(raw.language, 'pt-BR') : undefined;

  const result: AppConfig = {
    version: 1,
    activeGameId,
    profiles,
    games,
    globalMuted,
    minimizeToTray,
    theme,
  };
  if (raw.autoRecoverCrashedTabs !== undefined) {
    result.autoRecoverCrashedTabs =
      typeof raw.autoRecoverCrashedTabs === 'boolean' ? raw.autoRecoverCrashedTabs : true;
  }
  if (raw.launchAtLogin !== undefined) {
    result.launchAtLogin = typeof raw.launchAtLogin === 'boolean' ? raw.launchAtLogin : false;
  }
  if (raw.launchAtLoginMinimized !== undefined) {
    result.launchAtLoginMinimized =
      typeof raw.launchAtLoginMinimized === 'boolean' ? raw.launchAtLoginMinimized : true;
  }
  if (language !== undefined) {
    result.language = language;
  }
  if (typeof raw.lastSeenChangelogVersion === 'string') {
    const cleanVer = raw.lastSeenChangelogVersion.trim().replace(/^v/i, '');
    if (/^\d+\.\d+\.\d+$/.test(cleanVer)) {
      result.lastSeenChangelogVersion = cleanVer;
    }
  }
  if (isCpuSaverMode(raw.cpuSaverMode)) {
    result.cpuSaverMode = raw.cpuSaverMode;
  }
  if (raw.lives !== undefined) {
    result.lives = normalizeLivesConfig(raw.lives, validProfileIds);
  }
  if (raw.hunteraAlerts !== undefined) {
    result.hunteraAlerts = normalizeHunteraAlertsConfig(raw.hunteraAlerts);
  }
  if (raw.timers !== undefined) {
    result.timers = normalizeReminderTimers(raw.timers);
  }
  if (Array.isArray(raw.summaryGameIds)) {
    const requested = new Set<unknown>(raw.summaryGameIds);
    result.summaryGameIds = games.map((g) => g.id).filter((id) => requested.has(id));
  }
  if (Array.isArray(raw.hiddenTabs)) {
    const hidden = new Set<unknown>(raw.hiddenTabs);
    result.hiddenTabs = OPTIONAL_TABS.filter((tab) => hidden.has(tab));
  }
  if (isPlainObject(raw.tabShortcuts)) {
    const tabs = new Set([LIVES_TAB, CATALOG_TAB, ...games.map((g) => g.id)]);
    const entries: [string, string | null][] = [];
    for (const [tab, value] of Object.entries(raw.tabShortcuts)) {
      if (!tabs.has(tab)) continue;
      if (value === null) {
        entries.push([tab, null]);
        continue;
      }
      const shortcut = normalizeShortcut(value);
      if (shortcut && !isReservedShortcut(shortcut)) entries.push([tab, shortcut]);
    }
    if (entries.length > 0) result.tabShortcuts = Object.fromEntries(entries);
  }
  return result;
}

/**
 * Loads configuration from disk, returning normalized defaults if the file is
 * missing or unreadable.
 */
export function loadConfig(filePath: string): AppConfig {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const parsed: unknown = JSON.parse(content);
    return validateAndNormalizeConfig(parsed);
  } catch {
    return createDefaultConfig();
  }
}

/**
 * Atomically saves a validated and normalized configuration to disk by writing
 * to a sibling temporary file and renaming it into place.
 */
export function saveConfig(filePath: string, config: AppConfig): AppConfig {
  const normalized = validateAndNormalizeConfig(config);
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });

  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const serialized = `${JSON.stringify(normalized, null, 2)}\n`;

  try {
    fs.writeFileSync(tmpPath, serialized, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (error) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Ignore cleanup errors when rethrowing the primary write/rename failure.
    }
    throw error;
  }

  return normalized;
}

/**
 * Returns a shareable copy of AppConfig safe to export to disk (strips sensitive
 * webhook URLs; cookies/sessions are never part of config.json).
 */
export function sanitizeConfigForExport(config: AppConfig): AppConfig {
  const normalized = validateAndNormalizeConfig(config);
  if (normalized.hunteraAlerts) {
    return {
      ...normalized,
      hunteraAlerts: {
        ...normalized.hunteraAlerts,
        discordWebhookEnabled: false,
        discordWebhookUrl: '',
      },
    };
  }
  return normalized;
}
