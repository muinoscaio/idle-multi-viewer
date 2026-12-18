import { createDefaultConfig, DEFAULT_GAMES } from '../config/defaults';
import { accountLimitFor } from '../shared/catalog';
import type { AppConfig } from '../shared/types';

/** A config saved by a version that still came with the 10 preconfigured games. */
export function configFromOldVersion(): AppConfig {
  return {
    ...createDefaultConfig(),
    activeGameId: 'pokeidle',
    games: DEFAULT_GAMES.map((game) => {
      const maxProfiles = accountLimitFor(game.id);
      return { ...game, profileIds: [...game.profileIds], ...(maxProfiles !== undefined && { maxProfiles }) };
    }),
  };
}
