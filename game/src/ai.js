// The Cartographer: an open-hand opponent. It can see your cards — that is
// the game — so it leads into suits you cannot answer and ducks tricks that
// would cost it a trump or a Crown. It is strong but not perfect: it prices
// cards by simple heuristics and never plans more than one trick ahead.

import { legalCards, resolveTrick, trickStrength, SHIELD_COST } from './deck.js';

function byValue(a, b) {
  return a.value - b.value;
}

/** Rough worth of keeping a card: trumps and Crowns are precious. */
function keepValue(card, trumpSuit) {
  let v = card.value;
  if (card.suit === trumpSuit) v += 7;
  if (card.value === 14) v += 4;
  if (card.suit === 'ember' && card.value >= 12) v += 2;
  return v;
}

/**
 * Choose a lead. `foeHand` is visible (open hands), so:
 * - a low card in a suit the foe cannot follow and cannot trump is a free win;
 * - a low card in a suit the foe must trump baits that trump out cheaply;
 * - otherwise lead a middling non-trump and keep the heavy glass back.
 */
export function chooseLead(hand, foeHand, trumpSuit) {
  const foeSuits = new Set(foeHand.map((c) => c.suit));
  const foeHasTrump = foeSuits.has(trumpSuit);

  const freeWins = hand
    .filter((c) => c.suit !== trumpSuit && !foeSuits.has(c.suit) && !foeHasTrump)
    .sort(byValue);
  if (freeWins.length > 0) return freeWins[0];

  const baits = hand
    .filter((c) => c.suit !== trumpSuit && !foeSuits.has(c.suit) && c.value <= 6)
    .sort(byValue);
  if (baits.length > 0 && foeHand.some((c) => c.suit === trumpSuit && c.value >= 11)) return baits[0];

  const plain = hand.filter((c) => c.suit !== trumpSuit).sort((a, b) => keepValue(a, trumpSuit) - keepValue(b, trumpSuit));
  if (plain.length > 0) {
    // Prefer the strongest card that is still expendable (value 7-11),
    // so the foe must spend something real to take the trick.
    const mid = plain.filter((c) => c.value >= 7 && c.value <= 11);
    if (mid.length > 0) return mid[mid.length - 1];
    return plain[0];
  }
  return hand.slice().sort(byValue)[0];
}

/**
 * Choose a follow. Win as cheaply as possible when the trick is worth it;
 * duck under a cheap lead rather than burn a trump, and when ducking,
 * shed a face card sometimes — its shards pay for the loss.
 */
export function chooseFollow(hand, ledCard, trumpSuit, life) {
  const legal = legalCards(hand, ledCard);
  const winners = legal
    .filter((c) => trickStrength(c, ledCard.suit, trumpSuit) > trickStrength(ledCard, ledCard.suit, trumpSuit))
    .sort((a, b) => keepValue(a, trumpSuit) - keepValue(b, trumpSuit));
  const ducking = legal.slice().sort((a, b) => keepValue(a, trumpSuit) - keepValue(b, trumpSuit));

  if (winners.length === 0) return ducking[0];

  const cheapest = winners[0];
  const outcome = resolveTrick(ledCard, cheapest, trumpSuit);
  const desperate = life <= 6;
  const cheapWin = cheapest.suit !== trumpSuit || cheapest.value <= 8;
  const bigTrick = outcome.damage >= 4 || ledCard.value >= 12;

  if (desperate || cheapWin || bigTrick) return cheapest;
  // A small lead is not worth a trump or a Crown: let it go, take the shards.
  const faceDuck = ducking.find((c) => c.value >= 11 && c.suit !== trumpSuit);
  return faceDuck ?? ducking[0];
}

/** Forge a shield when hurt, unshielded, and holding enough shards. */
export function wantsShield(state) {
  return state.shards >= SHIELD_COST && state.shield === 0 && state.life <= 14;
}
