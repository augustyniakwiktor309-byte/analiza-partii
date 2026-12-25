// Collects the licence texts of everything shipped with the app into public/licencje.txt.
// Runs before every build. Electron and Chromium add their own licence files to the packaged program.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (p) => readFileSync(p, 'utf8').replaceAll('\r', '').trim();
const lock = JSON.parse(read(join(root, 'package-lock.json')));

const parts = [
  `ANALIZA PARTII: LICENCJE

Program: GNU General Public License v3 lub nowsza (pełny tekst w pliku LICENSE).
Program jest rozpowszechniany BEZ ŻADNEJ GWARANCJI.
Silnik: Stockfish (GPLv3), wersja WASM z pakietu "stockfish": https://github.com/nmrugg/stockfish.js
Baza otwarć: https://github.com/lichess-org/chess-openings (CC0)

Poniżej licencje użytych pakietów.`,
];
const missing = [];
for (const [path, meta] of Object.entries(lock.packages)) {
  if (!path || meta.dev || meta.devOptional) continue;
  const dir = join(root, path);
  if (!existsSync(dir)) continue; // optional package for another system
  const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
  const files = readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice)/i.test(f)).sort();
  if (!files.length) missing.push(`${name} (${meta.license})`);
  const texts = files.map((f) => read(join(dir, f)));
  parts.push([`${name} ${meta.version} (${meta.license ?? 'brak informacji'})`, ...texts].join('\n\n'));
}
writeFileSync(join(root, 'public', 'licencje.txt'), parts.join(`\n\n${'='.repeat(78)}\n\n`) + '\n');
console.log(`Licences: ${parts.length - 1} packages${missing.length ? `; no licence file in: ${missing.join(', ')}` : ''}`);
