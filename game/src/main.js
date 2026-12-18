// Emberglass — The Open-Hand Duel.
// Both hands are face up. A Fate card flips every trick and its suit is
// trump. Win the trick to deal damage and trigger your suit's power; lose
// it and your card shatters into shards you can forge into a shield.
// First duelist to bring the other from 20 life to 0 wins the table.

import {
  SUITS, SUIT_ORDER, START_LIFE, HAND_SIZE, HAND_CAP, SHIELD_COST, SHIELD_GAIN,
  makeRng, buildDeck, shuffle, cardName, legalCards, resolveTrick,
} from './deck.js';
import { chooseLead, chooseFollow, wantsShield } from './ai.js';
import { sfx, setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) document.body.classList.add('shot');

const PIP_SPOTS = {
  2: [[50, 22], [50, 72]], 3: [[50, 20], [50, 46], [50, 72]],
  4: [[32, 24], [68, 24], [32, 70], [68, 70]],
  5: [[30, 22], [70, 22], [50, 47], [30, 72], [70, 72]],
  6: [[30, 20], [70, 20], [30, 47], [70, 47], [30, 74], [70, 74]],
  7: [[30, 18], [70, 18], [50, 33], [30, 50], [70, 50], [30, 76], [70, 76]],
  8: [[30, 18], [70, 18], [30, 38], [70, 38], [30, 58], [70, 58], [30, 78], [70, 78]],
  9: [[30, 16], [70, 16], [30, 36], [70, 36], [50, 47], [30, 58], [70, 58], [30, 78], [70, 78]],
  10: [[30, 15], [70, 15], [50, 26], [30, 38], [70, 38], [30, 57], [70, 57], [50, 68], [30, 79], [70, 79]],
};

let S = null; // game state
let timers = [];

function later(fn, ms) {
  if (shot) return; // screenshot states are frozen, real states
  timers.push(setTimeout(fn, ms));
}
function clearTimers() {
  timers.forEach(clearTimeout);
  timers = [];
}

function freshDuelist(name, role, avatar) {
  return { name, role, avatar, life: START_LIFE, shield: 0, shards: 0, hand: [], tricksWon: 0, damageDealt: 0 };
}

function newGame(seed) {
  clearTimers();
  const rng = makeRng(seed ?? (Date.now() % 2147483647));
  S = {
    rng,
    deck: shuffle(buildDeck(), rng),
    discard: [],
    fate: null,
    trickNo: 0,
    leader: 'player',
    trick: { player: null, opp: null },
    phase: 'title', // title | player | opp | resolve | over
    selected: -1,
    log: [],
    winner: null,
    player: freshDuelist('You', 'The Glasswright', '♥'),
    opp: freshDuelist('The Cartographer', 'Maps every hand', '✦'),
  };
  for (let i = 0; i < HAND_SIZE; i++) {
    S.player.hand.push(drawCard());
    S.opp.hand.push(drawCard());
  }
  sortHand(S.player.hand);
  sortHand(S.opp.hand);
}

function sortHand(hand) {
  hand.sort((a, b) => SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit) || b.value - a.value);
}

function drawCard() {
  if (S.deck.length === 0) {
    S.deck = shuffle(S.discard, S.rng);
    S.discard = [];
    logLine('The discard is reshuffled into a new deck.');
  }
  return S.deck.pop();
}

function drawInto(side, extra = false) {
  const d = S[side];
  if (d.hand.length < HAND_CAP) {
    d.hand.push(drawCard());
    sortHand(d.hand);
  } else if (extra) {
    logLine(`${d.name === 'You' ? 'Your' : "The Cartographer's"} hand is full — the Tide card slips away.`);
  }
}

function logLine(text) {
  S.log.unshift(text);
  S.log = S.log.slice(0, 5);
}

function trumpSuit() {
  return S.fate?.suit;
}

/* ---------------- flow ---------------- */

function startDuel() {
  $('overlay').hidden = true;
  beginTrick('player');
  logLine('The duel begins. Both hands face up — no secrets on this table.');
  render();
}

