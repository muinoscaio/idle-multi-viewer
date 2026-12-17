import { L } from './messages';

/**
 * Read-only summary of PokeIdle panels that are already open in the hub.
 *
 * Nothing is sent to the game: totals come from the hunt session the page itself keeps in
 * localStorage (`sessao-hunt:<nick>`), and character data from WebSocket frames the hub already
 * observes passively.
 */

export const POKEIDLE_SESSION_KEY_PREFIX = 'sessao-hunt:';

/** No battle activity for this long means the team is not hunting any more. */
export const POKEIDLE_QUIET_MS = 60_000;

/** Same floor the game uses so the first seconds do not produce absurd hourly rates. */
const MIN_RATE_MS = 60_000;

export type PokeIdleStatus = 'hunting' | 'stopped' | 'city' | 'waiting';

export type PokeIdleDropId =
  | 'bossTokens'
  | 'fragChave'
  | 'fragShiny'
  | 'fragBicicleta'
  | 'ossoSacrificio'
  | 'fragMega'
  | 'fragMegaShiny'
  | 'tmPeca'
  | 'tmPecaAoe'
  | 'ticketMistico'
  | 'ticketSafari'
  | 'fragOvoShiny';

export const POKEIDLE_DROP_IDS: readonly PokeIdleDropId[] = [
  'bossTokens',
  'fragChave',
  'fragShiny',
  'fragBicicleta',
  'ossoSacrificio',
  'fragMega',
  'fragMegaShiny',
  'tmPeca',
  'tmPecaAoe',
  'ticketMistico',
  'ticketSafari',
  'fragOvoShiny',
];

export interface PokeIdleSessionTotals {
  durationMs: number;
  trainerXp: number;
  pokemonXp: number;
  gold: number;
  kills: number;
  captures: number;
  shiniesSeen: number;
  shiniesCaught: number;
  trainerXpPerHour: number;
  pokemonXpPerHour: number;
  goldPerHour: number;
  drops: Array<{ id: PokeIdleDropId; count: number }>;
}

export interface PokeIdleProfileSummary {
  profileId: string;
  status: PokeIdleStatus;
  /** When the last battle activity was seen; null until something is observed. */
  lastActivityAt: number | null;
  nick: string | null;
  level: number | null;
  levelPercent: number | null;
  huntName: string | null;
  gold: number | null;
  diamonds: number | null;
  activePokemon: { name: string; level: number | null; shiny: boolean } | null;
  session: PokeIdleSessionTotals | null;
}

export interface PokeIdleSummarySnapshot {
  profiles: Record<string, PokeIdleProfileSummary>;
}

export interface PokeIdleTracker {
  profileId: string;
  account: Record<string, unknown> | null;
  pokemons: Map<unknown, Record<string, unknown>>;
  hunts: Map<string, string>;
  /** Raw localStorage text per nick, used to spot which account is progressing. */
  stored: Map<string, string>;
  storedNick: string | null;
  session: PokeIdleSessionTotals | null;
  lastActivityAt: number | null;
  trackingSince: number;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asCount(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function asText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function asOptionalNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function createPokeIdleTracker(profileId: string, now = Date.now()): PokeIdleTracker {
  return {
    profileId,
    account: null,
    pokemons: new Map(),
    hunts: new Map(),
    stored: new Map(),
    storedNick: null,
    session: null,
    lastActivityAt: null,
    trackingSince: now,
  };
}

export function parsePokeIdleSession(raw: unknown): PokeIdleSessionTotals | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const durationMs = asCount(rec.ms);
  const hours = Math.max(durationMs, MIN_RATE_MS) / 3_600_000;
  const trainerXp = asCount(rec.xpTreinador);
  const pokemonXp = asCount(rec.xpPokemon);
  const gold = asCount(rec.gold);
  return {
    durationMs,
    trainerXp,
    pokemonXp,
    gold,
    trainerXpPerHour: Math.round(trainerXp / hours),
    pokemonXpPerHour: Math.round(pokemonXp / hours),
    goldPerHour: Math.round(gold / hours),
    kills: asCount(rec.abates),
    captures: asCount(rec.capturas),
    shiniesSeen: asCount(rec.shiniesVistos),
    shiniesCaught: asCount(rec.shinies),
    drops: POKEIDLE_DROP_IDS.map((id) => ({ id, count: asCount(rec[id]) })).filter(
      (drop) => drop.count > 0,
    ),
  };
}

/** Same delta rules the game client uses to merge partial `estado` payloads. */
function mergeAccount(tracker: PokeIdleTracker, partial: Record<string, unknown>): void {
  const {
    cheio,
    pokemons,
    pkMud,
    pkParcial,
    pkFora,
    dexMud: _dexMud,
    dexFora: _dexFora,
    ...rest
  } = partial;
  const records = (value: unknown): Array<Record<string, unknown>> =>
    Array.isArray(value)
      ? value.map(asRecord).filter((r): r is Record<string, unknown> => r !== null)
      : [];

  if (cheio || !tracker.account) {
    tracker.account = rest;
    tracker.pokemons = new Map(records(pokemons).map((p) => [p.id, p]));
    return;
  }
  Object.assign(tracker.account, rest);
  if (Array.isArray(pokemons)) tracker.pokemons = new Map(records(pokemons).map((p) => [p.id, p]));
  for (const p of records(pkMud)) tracker.pokemons.set(p.id, p);
  for (const p of records(pkParcial)) {
    const current = tracker.pokemons.get(p.id);
    if (current) tracker.pokemons.set(p.id, { ...current, ...p });
  }
  if (Array.isArray(pkFora)) for (const id of pkFora) tracker.pokemons.delete(id);
}

const TRACKED_FRAMES = new Set(['batalha', 'estado', 'welcome']);

/** Feeds one raw WebSocket text frame; unrelated frames are skipped without parsing. */
export function ingestPokeIdleFrame(
  tracker: PokeIdleTracker,
  payload: string,
  now = Date.now(),
): void {
  // The type normally leads the frame; only parse the others when it does not.
  const leadingType = /^\{"t":"([^"]+)"/.exec(payload)?.[1];
  if (leadingType && !TRACKED_FRAMES.has(leadingType)) return;
  if (leadingType === 'batalha') {
    tracker.lastActivityAt = now;
    return;
  }

