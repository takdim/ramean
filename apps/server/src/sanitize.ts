import {
  MAX_NAME_LENGTH,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
} from '@ramean/shared';

// Basic Indonesian and English profanity list (matched as whole words after normalization)
const BLOCKED_WORDS = new Set([
  'anjing',
  'anjir',
  'anjay',
  'asu',
  'bangsat',
  'bajingan',
  'bego',
  'brengsek',
  'cok',
  'jancok',
  'jancuk',
  'kampret',
  'kontol',
  'memek',
  'ngentot',
  'pepek',
  'perek',
  'setan',
  'sialan',
  'tai',
  'taik',
  'tolol',
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'cunt',
  'dick',
  'porn',
  'nigger',
]);

export type NameSanitizeResult =
  | { ok: true; name: string }
  | { ok: false; message: string };

export function sanitizePlayerName(raw: unknown): NameSanitizeResult {
  if (typeof raw !== 'string') {
    return { ok: false, message: 'Isi nama dulu ya!' };
  }

  // Strip control characters and unsafe HTML symbols, collapse whitespace
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>'"`\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_LENGTH)
    .trim();

  if (cleaned.length === 0) {
    return { ok: false, message: 'Isi nama dulu ya!' };
  }

  // Check whole words and leetspeak-normalized tokens against blocked list
  const normalized = cleaned
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't');

  const tokens = normalized.split(/[^a-z]+/).filter(Boolean);
  for (const token of tokens) {
    if (BLOCKED_WORDS.has(token)) {
      return { ok: false, message: 'Nama kurang sopan, ganti yang lain yuk!' };
    }
  }

  return { ok: true, name: cleaned };
}

export function makeUniqueName(baseName: string, existingNames: Iterable<string>): string {
  const taken = new Set(Array.from(existingNames, (n) => n.toLowerCase()));
  if (!taken.has(baseName.toLowerCase())) {
    return baseName;
  }

  let suffix = 2;
  while (suffix < 100) {
    const suffixStr = String(suffix);
    const trimmedBase = baseName.slice(0, MAX_NAME_LENGTH - suffixStr.length).trimEnd();
    const candidate = `${trimmedBase}${suffixStr}`;
    if (!taken.has(candidate.toLowerCase())) {
      return candidate;
    }
    suffix += 1;
  }

  return `${baseName.slice(0, MAX_NAME_LENGTH - 2)}99`;
}

export function normalizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, '').toUpperCase();
}

export function isValidRoomCodeFormat(code: string): boolean {
  if (code.length !== ROOM_CODE_LENGTH) return false;
  for (const ch of code) {
    if (!ROOM_CODE_ALPHABET.includes(ch)) return false;
  }
  return true;
}
