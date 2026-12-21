import type { Session } from 'electron';

const TWITCH_GQL_ENDPOINT = 'https://gql.twitch.tv/gql';
/** Public web client ID used by Twitch's own browser app for read-only GQL queries. */
const TWITCH_WEB_CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
const BATCH_SIZE = 25;
const REQUEST_TIMEOUT_MS = 8000;

const QUERY_WITH_REWARDS = `
query($logins: [String!]) {
  users(logins: $logins) {
    login
    channel {
      self {
        communityPoints {
          balance
        }
      }
      communityPointsSettings {
        customRewards {
          title
          cost
          isEnabled
          isPaused
          isInStock
        }
      }
    }
  }
}`.trim();

const QUERY_BALANCE_ONLY = `
query($logins: [String!]) {
  users(logins: $logins) {
    login
    channel {
      self {
        communityPoints {
          balance
        }
      }
    }
  }
}`.trim();

export interface TwitchChannelPointsReading {
  balance?: number;
  minRewardCost?: number;
  minRewardTitle?: string;
}

interface RawReward {
  title?: unknown;
  cost?: unknown;
  isEnabled?: unknown;
  isPaused?: unknown;
  isInStock?: unknown;
}

interface RawUserNode {
  login?: unknown;
  channel?: {
    self?: {
      communityPoints?: {
        balance?: unknown;
      } | null;
    } | null;
    communityPointsSettings?: {
      customRewards?: unknown;
    } | null;
  } | null;
}

/**
 * Pure parser for the read-only Twitch GQL `users(logins)` response.
 * Extracts the authenticated user's channel-points balance and the cheapest
 * currently enabled, in-stock custom reward (when present).
 */
export function parseTwitchPointsBatchResponse(
  payload: unknown,
): Map<string, TwitchChannelPointsReading> {
  const result = new Map<string, TwitchChannelPointsReading>();
  if (!payload || typeof payload !== 'object') return result;
  const users = (payload as { data?: { users?: unknown } }).data?.users;
  if (!Array.isArray(users)) return result;

  for (const rawUser of users as RawUserNode[]) {
    if (!rawUser || typeof rawUser.login !== 'string') continue;
    const login = rawUser.login.trim().toLowerCase();
    if (!login) continue;

    const reading: TwitchChannelPointsReading = {};
    const rawBalance = rawUser.channel?.self?.communityPoints?.balance;
    if (typeof rawBalance === 'number' && Number.isFinite(rawBalance) && rawBalance >= 0) {
      reading.balance = Math.round(rawBalance);
    }

    const rawRewards = rawUser.channel?.communityPointsSettings?.customRewards;
    if (Array.isArray(rawRewards)) {
      let bestCost = Number.POSITIVE_INFINITY;
      let bestTitle: string | undefined;
      for (const item of rawRewards as RawReward[]) {
        if (!item || typeof item !== 'object') continue;
        if (item.isEnabled === false || item.isPaused === true || item.isInStock === false) {
          continue;
        }
        const cost = item.cost;
        if (typeof cost !== 'number' || !Number.isFinite(cost) || cost <= 0) continue;
        const rounded = Math.round(cost);
        if (rounded < bestCost) {
          bestCost = rounded;
          bestTitle = typeof item.title === 'string' && item.title.trim() ? item.title.trim() : undefined;
        }
      }
      if (Number.isFinite(bestCost)) {
        reading.minRewardCost = bestCost;
        if (bestTitle) reading.minRewardTitle = bestTitle;
      }
    }

    if (reading.balance !== undefined || reading.minRewardCost !== undefined) {
      result.set(login, reading);
    }
  }
  return result;
}

async function runGqlBatch(
  targetSession: Session,
  authToken: string,
  logins: string[],
  query: string,
): Promise<Map<string, TwitchChannelPointsReading> | null> {
  try {
    const res = await targetSession.fetch(TWITCH_GQL_ENDPOINT, {
      method: 'POST',
      headers: {
        'Client-Id': TWITCH_WEB_CLIENT_ID,
        Authorization: `OAuth ${authToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query, variables: { logins } }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as unknown;
    const parsed = parseTwitchPointsBatchResponse(json);
    const hasUsers = Array.isArray((json as { data?: { users?: unknown } })?.data?.users);
    return hasUsers ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Strictly read-only batch lookup of Twitch channel-points balances and
 * lowest available reward cost using the profile's existing `auth-token` cookie.
 * Sends no viewer pings, claims no chests, and redeems no rewards.
 */
export async function fetchTwitchPointsBatch(
  targetSession: Session,
  rawSlugs: readonly string[],
): Promise<Map<string, TwitchChannelPointsReading>> {
  const out = new Map<string, TwitchChannelPointsReading>();
  const logins = [
    ...new Set(
      rawSlugs
        .map((s) => s.trim().toLowerCase())
        .filter((s) => /^[a-z0-9_]{1,40}$/.test(s)),
    ),
  ];
  if (logins.length === 0) return out;

  let authToken = '';
  try {
    const cookies = await targetSession.cookies.get({ domain: 'twitch.tv' });
    const found = cookies.find(
      (c) => c.name === 'auth-token' && typeof c.value === 'string' && c.value.trim().length > 8,
    );
    authToken = found?.value.trim() ?? '';
  } catch {
    return out;
  }
  if (!authToken) return out;

  for (let i = 0; i < logins.length; i += BATCH_SIZE) {
    const chunk = logins.slice(i, i + BATCH_SIZE);
    let batch = await runGqlBatch(targetSession, authToken, chunk, QUERY_WITH_REWARDS);
    if (batch === null) {
      batch = await runGqlBatch(targetSession, authToken, chunk, QUERY_BALANCE_ONLY);
    }
    if (!batch) continue;
    for (const [login, reading] of batch) {
      out.set(login, reading);
    }
  }
  return out;
}
