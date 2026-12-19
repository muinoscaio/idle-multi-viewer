import { GAME_CATALOG, gameConfigFromCatalog } from '../shared/catalog';
import type { LivesConfig } from '../shared/lives';
import { DEFAULT_MAX_OPEN_LIVE_STREAMS } from '../shared/lives';
import type { AppConfig, GameConfig, ProfileConfig } from '../shared/types';

export const DEFAULT_LIVES_CONFIG: LivesConfig = {
  layoutMode: 'mini',
  muteByDefault: true,
  lowQualityTwitch: true,
  maxOpenStreams: DEFAULT_MAX_OPEN_LIVE_STREAMS,
  sessionProfileId: 'profile-1',
  pinnedChannels: [],
  selectionStrategy: 'fair',
  platformFilter: 'both',
  redeemThresholds: { twitch: 300, kick: 200 },
  pointsByChannel: {},
};

export const DEFAULT_PROFILES: readonly ProfileConfig[] = [
  {
    id: 'profile-1',
    label: 'Perfil 1',
    partition: 'persist:profile-1',
  },
  {
    id: 'profile-2',
    label: 'Perfil 2',
    partition: 'persist:profile-2',
  },
  {
    id: 'profile-3',
    label: 'Perfil 3',
    partition: 'persist:profile-3',
  },
  {
    id: 'profile-4',
    label: 'Perfil 4',
    partition: 'persist:profile-4',
  },
];

/**
 * The games older versions added on a first run. New installs no longer get them, but saved
 * configs from those versions may lack fields, which are filled in from here.
 */
export const DEFAULT_GAMES: readonly GameConfig[] = [
  {
    id: 'pokeidle',
    name: 'PokeIdle',
    url: 'https://pokeidle.io/?ref=NYXRQ2F',
    profileIds: ['profile-1', 'profile-2'],
    layoutMode: 'grid-2x2',
    accentColor: '#ef4444',
  },
  {
    id: 'uoidle',
    name: 'UOIdle',
    url: 'https://uoidle.com/?r=maerm',
    profileIds: ['profile-1'],
    layoutMode: 'single-full',
    accentColor: '#f59e0b',
  },
  {
    id: 'farmricochet',
    name: 'Farm Ricochet',
    url: 'https://farmricochet.com/play?ref=muinos',
    profileIds: ['profile-1'],
    layoutMode: 'single-full',
    accentColor: '#10b981',
    keepBackgroundFps: true,
    launchMode: 'external',
  },
  {
    id: 'pokeafk',
    name: 'PokeAFK',
    url: 'https://pokeafk.io/r/fdd542672b',
    profileIds: ['profile-1'],
    layoutMode: 'single-full',
    accentColor: '#3b82f6',
  },
  {
    id: 'pokehunt',
    name: 'PokeHunt',
    url: 'https://pokehunt.com.br/?r=Muinos',
    profileIds: ['profile-1'],
    layoutMode: 'single-full',
    accentColor: '#a855f7',
  },
  {
    id: 'pokeaway',
    name: 'Poke Away',
    url: 'https://pokeaway.online/game?ref=3MXdloCto08nR5ND',
    profileIds: ['profile-1'],
    layoutMode: 'single-full',
    accentColor: '#06b6d4',
  },
  {
    id: 'misterfc',
    name: 'MisterFC',
    url: 'https://misterfc.io/?ref=MFC2K',
    profileIds: ['profile-1'],
    layoutMode: 'single-full',
    accentColor: '#22c55e',
  },
  {
    id: 'mineidle',
    name: 'MineIdle',
    url: 'https://mineidle.com.br/?ref=muinos',
    profileIds: ['profile-1'],
    layoutMode: 'single-full',
    accentColor: '#f97316',
  },
  {
    id: 'valoridle',
    name: 'ValorIdle',
    url: 'https://valoridle.com.br/?ref=YX7FNM9',
    profileIds: ['profile-1'],
    layoutMode: 'single-full',
    accentColor: '#f43f5e',
  },
  {
    id: 'huntera',
    name: 'Huntera',
    url: 'https://huntera.com.br/?r=Muinos',
    profileIds: ['profile-1'],
    layoutMode: 'single-full',
    accentColor: '#eab308',
  },
];

/**
 * Returns a fresh configuration for a first run. The hub starts with no games and the
 * Catalog open, unless the installer was a game's own copy: then that game comes ready in Perfil 1.
 */
export function createDefaultConfig(initialGameId: string | null = null): AppConfig {
  const entry = initialGameId ? GAME_CATALOG.find((g) => g.id === initialGameId) : undefined;
  const games = entry ? [gameConfigFromCatalog(entry, [DEFAULT_PROFILES[0].id])] : [];
  return {
    version: 1,
    activeGameId: games[0]?.id ?? '',
    profiles: DEFAULT_PROFILES.map((profile) => ({ ...profile })),
    games,
    globalMuted: false,
    minimizeToTray: true,
    theme: 'dark',
    language: 'pt-BR',
    lives: {
      ...DEFAULT_LIVES_CONFIG,
      pinnedChannels: [],
    },
  };
}
