import type { ActionLogEntry, MabarGameEngine, MabarPlayer } from './types';

/**
 * Deterministically replays a match from its initial players, seed, and append-only action log.
 * Throws if any logged action fails validation during replay.
 */
export function replayMabarMatch<TState, TAction, TView, TEvent>(
  engine: MabarGameEngine<TState, TAction, TView, TEvent>,
  players: MabarPlayer[],
  seed: number,
  actionLog: ReadonlyArray<ActionLogEntry<TAction>>,
): { state: TState; events: TEvent[] } {
  let state = engine.init(players, seed);
  const allEvents: TEvent[] = [];

  for (const entry of actionLog) {
    const result = engine.applyAction(state, entry.playerId, entry.action);
    if (!result.ok) {
      throw new Error(
        `Replay failed at seq ${entry.seq} (${entry.playerId}): ${result.errorCode} - ${result.message}`,
      );
    }
    state = result.state;
    allEvents.push(...result.events);
  }

  return { state, events: allEvents };
}
