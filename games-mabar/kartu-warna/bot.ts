import type { MabarBot } from '../_core/types';
import {
  KARTU_COLORS,
  getCardPointValue,
  type KartuCard,
  type KartuColor,
} from './config';
import type { KartuWarnaAction, KartuWarnaView } from './index';

/**
 * Picks the most frequent color among the bot's remaining cards (excluding the
 * card about to be played). Uses `rng` to break ties cleanly.
 */
export function pickBestWildColor(
  hand: readonly KartuCard[],
  excludingCardId: string,
  rng: () => number,
): KartuColor {
  const counts: Record<KartuColor, number> = {
    merah: 0,
    kuning: 0,
    hijau: 0,
    biru: 0,
  };

  for (const card of hand) {
    if (card.id === excludingCardId) continue;
    if (card.color !== 'liar') {
      counts[card.color] += 1;
    }
  }

  let maxCount = -1;
  let bestColors: KartuColor[] = [];
  for (const color of KARTU_COLORS) {
    const count = counts[color];
    if (count > maxCount) {
      maxCount = count;
      bestColors = [color];
    } else if (count === maxCount) {
      bestColors.push(color);
    }
  }

  if (bestColors.length === 1) {
    return bestColors[0]!;
  }
  const idx = Math.floor(rng() * bestColors.length) % bestColors.length;
  return bestColors[idx] ?? 'merah';
}

export const kartuWarnaBot: MabarBot<KartuWarnaView, KartuWarnaAction> = {
  id: 'kartu-warna-smart-bot',
  name: 'Bot Kartu Warna',
  chooseAction(view, rng) {
    // Advance between rounds when prompted
    if (view.phase === 'round_over') {
      return { type: 'next_round' };
    }

    // Catch any opponent who forgot to declare "Tinggal Satu!"
    if (view.catchablePlayerIds.length > 0) {
      return {
        type: 'catch_tinggal_satu',
        targetPlayerId: view.catchablePlayerIds[0]!,
      };
    }

    // If we only have 1 card left and haven't declared yet, declare immediately
    if (view.canCallTinggalSatu && view.myHand.length === 1) {
      return { type: 'call_tinggal_satu' };
    }

    if (!view.isYourTurn) {
      return { type: 'draw_card' };
    }

    // Official +4 Challenge decision: challenge ~30% of the time, else accept +4
    if (view.canChallengeWild4) {
      return rng() < 0.3 ? { type: 'challenge_wild4' } : { type: 'draw_card' };
    }

    const playableCards = view.myHand.filter((c) => c.playable);

    if (playableCards.length > 0) {
      // Pre-declare "Tinggal Satu!" right before playing down from 2 -> 1 card
      if (view.myHand.length === 2 && view.canCallTinggalSatu) {
        return { type: 'call_tinggal_satu' };
      }

      // Avoid illegal +4 bluff when holding a matching active-color card
      const hasActiveColorCard =
        !view.starterWildAnyColor &&
        view.myHand.some((c) => c.color === view.activeColor);
      const nonBluffChoices = hasActiveColorCard
        ? playableCards.filter((c) => c.kind !== 'pilih_warna_4')
        : playableCards;
      const pool = nonBluffChoices.length > 0 ? nonBluffChoices : playableCards;

      // Prefer dumping highest-point cards first
      const ranked = [...pool].sort((a, b) => {
        const diff = getCardPointValue(b) - getCardPointValue(a);
        if (diff !== 0) return diff;
        const aMatches = a.color === view.activeColor ? 1 : 0;
        const bMatches = b.color === view.activeColor ? 1 : 0;
        if (aMatches !== bMatches) return bMatches - aMatches;
        return a.id.localeCompare(b.id);
      });

      const chosen = ranked[0]!;
      if (chosen.color === 'liar') {
        const chosenColor = pickBestWildColor(view.myHand, chosen.id, rng);
        return {
          type: 'play_card',
          cardId: chosen.id,
          chosenColor,
        };
      }

      return {
        type: 'play_card',
        cardId: chosen.id,
      };
    }

    if (view.canPassAfterDraw) {
      return { type: 'pass_after_draw' };
    }

    return { type: 'draw_card' };
  },
};