function beginTrick(leader) {
  S.trickNo += 1;
  S.leader = leader;
  S.trick = { player: null, opp: null };
  S.selected = -1;
  if (S.fate) S.discard.push(S.fate);
  S.fate = drawCard();
  sfx.flip();
  if (leader === 'opp') {
    S.phase = 'opp';
    render();
    later(aiMove, 850);
  } else {
    S.phase = 'player';
    render();
  }
}

function other(side) {
  return side === 'player' ? 'opp' : 'player';
}

function ledCard() {
  return S.trick[S.leader];
}

function playCard(side, card) {
  const d = S[side];
  const idx = d.hand.indexOf(card);
  if (idx === -1) return;
  d.hand.splice(idx, 1);
  S.trick[side] = card;
  S.selected = -1;
  sfx.play();
  logLine(`${side === 'player' ? 'You play' : 'The Cartographer plays'} ${cardName(card)}${card.suit === trumpSuit() ? ' (trump)' : ''}.`);
  if (S.trick.player && S.trick.opp) {
    S.phase = 'resolve';
    render();
    later(resolveCurrentTrick, 820);
  } else if (side === 'player') {
    S.phase = 'opp';
    render();
    later(aiMove, 780);
  } else {
    S.phase = 'player';
    render();
  }
}

function aiMove() {
  if (S.phase !== 'opp') return;
  if (wantsShield(S.opp)) {
    S.opp.shards -= SHIELD_COST;
    S.opp.shield += SHIELD_GAIN;
    sfx.shield();
    logLine(`The Cartographer forges a shield (+${SHIELD_GAIN}).`);
    render();
  }
  const led = ledCard();
  const card = led
    ? chooseFollow(S.opp.hand, led, trumpSuit(), S.opp.life)
    : chooseLead(S.opp.hand, S.player.hand, trumpSuit());
  playCard('opp', card);
}

function resolveCurrentTrick() {
  const lead = S.trick[S.leader];
  const follow = S.trick[other(S.leader)];
  const result = resolveTrick(lead, follow, trumpSuit());
  const winnerSide = result.leaderWins ? S.leader : other(S.leader);
  const loserSide = other(winnerSide);
  const winner = S[winnerSide];
  const loser = S[loserSide];
  winner.tricksWon += 1;

  const blocked = Math.min(loser.shield, result.damage);
  loser.shield -= blocked;
  const through = result.damage - blocked;
  loser.life = Math.max(0, loser.life - through);
  winner.damageDealt += through;
  loser.shards += result.shardsForLoser;

  const suit = SUITS[result.powerSuit];
  let powerNote = '';
  if (result.powerSuit === 'thorn') { winner.shield += 1; powerNote = ' Thorn grows +1 shield.'; }
  if (result.powerSuit === 'star') { winner.shards += 2; powerNote = ' Star falls as +2 shards.'; }
  if (result.powerSuit === 'tide') powerNote = ' Tide draws an extra card.';
  if (result.powerSuit === 'ember') powerNote = ' Ember burns +1 hotter.';

  logLine(
    `${winnerSide === 'player' ? 'You win' : 'The Cartographer wins'} the trick with ${cardName(result.winCard)}: ` +
    `${result.damage} damage${blocked ? ` (${blocked} blocked)` : ''}. ` +
    `${loserSide === 'player' ? 'Your' : "The Cartographer's"} ${cardName(result.loseCard)} shatters into ${result.shardsForLoser} shard${result.shardsForLoser > 1 ? 's' : ''}.${powerNote}`,
  );
  if (winnerSide === 'player') sfx.winTrick(); else sfx.loseTrick();
  if (through > 0) later(() => sfx.hurt(), 160);
  sfx.shard();

  S.lastResult = { winnerSide, through, blocked };
  render();
  floater(loserSide, through > 0 ? `−${through}` : 'blocked', through > 0 ? 'hurt' : 'good');
  if (through >= 3) {
    const el = $(loserSide === 'player' ? 'player-info' : 'opp-info');
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
  }

  S.discard.push(S.trick.player, S.trick.opp);

  if (loser.life <= 0) {
    S.winner = winnerSide;
    S.phase = 'over';
    later(showEnd, 1100);
    render();
    return;
  }
  later(() => {
    drawInto('player');
    drawInto('opp');
    if (result.powerSuit === 'tide') drawInto(winnerSide, true);
    S.lastResult = null;
    beginTrick(winnerSide); // winner leads: momentum is the reward
  }, 1250);
}

