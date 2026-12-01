export const KARTU_WARNA_CONFIG = {
  // Official classic shedding rules
  initialHandSize: 7,
  maxHandSize: 25,
  targetScore: 500,
  quickSingleRound: false,
  turnTimeoutSec: 20,

  // Official rules defaults (all toggleable in one place)
  includeGaspol: false,
  allowStackAmbil2: false,
  allowStackAmbil4: false,
  allowWild4Challenge: true,
  allowJumpIn: false,
  allowPlayDrawnCard: true,

  tinggalSatuPenaltyDraw: 2,
  wild4ChallengePenaltyDraw: 6,
  maxTurnsPerRound: 300,
} as const;

export type KartuWarnaConfig = {
  readonly initialHandSize: number;
  readonly maxHandSize: number;
  readonly targetScore: number;
  readonly quickSingleRound: boolean;
  readonly turnTimeoutSec: number;
  readonly includeGaspol: boolean;
  readonly allowStackAmbil2: boolean;
  readonly allowStackAmbil4: boolean;
  readonly allowWild4Challenge: boolean;
  readonly allowJumpIn: boolean;
  readonly allowPlayDrawnCard: boolean;
  readonly tinggalSatuPenaltyDraw: number;
  readonly wild4ChallengePenaltyDraw: number;
  readonly maxTurnsPerRound: number;
};

export type KartuColor = 'merah' | 'kuning' | 'hijau' | 'biru';
export type KartuCardColor = KartuColor | 'liar';

export const KARTU_COLORS: readonly KartuColor[] = [
  'merah',
  'kuning',
  'hijau',
  'biru',
] as const;

export type KartuKind =
  | 'angka'
  | 'lewati'
  | 'balik'
  | 'ambil2'
  | 'gaspol'
  | 'pilih_warna'
  | 'pilih_warna_4';

export interface KartuCard {
  id: string;
  color: KartuCardColor;
  kind: KartuKind;
  value?: number; // 0..9 when kind === 'angka'
}

export function getCardPointValue(card: KartuCard): number {
  if (card.kind === 'angka') {
    return card.value ?? 0;
  }
  if (card.kind === 'pilih_warna' || card.kind === 'pilih_warna_4') {
    return 50;
  }
  // Action cards: lewati, balik, ambil2, gaspol
  return 20;
}

export function formatCardLabel(card: KartuCard): string {
  const colorName: Record<KartuCardColor, string> = {
    merah: 'Merah',
    kuning: 'Kuning',
    hijau: 'Hijau',
    biru: 'Biru',
    liar: 'Liar',
  };

  switch (card.kind) {
    case 'angka':
      return `${colorName[card.color]} ${card.value ?? 0}`;
    case 'lewati':
      return `${colorName[card.color]} Lewati`;
    case 'balik':
      return `${colorName[card.color]} Balik Arah`;
    case 'ambil2':
      return `${colorName[card.color]} Ambil 2`;
    case 'gaspol':
      return `${colorName[card.color]} Gaspol`;
    case 'pilih_warna':
      return 'Pilih Warna';
    case 'pilih_warna_4':
      return 'Pilih Warna +4';
  }
}
