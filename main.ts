// Tumbleworks, a best-physics-sandbox-game-01 entry (Node 22, standard
// library only): the game is this directory's game/ folder, plain static
// files a desktop browser loads offline (game/index.html and its ES modules,
// no library and no network request), and this program hands it in. It copies
// game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library. Build your own game, put 3 or 4 PNG or JPEG screenshots
// in screenshots/ (the first by name is the cover) and run it.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: at most 4 screenshots of 256 KiB each, game/ at most
// 993 entries and 48 MiB, and the dossier text at most 160 KiB.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(checkEntry(out));
  process.exitCode = 1;
}

/**
 * A quick local pre-flight over the entry, so a refusal names its cause
 * before anything is submitted: game/index.html present, screenshots 3 to 4
 * and each a PNG or JPEG under 256 KiB, game/ within its file and byte caps.
 */
function checkEntry(dir) {
  const lines = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    lines.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  }
  let entries = 0;
  let bytes = 0;
  const walk = (path) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      entries += 1;
      const full = join(path, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) bytes += lstatSync(full).size;
    }
  };
  if (existsSync(gameDir)) walk(gameDir);
  if (entries > 993) lines.push(`dossier cap: game/ has ${entries} files and directories (max 993)`);
  if (bytes > 50331648) lines.push(`dossier cap: game/'s files come to ${bytes} bytes (max 50331648)`);
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    lines.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length === 0) lines.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) lines.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > 262144) lines.push(`dossier cap: screenshots/${name} is ${size} bytes (max 262144)`);
    }
  }
  return lines.length === 0
    ? 'main.ts: pre-flight found nothing else wrong; see buildDossier\'s message above.'
    : `main.ts: pre-flight:\n${lines.map((line) => `  ${line}`).join('\n')}`;
}