function forgeShield() {
  if (S.phase !== 'player' || S.player.shards < SHIELD_COST) return;
  S.player.shards -= SHIELD_COST;
  S.player.shield += SHIELD_GAIN;
  sfx.shield();
  logLine(`You forge your shards into a shield (+${SHIELD_GAIN}).`);
  render();
}

/* ---------------- rendering ---------------- */

function cardEl(card, { keyBadge = null, playable = false, dimmed = false, selected = false } = {}) {
  const suit = SUITS[card.suit];
  const el = document.createElement('div');
  el.className = 'card' + (card.suit === trumpSuit() && S.phase !== 'title' ? ' trump-glow' : '')
    + (playable ? ' playable' : '') + (dimmed ? ' dimmed' : '') + (selected ? ' selected' : '');
  el.style.setProperty('--color', suit.color);
  el.style.setProperty('--deep', suit.deep);
  el.style.setProperty('--soft', suit.color + 'cc');
  el.setAttribute('role', playable ? 'button' : 'img');
  el.setAttribute('aria-label', `${cardName(card)}${card.suit === trumpSuit() ? ', trump' : ''}`);
  const pips = (PIP_SPOTS[card.value] ?? []).map(([x, y]) => `<span style="left:${x}%;top:${y}%">${suit.glyph}</span>`).join('');
  el.innerHTML = `
    <div class="pips" aria-hidden="true">${pips}</div>
    <div class="corner"><span class="rank">${card.label}</span><span class="glyph">${suit.glyph}</span></div>
    ${card.suit === trumpSuit() && S.phase !== 'title' ? '<span class="trump-tag">TRUMP</span>' : ''}
    <div class="medallion" aria-hidden="true">${suit.glyph}</div>
    <div class="card-name">${card.title ? `${card.title} · ` : ''}${suit.name}</div>
    <div class="corner br"><span class="rank">${card.label}</span><span class="glyph">${suit.glyph}</span></div>
    ${keyBadge ? `<span class="key-badge">${keyBadge}</span>` : ''}`;
  return el;
}

function duelistHtml(side) {
  const d = S[side];
  const pct = Math.max(0, (d.life / START_LIFE) * 100);
  const leads = S.leader === side && (S.phase === 'player' || S.phase === 'opp');
  return `
    <div class="who"><div class="avatar" aria-hidden="true">${d.avatar}</div>
      <div><div class="name">${d.name}</div><div class="role">${d.role}</div></div></div>
    <div class="life-row"><span class="life-num">${d.life}</span><span class="life-label">LIFE / ${START_LIFE}</span></div>
    <div class="life-bar"><div class="life-fill" style="width:${pct}%"></div></div>
    <div class="chips">
      <span class="chip ${d.shield > 0 ? 'shield-on' : ''}">⛨ Shield ${d.shield}</span>
      <span class="chip">◆ Shards ${d.shards}</span>
    </div>
    <div class="lead-dot">${leads ? '● leads this trick' : ''}</div>`;
}

function promptText() {
  if (S.phase === 'title') return 'Both hands face up. Every trick burns.';
  if (S.phase === 'over') return S.winner === 'player' ? 'The table is yours.' : 'The Cartographer keeps the table.';
  if (S.phase === 'resolve') return 'The trick resolves…';
  if (S.phase === 'opp') return ledCard() ? 'The Cartographer weighs your card…' : 'The Cartographer leads…';
  const led = ledCard();
  if (!led) return `Your lead — ${SUITS[trumpSuit()].name} ${SUITS[trumpSuit()].glyph} is trump. Play a card.`;
  const mustFollow = S.player.hand.some((c) => c.suit === led.suit);
  return mustFollow
    ? `Follow ${SUITS[led.suit].name} ${SUITS[led.suit].glyph} if you can — highest card takes the trick.`
    : `You cannot follow ${SUITS[led.suit].name} — trump with ${SUITS[trumpSuit()].name} ${SUITS[trumpSuit()].glyph}, or shed a card for shards.`;
}

