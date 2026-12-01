import gangKampung from './gang-kampung.json';
import jakartaMalam from './jakarta-malam.json';
import pantaiSelatan from './pantai-selatan.json';
import simpangDelapan from './simpang-delapan.json';
import type { TrackDefinition } from '../track';

// Auto-discover any additional track JSON files dropped into games/balap-liar/tracks/.
// Adding a new track only requires creating a new *.json file following TrackDefinition.
const discoveredModules =
  typeof import.meta.glob === 'function'
    ? import.meta.glob<{ default?: TrackDefinition } & TrackDefinition>('./*.json', {
        eager: true,
      })
    : {};

const BUILTIN_TRACKS: TrackDefinition[] = [
  jakartaMalam as TrackDefinition,
  simpangDelapan as TrackDefinition,
  pantaiSelatan as TrackDefinition,
  gangKampung as TrackDefinition,
];

const byId = new Map<string, TrackDefinition>();

for (const track of BUILTIN_TRACKS) {
  byId.set(track.id, track);
}

for (const mod of Object.values(discoveredModules)) {
  const track = (mod.default ?? mod) as TrackDefinition;
  if (track && typeof track.id === 'string' && Array.isArray(track.centerline)) {
    byId.set(track.id, track);
  }
}

export const ALL_TRACKS: readonly TrackDefinition[] = Array.from(byId.values());

export type TrackSelection = string | 'random';

let selectedTrackSelection: TrackSelection = 'jakarta-malam';

export function setSelectedTrackId(selection: TrackSelection): void {
  if (selection === 'random' || byId.has(selection)) {
    selectedTrackSelection = selection;
  }
}

export function getSelectedTrackId(): TrackSelection {
  return selectedTrackSelection;
}

export function getTrackDefinition(trackId?: string): TrackDefinition {
  if (trackId && byId.has(trackId)) {
    return byId.get(trackId)!;
  }
  return BUILTIN_TRACKS[0]!;
}

/**
 * Deterministically resolves the selected track (or picks a random track from the seed)
 * so replays from seed + input log always load the exact same track.
 */
export function resolveTrackForSeed(seed: number, explicitTrackId?: string): TrackDefinition {
  if (explicitTrackId && byId.has(explicitTrackId)) {
    return byId.get(explicitTrackId)!;
  }
  if (selectedTrackSelection === 'random') {
    const idx = (seed >>> 0) % ALL_TRACKS.length;
    return ALL_TRACKS[idx] ?? BUILTIN_TRACKS[0]!;
  }
  return getTrackDefinition(selectedTrackSelection);
}
