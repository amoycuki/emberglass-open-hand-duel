// Emberglass core rules: the deck, the four suits, and how a trick resolves.
// Pure functions only — no DOM — so the same code can be simulated headlessly.

export const SUITS = {
  ember: { id: 'ember', name: 'Ember', glyph: '♥', color: '#e5484d', deep: '#8f1d2c', power: '+1 damage', blurb: 'burns hotter' },
  tide:  { id: 'tide',  name: 'Tide',  glyph: '♠', color: '#2f7fd0', deep: '#174a7d', power: 'draw a card', blurb: 'pulls the next card in' },
  thorn: { id: 'thorn', name: 'Thorn', glyph: '♣', color: '#2e9e62', deep: '#175c37', power: '+1 shield', blurb: 'grows a guard' },
  star:  { id: 'star',  name: 'Star',  glyph: '♦', color: '#d99a16', deep: '#8a5c07', power: '+2 shards', blurb: 'falls as bright shards' },
};
export const SUIT_ORDER = ['ember', 'tide', 'thorn', 'star'];

export const RANKS = [
  { label: '2', value: 2 }, { label: '3', value: 3 }, { label: '4', value: 4 },
  { label: '5', value: 5 }, { label: '6', value: 6 }, { label: '7', value: 7 },
  { label: '8', value: 8 }, { label: '9', value: 9 }, { label: '10', value: 10 },
  { label: 'J', value: 11, title: 'Herald' }, { label: 'Q', value: 12, title: 'Oracle' },
  { label: 'K', value: 13, title: 'Sovereign' }, { label: 'A', value: 14, title: 'Crown' },
];

export const START_LIFE = 20;
export const HAND_SIZE = 5;
export const HAND_CAP = 7;
export const SHIELD_COST = 3;
export const SHIELD_GAIN = 3;

/** Small seeded RNG (mulberry32) so a ?seed= game is reproducible. */
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildDeck() {
  const cards = [];
  for (const suit of SUIT_ORDER) {
    for (const rank of RANKS) {
      cards.push({ id: `${rank.label}-${suit}`, suit, label: rank.label, value: rank.value, title: rank.title ?? '' });
    }
  }
  return cards;
}

export function shuffle(cards, rng) {
  const out = cards.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function cardName(card) {
  const suit = SUITS[card.suit];
  return card.title ? `${card.title} of ${suit.name}` : `${card.label} of ${suit.name}`;
}

export function isFace(card) {
  return card.value >= 11;
}

/**
 * Cards a follower may legally play: follow the led suit if able,
 * otherwise anything (trump to steal the trick, or shed a card).
 */
export function legalCards(hand, ledCard) {
  if (!ledCard) return hand.slice();
  const following = hand.filter((c) => c.suit === ledCard.suit);
  return following.length > 0 ? following : hand.slice();
}

/** Strength inside one trick: trump beats the led suit beats everything else. */
export function trickStrength(card, ledSuit, trumpSuit) {
  if (card.suit === trumpSuit) return 100 + card.value;
  if (card.suit === ledSuit) return card.value;
  return 0;
}

/**
 * Resolve a completed trick.
 * Damage: 3 base, +1 if the winning card is trump, +1 for a Crown (Ace),
 * +1 more when Ember wins. The losing card shatters: its owner gains
 * 1 shard, or 2 if it was a face card — losing well is a resource.
 */
export function resolveTrick(leadCard, followCard, trumpSuit) {
  const leadStrength = trickStrength(leadCard, leadCard.suit, trumpSuit);
  const followStrength = trickStrength(followCard, leadCard.suit, trumpSuit);
  const leaderWins = leadStrength >= followStrength;
  const winCard = leaderWins ? leadCard : followCard;
  const loseCard = leaderWins ? followCard : leadCard;
  let damage = 3;
  if (winCard.suit === trumpSuit) damage += 1;
  if (winCard.value === 14) damage += 1;
  if (winCard.suit === 'ember') damage += 1;
  return {
    leaderWins,
    winCard,
    loseCard,
    damage,
    shardsForLoser: isFace(loseCard) ? 2 : 1,
    powerSuit: winCard.suit,
  };
}