function render() {
  $('opp-info').innerHTML = duelistHtml('opp');
  $('player-info').innerHTML = duelistHtml('player');
  $('deck-count').textContent = `🂠 Deck ${S.deck.length}`;
  $('trick-banner').textContent = S.phase === 'title'
    ? 'The Open-Hand Duel'
    : `Trick ${S.trickNo} · ${SUITS[trumpSuit()].name} ${SUITS[trumpSuit()].glyph} is trump`;

  const oppHand = $('opp-hand');
  oppHand.innerHTML = '';
  S.opp.hand.forEach((card, i) => {
    const el = cardEl(card);
    const mid = (S.opp.hand.length - 1) / 2;
    el.style.setProperty('--tilt', `${(i - mid) * 2.4}deg`);
    el.style.setProperty('--dip', `${Math.abs(i - mid) * 3}px`);
    oppHand.appendChild(el);
  });

  const legal = S.phase === 'player' ? legalCards(S.player.hand, ledCard()) : [];
  const playerHand = $('player-hand');
  playerHand.innerHTML = '';
  S.player.hand.forEach((card, i) => {
    const playable = legal.includes(card);
    const el = cardEl(card, {
      keyBadge: S.phase === 'player' ? i + 1 : null,
      playable,
      dimmed: S.phase === 'player' && !playable,
      selected: S.selected === i,
    });
    const mid = (S.player.hand.length - 1) / 2;
    el.style.setProperty('--tilt', `${(i - mid) * 2.2}deg`);
    el.style.setProperty('--dip', `${Math.abs(i - mid) * 4}px`);
    if (playable) {
      el.tabIndex = 0;
      el.addEventListener('click', () => playCard('player', card));
      el.addEventListener('mouseenter', () => { S.selected = i; renderSelection(); });
    }
    playerHand.appendChild(el);
  });

  const fateZone = $('fate-zone');
  fateZone.innerHTML = S.fate ? `
    <div class="fate-label">✦ Fate card ✦</div>
    <div class="fate-note"><b>${SUITS[trumpSuit()].name} ${SUITS[trumpSuit()].glyph}</b> is trump<br>this trick</div>` : '';
  if (S.fate) fateZone.insertBefore(cardEl(S.fate), fateZone.children[1]);

  for (const side of ['opp', 'player']) {
    const slot = $(`trick-${side}`);
    slot.className = 'trick-slot';
    slot.innerHTML = `<span class="who-tag">${side === 'opp' ? 'The Cartographer' : 'You'}</span>`;
    const card = S.trick[side];
    if (card) {
      slot.appendChild(cardEl(card));
      if (S.lastResult) slot.classList.add(S.lastResult.winnerSide === side ? 'won' : 'lost');
    } else {
      slot.insertAdjacentHTML('beforeend', `<span>${S.leader === side ? 'leads…' : 'to answer…'}</span>`);
    }
  }

  $('powers').innerHTML = SUIT_ORDER.map((id) => {
    const s = SUITS[id];
    return `<li class="${id === trumpSuit() && S.phase !== 'title' ? 'is-trump' : ''}">
      <span class="dot" style="background:${s.color}">${s.glyph}</span><b>${s.name}</b>
      <span class="pow">${s.power}${id === trumpSuit() && S.phase !== 'title' ? ' · trump' : ''}</span></li>`;
  }).join('');
  $('log').innerHTML = S.log.map((line) => `<li>${line}</li>`).join('');
  $('prompt').textContent = promptText();
  $('sr-status').textContent = promptText();
  const shieldBtn = $('btn-shield');
  shieldBtn.disabled = !(S.phase === 'player' && S.player.shards >= SHIELD_COST);
  shieldBtn.textContent = `⛨ Forge shield · ${SHIELD_COST} shards (you hold ${S.player.shards})`;
}

