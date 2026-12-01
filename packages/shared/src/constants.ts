import type { AvatarMeta } from './types';

export const ROOM_CODE_LENGTH = 4;
// Uppercase alphanumeric without ambiguous O/0 and I/1
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const MAX_NAME_LENGTH = 12;

export const PLAYER_RECONNECT_GRACE_MS = 60_000;
export const HOST_DISCONNECT_EXPIRY_MS = 10 * 60_000;
export const ROOM_IDLE_EXPIRY_MS = 30 * 60_000;

export const INPUT_THROTTLE_HZ = 30;
export const INPUT_THROTTLE_MS = Math.floor(1000 / INPUT_THROTTLE_HZ);

export const BRAND_COLORS = {
  cream: '#FFF8E7',
  coral: '#FF6B4A',
  yellow: '#FFD23F',
  sky: '#4CC9F0',
  mint: '#2EC4B6',
  ink: '#111111',
  white: '#FFFFFF',
} as const;

export const AVATARS: readonly AvatarMeta[] = [
  { id: 'ceria', label: 'Si Ceria', color: '#FF6B4A' },
  { id: 'centil', label: 'Si Centil', color: '#FFD23F' },
  { id: 'kaget', label: 'Si Kaget', color: '#4CC9F0' },
  { id: 'melet', label: 'Si Melet', color: '#A7E957' },
  { id: 'kalem', label: 'Si Kalem', color: '#B388FF' },
  { id: 'malu', label: 'Si Malu', color: '#FF80AB' },
  { id: 'ambis', label: 'Si Ambis', color: '#FF453A' },
  { id: 'hype', label: 'Si Hype', color: '#2EC4B6' },
] as const;

export const DEFAULT_AVATAR_ID = AVATARS[0]!.id;

export function getAvatarColor(avatarId: string): string {
  return AVATARS.find((a) => a.id === avatarId)?.color ?? BRAND_COLORS.coral;
}
