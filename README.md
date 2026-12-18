# Emberglass — The Open-Hand Duel

A complete, original card game for the desktop browser. Both hands lie
**face up** on a midnight glass table: you can see every card the
Cartographer holds, and they can see yours. There is no luck of the hidden
hand here — only reading, baiting, and timing.

## The twist

- **Open hands.** Perfect information, every trick. Lead into a suit they
  cannot answer, bait out their trump with a 3, or duck a cheap lead and
  take the shards.
- **The Fate card.** A new Fate card flips every trick and its suit is
  trump — the table's allegiance changes under your feet, trick by trick.
- **Suits have powers.** Win a trick and the winning suit fires: **Ember ♥**
  deals +1 damage, **Tide ♠** draws an extra card, **Thorn ♣** grows +1
  shield, **Star ♦** falls as +2 shards.
- **Losing pays.** Your losing card shatters into shards (2 for a face
  card). Three shards forge a +3 shield, so a well-chosen loss is a
  resource, not a mistake.
- **Momentum.** The winner of each trick leads the next. Damage is 3, +1
  for trump, +1 for a Crown (Ace), +1 more for Ember. First duelist from
  20 life to 0 loses the table.

Follow the led suit if you can; otherwise trump it or shed a card. That is
the whole rulebook — the depth is in the open information.

## Play

Static files, no build step, no network:

```sh
node serve.ts        # then open http://localhost:8080
```

Mouse: click a highlighted card. Keyboard: `1`–`7` play, `←`/`→` + `Enter`
select, `S` forges a shield, `H` rules, `M` sound, `R` restart.
Add `?seed=123` for a reproducible shuffle. Sounds are synthesised with
WebAudio — there are no audio or image assets at all; every card is drawn
with CSS.

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `src/deck.js`
  pure rules, `src/ai.js` the Cartographer, `src/audio.js`, `src/main.js`)
- `screenshots/` — title, mid-duel table, victory and defeat, rendered by
  the game's own code (`?shot=title|table|win|loss`)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output and writes `dossier.json` via `vendor/makefun-game.ts`
- `serve.ts` — tiny local static server for play-testing

MIT licensed. Original idea, art, names and sounds.
