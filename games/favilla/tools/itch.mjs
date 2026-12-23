// Prepara itch/favilla-itch.zip: il gioco in un solo file, più le licenze dei materiali di terzi.
import { copyFileSync, mkdirSync, rmSync, writeFileSync, readFileSync, statSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
await import('./build.mjs'); const D = 'itch/pacchetto', L = (n, f) => `===== ${n} =====\n\n${readFileSync(f, 'utf8').trim()}\n`;
rmSync(D, { recursive: true, force: true }); rmSync('itch/favilla-itch.zip', { force: true }); mkdirSync(D, { recursive: true }); copyFileSync('index.html', D + '/index.html');
writeFileSync(D + '/LICENSES.txt', [L('three.js', 'node_modules/three/LICENSE'), L('Grandstander', 'node_modules/@fontsource/grandstander/LICENSE')].join('\n'));
execFileSync('zip', ['-9qj', 'itch/favilla-itch.zip', D + '/index.html', D + '/LICENSES.txt']); rmSync(D, { recursive: true }); console.log('itch/favilla-itch.zip', (statSync('itch/favilla-itch.zip').size / 1e6).toFixed(1) + ' MB');