function renderSelection() {
  [...$('player-hand').children].forEach((el, i) => el.classList.toggle('selected', S.selected === i));
}

function floater(side, text, kind) {
  if (shot) return;
  const el = document.createElement('div');
  el.className = `floater ${kind}`;
  el.textContent = text;
  el.style.left = '118px';
  el.style.top = side === 'opp' ? '120px' : 'calc(100% - 210px)';
  $('floaters').appendChild(el);
  setTimeout(() => el.remove(), 1600);
}

/* ---------------- overlays ---------------- */

function fanHtml(cards) {
  return `<div class="fan">${cards.map((c, i) => {
    const mid = (cards.length - 1) / 2;
    return `<div class="fan-slot" data-i="${i}" style="--tilt:${(i - mid) * 7}deg;--dip:${Math.abs(i - mid) * 9}px"></div>`;
  }).join('')}</div>`;
}
function mountFan(cards) {
  document.querySelectorAll('.fan-slot').forEach((slot, i) => {
    const el = cardEl(cards[i]);
    el.style.setProperty('--tilt', slot.style.getPropertyValue('--tilt'));
    el.style.setProperty('--dip', slot.style.getPropertyValue('--dip'));
    slot.replaceWith(el);
  });
}
function demoCard(label, suit) {
  const all = buildDeck();
  return all.find((c) => c.label === label && c.suit === suit);
}

function showTitle() {
  S.phase = 'title';
  render();
  const fan = [demoCard('A', 'ember'), demoCard('K', 'tide'), demoCard('Q', 'star'), demoCard('J', 'thorn'), demoCard('10', 'ember')];
  const overlay = $('overlay');
  overlay.hidden = false;
  overlay.innerHTML = `
    <div class="panel">
      <div class="kicker">A duel of open hands</div>
      <h1>EMBERGLASS</h1>
      <p class="subtitle">The Open-Hand Duel</p>
      ${fanHtml(fan)}
      <p class="tagline">Both hands lie <b>face up</b> — the Cartographer sees your cards, and you see theirs.
      A <b>Fate card</b> flips every trick to name trump. Win the trick to deal damage and fire your suit's power;
      lose it, and your card <b>shatters into shards</b> you can forge into a shield. Bring them from 20 life to 0.</p>
      <div class="rules-row">
        <div class="rule"><b>1 · Follow or trump</b>Answer the led suit if you can. Trump beats the led suit; anything else loses.</div>
        <div class="rule"><b>2 · Suits have powers</b>Ember +1 damage · Tide draws · Thorn shields · Star grants shards.</div>
        <div class="rule"><b>3 · Losing pays</b>Your shattered card becomes shards. Three shards forge a +3 shield.</div>
      </div>
      <button class="big-btn" id="btn-play" type="button">▶ &nbsp;Sit at the table</button>
      <p class="fineprint">Mouse or keys 1–7 · S forges a shield · winner of each trick leads the next</p>
    </div>`;
  mountFan(fan);
  $('btn-play').addEventListener('click', () => { sfx.flip(); startDuel(); });
  $('btn-play').focus();
}

function showRules() {
  const wasPhase = S.phase;
  const overlay = $('overlay');
  overlay.hidden = false;
  overlay.innerHTML = `
    <div class="panel rules-panel">
      <h1>HOW TO PLAY</h1>
      <ul>
        <li><b>Open hands:</b> you and the Cartographer each hold 5 cards, all face up. Plan against what you can see.</li>
        <li><b>Fate:</b> a Fate card flips each trick; its suit is <b>trump</b> until the next trick.</li>
        <li><b>The trick:</b> the leader plays any card. The follower must follow suit if able; otherwise they may trump or shed a card. Trump beats the led suit, higher rank wins within a suit.</li>
        <li><b>Damage:</b> the winner deals 3, +1 if the winning card is trump, +1 for a Crown (Ace), +1 more for Ember. Shields absorb first.</li>
        <li><b>Suit powers</b> (winner only): Ember burns hotter, Tide draws an extra card, Thorn grows +1 shield, Star falls as +2 shards.</li>
        <li><b>Shards:</b> the losing card shatters into 1 shard (2 for J/Q/K/A). Spend 3 shards any time on your turn to forge +3 shield.</li>
        <li><b>Momentum:</b> both duelists draw after each trick, and the winner leads the next. First to 0 life loses the table.</li>
      </ul>
      <button class="big-btn" id="btn-close-rules" type="button">Back to the table</button>
    </div>`;
  $('btn-close-rules').addEventListener('click', () => {
    if (wasPhase === 'title') showTitle();
    else { overlay.hidden = true; render(); }
  });
}

