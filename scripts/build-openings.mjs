// Generates src/chess/openings.json from lichess-org/chess-openings TSV files (CC0).
// Usage: node scripts/build-openings.mjs
// Output format: { "<EPD>": ["<ECO>", "<name>"] }  (EPD = first 4 fields of FEN)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dataDir = join(root, 'scripts', 'openings-data');
const out = {};
let count = 0;

for (const file of readdirSync(dataDir).filter((f) => f.endsWith('.tsv')).sort()) {
  const lines = readFileSync(join(dataDir, file), 'utf8').split(/\r?\n/).slice(1);
  for (const line of lines) {
    if (!line.trim()) continue;
    const [eco, name, pgn] = line.split('\t');
    const chess = new Chess();
    try {
      chess.loadPgn(pgn);
    } catch {
      console.warn('Skipping invalid line:', line);
      continue;
    }
    const epd = chess.fen().split(' ').slice(0, 4).join(' ');
    out[epd] = [eco, name];
    count++;
  }
}

writeFileSync(join(root, 'src', 'chess', 'openings.json'), JSON.stringify(out));
console.log(`Wrote ${Object.keys(out).length} positions (${count} lines).`);
