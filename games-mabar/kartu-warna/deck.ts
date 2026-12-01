import type { PureRng } from '../_core/prng';
import { KARTU_COLORS, type KartuCard } from './config';

/**
 * Builds the Kartu Warna deck:
 * - Official classic deck (default, includeGaspol = false): 108 cards
 *   - 4 colors x (one 0, two 1-9, two Lewati, two Balik Arah, two Ambil 2) = 100
 *   - 4 Pilih Warna + 4 Pilih Warna +4 = 8
 * - With optional Gaspol twist (includeGaspol = true): +8 cards = 116 cards
 */
export function buildFullDeck(options: { includeGaspol?: boolean } = {}): KartuCard[] {
  const { includeGaspol = false } = options;
  const deck: KartuCard[] = [];
  let seq = 1;

  const push = (card: Omit<KartuCard, 'id'>) => {
    deck.push({ id: `kw-${seq++}`, ...card });
  };

  for (const color of KARTU_COLORS) {
    push({ color, kind: 'angka', value: 0 });

    for (let num = 1; num <= 9; num += 1) {
      push({ color, kind: 'angka', value: num });
      push({ color, kind: 'angka', value: num });
    }

    for (let copy = 0; copy < 2; copy += 1) {
      push({ color, kind: 'lewati' });
      push({ color, kind: 'balik' });
      push({ color, kind: 'ambil2' });
      if (includeGaspol) {
        push({ color, kind: 'gaspol' });
      }
    }
  }

  for (let copy = 0; copy < 4; copy += 1) {
    push({ color: 'liar', kind: 'pilih_warna' });
    push({ color: 'liar', kind: 'pilih_warna_4' });
  }

  return deck;
}

/**
 * Deterministic Fisher-Yates shuffle returning a new array.
 */
export function shuffleCards(cards: readonly KartuCard[], rng: PureRng): KartuCard[] {
  const copy = cards.map((c) => ({ ...c }));
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng.next() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}
