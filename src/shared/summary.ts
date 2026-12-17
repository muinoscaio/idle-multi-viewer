import { isHunteraGame } from './huntera';
import type { GameConfig } from './types';

/** Games that can show every profile in a single read-only summary screen. */
export function supportsProfileSummary(game: GameConfig): boolean {
  return (
    game.launchMode !== 'external' &&
    game.profileIds.length > 1 &&
    (game.id === 'pokeidle' || isHunteraGame(game))
  );
}
