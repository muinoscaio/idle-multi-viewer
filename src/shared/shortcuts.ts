/**
 * Keyboard shortcuts that open a hub tab: each game, the Lives and the Catalog.
 * A shortcut is written as `Ctrl+1`, `Alt+H`, `Ctrl+Shift+P` or `F2`.
 */

/** The tabs a shortcut can open: a game id, or one of these two. */
export const LIVES_TAB = 'lives';
export const CATALOG_TAB = 'catalog';

export interface ShortcutKeyInput {
  key: string;
  code?: string;
  control: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
}

/** Left to the app and the games: fullscreen, dev tools and the usual edit keys. */
const RESERVED = new Set([
  'F11',
  'F12',
  'Ctrl+Shift+I',
  'Ctrl+A',
  'Ctrl+C',
  'Ctrl+V',
  'Ctrl+X',
  'Ctrl+Z',
  'Ctrl+Y',
  'Ctrl+R',
  'Ctrl+W',
  'Ctrl+F',
  'Ctrl+P',
  'Alt+F4',
]);

function baseKey(code: string | undefined, key: string): string | null {
  const fromCode =
    /^Key([A-Z])$/.exec(code ?? '')?.[1] ??
    /^(?:Digit|Numpad)(\d)$/.exec(code ?? '')?.[1] ??
    /^(F(?:[1-9]|1[0-2]))$/.exec(code ?? '')?.[1];
  if (fromCode) return fromCode;
  if (/^[a-z0-9]$/i.test(key)) return key.toUpperCase();
  if (/^F(?:[1-9]|1[0-2])$/.test(key)) return key;
  return null;
}

/**
 * The shortcut a key press makes, or null when it can't be one: a lone modifier, an
 * unsupported key, or a letter or number without Ctrl or Alt (that would stop typing in the games).
 */
export function shortcutFromInput(input: ShortcutKeyInput): string | null {
  const key = baseKey(input.code, input.key);
  if (!key) return null;
  const ctrl = input.control || input.meta;
  const isFunctionKey = key.length > 1;
  if (!ctrl && !input.alt && !isFunctionKey) return null;
  return [ctrl && 'Ctrl', input.alt && 'Alt', input.shift && 'Shift', key].filter(Boolean).join('+');
}

/** The shortcut in its standard spelling, or null when it isn't a valid one. */
export function normalizeShortcut(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const parts = value.split('+').map((part) => part.trim()).filter(Boolean);
  const key = parts.pop();
  if (!key) return null;
  const mods = new Set(parts.map((part) => part.toLowerCase()));
  if ([...mods].some((mod) => mod !== 'ctrl' && mod !== 'alt' && mod !== 'shift')) return null;
  return shortcutFromInput({
    key,
    control: mods.has('ctrl'),
    meta: false,
    alt: mods.has('alt'),
    shift: mods.has('shift'),
  });
}

export function isReservedShortcut(shortcut: string): boolean {
  return RESERVED.has(shortcut);
}

/**
 * The shortcut of every tab. A tab without its own setting keeps the default: Ctrl+0 for the
 * Lives and Ctrl+1 to Ctrl+9 for the first nine games. A default someone gave to another tab is dropped.
 */
export function resolveTabShortcuts(
  gameIds: readonly string[],
  custom: Readonly<Record<string, string | null>> | undefined,
  unpinned: ReadonlySet<string> = new Set(),
): Record<string, string> {
  const tabs = [LIVES_TAB, CATALOG_TAB, ...gameIds];
  const defaults = new Map<string, string>([[LIVES_TAB, 'Ctrl+0']]);
  // The numbers follow the games in the top bar; a game taken off it keeps only a shortcut of its own.
  gameIds
    .filter((id) => !unpinned.has(id))
    .slice(0, 9)
    .forEach((id, index) => defaults.set(id, `Ctrl+${index + 1}`));

  const result: Record<string, string> = {};
  const used = new Set<string>();
  for (const tab of tabs) {
    const own = custom?.[tab];
    if (typeof own === 'string' && !used.has(own)) {
      result[tab] = own;
      used.add(own);
    }
  }
  for (const tab of tabs) {
    if (custom && Object.hasOwn(custom, tab)) continue;
    const fallback = defaults.get(tab);
    if (fallback && !used.has(fallback)) {
      result[tab] = fallback;
      used.add(fallback);
    }
  }
  return result;
}

/** The tab a shortcut opens, if any. */
export function tabForShortcut(shortcuts: Readonly<Record<string, string>>, shortcut: string): string | null {
  return Object.keys(shortcuts).find((tab) => shortcuts[tab] === shortcut) ?? null;
}

/** The shortcut of every tab of a saved config. */
export function resolveConfigShortcuts(config: {
  games: ReadonlyArray<{ id: string; pinned?: boolean }>;
  tabShortcuts?: Readonly<Record<string, string | null>>;
}): Record<string, string> {
  return resolveTabShortcuts(
    config.games.map((g) => g.id),
    config.tabShortcuts,
    new Set(config.games.filter((g) => g.pinned === false).map((g) => g.id)),
  );
}
