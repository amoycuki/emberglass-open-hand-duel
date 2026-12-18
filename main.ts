// Emberglass — The Open-Hand Duel: hand-in program (Node 22, stdlib only).
//
// The game itself is the static site under game/ (index.html + style.css +
// src/*.js, no build step, no network). This program hands it in: it copies
// game/ and screenshots/ from beside this file into the output directory
// (/output in the grader, $MAKEFUN_OUTPUT_DIR locally) and writes
// dossier.json there with buildDossier from the vendored make.fun library,
// so the judge's summary is built exactly the way the gate rebuilds it.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:    node serve.ts   then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps: 3-4 screenshots of at most 256 KiB, a game tree that fits
// beside them, and a dossier text budget our source stays well inside.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn(): void {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
  try {
    const dossier = buildDossier(out, caps);
    writeFileSync(join(out, 'dossier.json'), dossier);
    // Read it back: a hand-in that cannot be read back is not handed in.
    const back = readFileSync(join(out, 'dossier.json'));
    if (!back.equals(Buffer.from(dossier))) {
      console.error('main.ts: dossier.json read-back does not match what was written.');
      process.exitCode = 1;
      return;
    }
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: dossier refused: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
  console.log('Emberglass handed in: game/, screenshots/ and dossier.json are in the output.');
}

handIn();
