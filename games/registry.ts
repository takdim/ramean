import type { GameModule } from '@ramean/shared';

interface DiscoveredGameExport {
  default?: GameModule<HTMLElement>;
}

// Auto-discover every game folder under games/<game-id>/index.ts.
// Adding a new game only requires adding a folder exporting a default GameModule.
const modules = import.meta.glob<DiscoveredGameExport>('./*/index.ts', {
  eager: true,
});

const registeredGames: GameModule<HTMLElement>[] = Object.entries(modules)
  .filter(([path]) => !path.startsWith('./_'))
  .map(([, mod]) => mod.default)
  .filter((game): game is GameModule<HTMLElement> => Boolean(game && game.meta?.id))
  .sort((a, b) => a.meta.name.localeCompare(b.meta.name));

export function getRegisteredGames(): GameModule<HTMLElement>[] {
  return registeredGames;
}

export function getGameById(id: string | null | undefined): GameModule<HTMLElement> | undefined {
  if (!id) return undefined;
  return registeredGames.find((g) => g.meta.id === id);
}