function showEnd() {
  S.selected = -1;
  render();
  const won = S.winner === 'player';
  if (won) sfx.victory(); else sfx.defeat();
  const overlay = $('overlay');
  overlay.hidden = false;
  overlay.innerHTML = `
    <div class="panel">
      <div class="kicker">${won ? 'The Cartographer folds their map' : 'Your glass goes dark'}</div>
      <h1 class="${won ? '' : 'loss'}">${won ? 'VICTORY' : 'DEFEAT'}</h1>
      <p class="subtitle">${won
        ? 'Every card was face up — and you still out-read the reader.'
        : 'The Cartographer charted your hand to the last shard. Shuffle up and sit again.'}</p>
      <div class="stats">
        <div class="stat"><div class="num">${S.player.life} – ${S.opp.life}</div><div class="lab">Final life</div></div>
        <div class="stat"><div class="num">${S.player.tricksWon} – ${S.opp.tricksWon}</div><div class="lab">Tricks won</div></div>
        <div class="stat"><div class="num">${S.trickNo}</div><div class="lab">Tricks played</div></div>
        <div class="stat"><div class="num">${S.player.damageDealt}</div><div class="lab">Damage dealt</div></div>
      </div>
      <button class="big-btn" id="btn-again" type="button">↻ &nbsp;Play again</button>
      <p class="fineprint">${won ? 'The Fate card is already turning for a rematch.' : 'Tip: duck cheap leads with face cards — their shards forge your shield.'}</p>
    </div>`;
  $('btn-again').addEventListener('click', restart);
  $('btn-again').focus();
  if (won && !shot) spawnConfetti();
}

function spawnConfetti() {
  const colors = ['#e5484d', '#2f7fd0', '#2e9e62', '#d99a16', '#fff3d6'];
  for (let i = 0; i < 70; i++) {
    const el = document.createElement('div');
    el.className = 'confetti';
    el.style.left = `${Math.random() * 100}%`;
    el.style.top = '-20px';
    el.style.background = colors[i % colors.length];
    el.style.animationDuration = `${2.2 + Math.random() * 1.8}s`;
    el.style.animationDelay = `${Math.random() * 0.7}s`;
    $('overlay').appendChild(el);
    setTimeout(() => el.remove(), 5200);
  }
}

function restart() {
  newGame(params.get('seed') ? Number(params.get('seed')) + S.trickNo + 1 : undefined);
  startDuel();
}

/* ---------------- screenshot states (real game states, frozen) ---------------- */

