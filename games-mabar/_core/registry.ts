import type { MabarGameMeta, RegisteredMabarGame } from './types';
import { kartuWarnaEngine } from '../kartu-warna/index';
import { kartuWarnaBot } from '../kartu-warna/bot';
import { siapaCepuEngine } from '../siapa-cepu/index';
import { siapaCepuBot } from '../siapa-cepu/bot';
import { jinakBomEngine } from '../jinak-bom/index';
import { jinakBomBot } from '../jinak-bom/bot';
import { tebakAngkaEngine } from '../tebak-angka/index';
import { tebakAngkaBot } from '../tebak-angka/bot';

const MABAR_GAMES: readonly RegisteredMabarGame[] = [
  {
    engine: kartuWarnaEngine,
    bot: kartuWarnaBot,
  },
  {
    engine: siapaCepuEngine,
    bot: siapaCepuBot,
  },
  {
    engine: jinakBomEngine,
    bot: jinakBomBot,
  },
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
