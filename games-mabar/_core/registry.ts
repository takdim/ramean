import type { MabarGameMeta, RegisteredMabarGame } from './types';
import { tebakAngkaEngine } from '../tebak-angka/index';
import { tebakAngkaBot } from '../tebak-angka/bot';

const MABAR_GAMES: readonly RegisteredMabarGame[] = [
  {
    engine: tebakAngkaEngine,
    bot: tebakAngkaBot,
  },
];

export function getRegisteredMabarGames(): readonly RegisteredMabarGame[] {
  return MABAR_GAMES;
}

export function getRegisteredMabarMetas(): MabarGameMeta[] {
  return MABAR_GAMES.map((entry) => entry.engine.meta);
}

export function getMabarGameById(
  id: string | null | undefined,
): RegisteredMabarGame | undefined {
  if (!id) return undefined;
  return MABAR_GAMES.find((entry) => entry.engine.meta.id === id);
}
