import jakartaMalam from './jakarta-malam.json';
import type { TrackDefinition } from '../track';

// Auto-discover any additional track JSON files dropped into games/balap-liar/tracks/.
// Adding a new track only requires creating a new *.json file following TrackDefinition.
const discoveredModules =
  typeof import.meta.glob === 'function'
    ? import.meta.glob<{ default?: TrackDefinition } & TrackDefinition>('./*.json', {
        eager: true,
      })
    : {};

const byId = new Map<string, TrackDefinition>();

const fallback = jakartaMalam as TrackDefinition;
byId.set(fallback.id, fallback);

for (const mod of Object.values(discoveredModules)) {
  const track = (mod.default ?? mod) as TrackDefinition;
  if (track && typeof track.id === 'string' && Array.isArray(track.centerline)) {
    byId.set(track.id, track);
  }
}

export const ALL_TRACKS: readonly TrackDefinition[] = Array.from(byId.values());

export function getTrackDefinition(trackId?: string): TrackDefinition {
  if (trackId && byId.has(trackId)) {
    return byId.get(trackId)!;
  }
  return fallback;
}
