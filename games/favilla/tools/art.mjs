// Rigenera tutta la grafica con Blender. Serve un Python con bpy: BLENDER_PY=/percorso/python npm run art
import { writeFileSync, mkdirSync } from 'node:fs'; import { spawn } from 'node:child_process';
import { LEVELS } from '../src/levels.js';
const py = process.env.BLENDER_PY || 'python3', only = process.argv[2], run = (...a) => new Promise((ok, no) => spawn(py, a, { stdio: ['ignore', 'ignore', 'inherit'] }).on('exit', c => c ? no(new Error(a.join(' '))) : ok()));
mkdirSync('build', { recursive: true }); writeFileSync('build/levels.json', JSON.stringify(LEVELS));
if (only !== 'storia') await Promise.all([run('blender/models.py', 'build/models.glb', 'build/favilla.blend'), ...LEVELS.map((_, i) => run('blender/terrain.py', 'build/levels.json', String(i), `build/terrain${i}.glb`))]);
if (only !== 'modelli') for (const i of [1, 2, 3, 4]) await run('blender/story.py', 'build/favilla.blend', String(i), `build/storia${i}.jpg`, process.env.SPP || '48');