  let message: Record<string, unknown> | null;
  try {
    message = asRecord(JSON.parse(payload));
  } catch {
    return;
  }
  if (!message || typeof message.t !== 'string' || !TRACKED_FRAMES.has(message.t)) return;
  if (message.t === 'batalha') {
    tracker.lastActivityAt = now;
    return;
  }
  if (message.t === 'welcome') {
    tracker.account = null;
    if (Array.isArray(message.hunts)) {
      tracker.hunts = new Map();
      for (const entry of message.hunts) {
        const hunt = asRecord(entry);
        const slug = asText(hunt?.slug);
        const name = asText(hunt?.nome);
        if (slug && name) tracker.hunts.set(slug, name);
      }
    }
  }
  const account = asRecord(message.estado);
  if (account) mergeAccount(tracker, account);
}

/** Feeds the `sessao-hunt:*` localStorage entries read from the page. */
export function ingestPokeIdleStorage(
  tracker: PokeIdleTracker,
  entries: Record<string, string>,
  now = Date.now(),
): void {
  const accountNick = asText(tracker.account?.nick)?.toLowerCase() ?? null;
  const nicks: string[] = [];
  let changedNick: string | null = null;

  for (const [key, text] of Object.entries(entries)) {
    if (!key.startsWith(POKEIDLE_SESSION_KEY_PREFIX) || typeof text !== 'string') continue;
    const nick = key.slice(POKEIDLE_SESSION_KEY_PREFIX.length);
    if (!nick) continue;
    nicks.push(nick);
    const previous = tracker.stored.get(nick);
    if (previous !== undefined && previous !== text) changedNick = nick;
    tracker.stored.set(nick, text);
  }

  // One browser profile can hold sessions of several accounts: trust the logged-in nick first,
  // then whichever one is moving, and never guess between idle ones.
  const chosen =
    (accountNick && nicks.includes(accountNick) ? accountNick : null) ??
    (accountNick ? null : (changedNick ?? tracker.storedNick ?? (nicks.length === 1 ? nicks[0] : null)));
  if (!chosen) {
    if (accountNick) {
      tracker.storedNick = null;
      tracker.session = null;
    }
    return;
  }

  tracker.storedNick = chosen;
  if (changedNick === chosen) tracker.lastActivityAt = now;
  try {
    tracker.session = parsePokeIdleSession(JSON.parse(tracker.stored.get(chosen) ?? 'null'));
  } catch {
    tracker.session = null;
  }
}

function resolvePlace(tracker: PokeIdleTracker): { name: string | null; inCity: boolean } {
  const a = tracker.account;
  if (!a) return { name: null, inCity: false };
  const bossArena = asRecord(asRecord(a.boss)?.arena);
  if (bossArena) return { name: `Boss ${asText(bossArena.key) ?? ''}`.trim(), inCity: false };
  const mystic = asRecord(a.mistico);
  if (mystic) return { name: asText(mystic.nome) ?? L`Místico`, inCity: false };
  if (asRecord(a.safari)?.dentro) return { name: 'Safari', inCity: false };
  if (a.torre) return { name: L`Torre`, inCity: false };
  const slug = asText(a.huntSlug);
  if (!slug || a.noCentro || asRecord(a.casa)?.dentro) return { name: null, inCity: true };
  return { name: tracker.hunts.get(slug) ?? slug, inCity: false };
}

export function summarizePokeIdleTracker(
  tracker: PokeIdleTracker,
  now = Date.now(),
): PokeIdleProfileSummary {
  const account = tracker.account;
  const place = resolvePlace(tracker);
  const activityAt = tracker.lastActivityAt;

  let status: PokeIdleStatus;
  if (place.inCity) status = 'city';
  else if (activityAt !== null && now - activityAt <= POKEIDLE_QUIET_MS) status = 'hunting';
  else if (activityAt === null && now - tracker.trackingSince <= POKEIDLE_QUIET_MS) status = 'waiting';
  else if (!account && !tracker.session) status = 'waiting';
  else status = 'stopped';

  const xp = asOptionalNumber(account?.xp);
  const xpFloor = asOptionalNumber(account?.xpNivel) ?? 0;
  const xpNext = asOptionalNumber(account?.xpProximo);
  const levelPercent =
    xp !== null && xpNext !== null && xpNext > xpFloor
      ? Math.min(100, Math.max(0, ((xp - xpFloor) / (xpNext - xpFloor)) * 100))
      : null;

  const active = tracker.pokemons.get(account?.activeId);
  const activeName = asText(active?.apelido) ?? asText(active?.nome);

  return {
    profileId: tracker.profileId,
    status,
    lastActivityAt: activityAt,
    nick: asText(account?.nick) ?? tracker.storedNick,
    level: asOptionalNumber(account?.level),
    levelPercent,
    huntName: place.name,
    gold: asOptionalNumber(account?.gold),
    diamonds: asOptionalNumber(account?.diamonds),
    activePokemon:
      active && activeName
        ? {
            name: activeName,
            level: asOptionalNumber(active.level),
            shiny: Boolean(active.shiny),
          }
        : null,
    session: tracker.session
      ? { ...tracker.session, drops: tracker.session.drops.map((d) => ({ ...d })) }
      : null,
  };
}