function setupShot(kind) {
  newGame(20261218);
  const take = (label, suit) => {
    const card = demoCard(label, suit);
    S.deck = S.deck.filter((c) => c.id !== card.id);
    return card;
  };
  if (kind === 'title') { showTitle(); return; }

  // A crafted mid-duel: trick 7, Star is trump, the Cartographer has led
  // the Sovereign of Tide and you must answer — follow Tide, trump with
  // Star, or shed the Oracle of Thorn for shards.
  S.player.hand = [take('A', 'ember'), take('10', 'star'), take('Q', 'thorn'), take('7', 'tide'), take('4', 'star')];
  sortHand(S.player.hand);
  S.opp.hand = [take('K', 'thorn'), take('9', 'ember'), take('J', 'tide'), take('6', 'star'), take('3', 'thorn')];
  sortHand(S.opp.hand);
  S.fate = take('8', 'star');
  S.trickNo = 7;
  S.leader = 'opp';
  S.trick = { player: null, opp: take('K', 'tide') };
  S.player.life = 14; S.player.shield = 2; S.player.shards = 3; S.player.tricksWon = 3; S.player.damageDealt = 9;
  S.opp.life = 11; S.opp.shield = 0; S.opp.shards = 2; S.opp.tricksWon = 3; S.opp.damageDealt = 6;
  S.log = [
    'The Cartographer plays Sovereign of Tide.',
    'You win the trick with 10 of Ember: 4 damage. The Cartographer\'s 5 of Tide shatters into 1 shard. Ember burns +1 hotter.',
    'Fate turns: Star ♦ is trump this trick.',
  ];
  S.phase = 'player';
  S.selected = S.player.hand.findIndex((c) => c.id === '7-tide');
  $('overlay').hidden = true;
  render();

  if (kind === 'win' || kind === 'loss') {
    const won = kind === 'win';
    S.trickNo = 13;
    S.player.life = won ? 9 : 0;
    S.opp.life = won ? 0 : 7;
    S.player.shield = won ? 3 : 0;
    S.player.shards = won ? 1 : 4;
    S.player.tricksWon = won ? 8 : 5;
    S.opp.tricksWon = won ? 5 : 8;
    S.player.damageDealt = won ? 21 : 13;
    S.winner = won ? 'player' : 'opp';
    S.phase = 'over';
    S.trick = { player: take('A', 'star'), opp: take('Q', 'ember') };
    S.leader = 'player';
    S.lastResult = { winnerSide: won ? 'player' : 'opp', through: 4, blocked: 0 };
    S.log = [won
      ? 'You win the trick with Crown of Star: 5 damage. The Cartographer\'s Oracle of Ember shatters into 2 shards.'
      : 'The Cartographer wins the trick with Oracle of Ember: 4 damage. Your Crown of Star shatters into 2 shards.'];
    render();
    showEnd();
  }
}

/* ---------------- input ---------------- */

document.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'm') { toggleSound(); return; }
  if (key === 'h') { if ($('overlay').hidden || S.phase === 'title') showRules(); return; }
  if (S.phase === 'title' && (key === ' ' || key === 'enter')) { e.preventDefault(); startDuel(); return; }
  if (S.phase === 'over' && (key === ' ' || key === 'enter' || key === 'r')) { restart(); return; }
  if (key === 'r' && S.phase !== 'title') { restart(); return; }
  if (S.phase !== 'player') return;
  if (key === 's') { forgeShield(); return; }
  const legal = legalCards(S.player.hand, ledCard());
  if (/^[1-9]$/.test(key)) {
    const card = S.player.hand[Number(key) - 1];
    if (card && legal.includes(card)) playCard('player', card);
    else if (card) { S.selected = Number(key) - 1; renderSelection(); sfx.select(); }
    return;
  }
  if (key === 'arrowleft' || key === 'arrowright') {
    e.preventDefault();
    const dir = key === 'arrowleft' ? -1 : 1;
    let i = S.selected === -1 ? 0 : S.selected;
    for (let step = 0; step < S.player.hand.length; step++) {
      i = (i + dir + S.player.hand.length) % S.player.hand.length;
      if (legal.includes(S.player.hand[i])) break;
    }
    S.selected = i;
    sfx.select();
    renderSelection();
    return;
  }
  if ((key === 'enter' || key === ' ') && S.selected >= 0) {
    e.preventDefault();
    const card = S.player.hand[S.selected];
    if (card && legal.includes(card)) playCard('player', card);
  }
});

function toggleSound() {
  setMuted(!isMuted());
  $('btn-sound').textContent = isMuted() ? '♪ Muted' : '♪ Sound';
  if (!isMuted()) sfx.select();
}
$('btn-sound').addEventListener('click', toggleSound);
$('btn-help').addEventListener('click', showRules);
$('btn-restart').addEventListener('click', () => { if (S.phase !== 'title') restart(); });
$('btn-shield').addEventListener('click', forgeShield);

/* ---------------- boot ---------------- */

if (shot) {
  setupShot(shot);
} else {
  newGame(params.get('seed') ? Number(params.get('seed')) : undefined);
  showTitle();
}
