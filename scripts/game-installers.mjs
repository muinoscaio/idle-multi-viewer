// Copies the Windows installer and the AppImage once per catalog game, with the game's id in
// the name (Idle-Multi-Viewer-huntera-Setup-Win64.exe). A new hub opened from one of these
// copies starts with only that game. The names carry no version, so the link
// releases/latest/download/<name> always gives the newest one.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { GAME_CATALOG } = require('../dist/shared/catalog.js');

const releaseDir = process.argv[2] ?? 'release';
const outDir = path.join(releaseDir, 'games');
const kinds = [
  [/^Idle-Multi-Viewer-\d[\d.]*-Setup-Win64\.exe$/, 'Setup-Win64.exe'],
  [/^Idle-Multi-Viewer-\d[\d.]*-Linux-x86_64\.AppImage$/, 'Linux-x86_64.AppImage'],
];

fs.mkdirSync(outDir, { recursive: true });
let copies = 0;
for (const file of fs.readdirSync(releaseDir)) {
  const kind = kinds.find(([pattern]) => pattern.test(file));
  if (!kind) continue;
  for (const game of GAME_CATALOG) {
    const target = path.join(outDir, `Idle-Multi-Viewer-${game.id}-${kind[1]}`);
    fs.copyFileSync(path.join(releaseDir, file), target);
    if (file.endsWith('.AppImage')) fs.chmodSync(target, 0o755);
    copies += 1;
  }
}
if (copies === 0) {
  console.error(`No installer found in ${releaseDir}`);
  process.exit(1);
}
console.log(`${copies} copies in ${outDir}`);
