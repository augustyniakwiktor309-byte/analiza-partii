// Copies the Stockfish WASM build (lite, single-threaded: no COOP/COEP headers needed)
// from node_modules into public/stockfish/, where the browser loads it as a Web Worker.
// Runs automatically after `npm install` (postinstall) and before dev/build.
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const src = join(root, 'node_modules', 'stockfish', 'bin');
const dst = join(root, 'public', 'stockfish');
const files = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];

mkdirSync(dst, { recursive: true });
for (const f of files) {
  const from = join(src, f);
  if (!existsSync(from)) {
    console.error(`Missing ${from}. Run "npm install" first.`);
    process.exit(1);
  }
  copyFileSync(from, join(dst, f));
}
console.log(`Stockfish copied to public/stockfish/ (${files.join(', ')})`);
