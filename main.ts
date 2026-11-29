// main.ts — hands Tumbleworks in: copies game/ and screenshots/ from
// this repository to the output directory and writes dossier.json with
// buildDossier from vendor/makefun-game.ts. Node 22 standard library only.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const root = dirname(fileURLToPath(import.meta.url));

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
// The dossier is built from the copied game/ and screenshots/ only, so
// two runs over the same repository write identical bytes. The four
// screenshots/ files are the judged cover images (first by name), so
// they are copied verbatim — never regenerated or re-encoded here.
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`tumbleworks: wrote ${outDir} (dossier.json ${dossier.length} bytes, 4 screenshots)`);
