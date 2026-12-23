// Comprime i GLB e impacchetta tutto in un solo index.html apribile con un doppio clic.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import { build } from 'esbuild';
import { gzipSync } from 'node:zlib'; import { NodeIO, Logger } from '@gltf-transform/core'; import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'; import { reorder, quantize, weld } from '@gltf-transform/functions'; import { MeshoptEncoder } from 'meshoptimizer';
import { LEVELS } from '../src/levels.js';
await MeshoptEncoder.ready; const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
// posizioni su una griglia di 2 mm: i byte bassi diventano zeri e si comprimono
const griglia = d => { for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'); a.setArray(a.getArray().map(v => Math.round(v * 512) / 512)); } };
for (const n of ['models', ...LEVELS.map((_, i) => 'terrain' + i)]) { if (!existsSync(`build/${n}.glb`)) continue; /* bastano i .min.glb già pronti */ const d = (await io.read(`build/${n}.glb`)).setLogger(new Logger(Logger.Verbosity.WARN)); await d.transform(weld(), griglia, quantize({ pattern: /^(NORMAL|COLOR_0)$/, quantizeNormal: 8, quantizeColor: 10 }), reorder({ encoder: MeshoptEncoder })); d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE }); await io.write(`build/${n}.min.glb`, d); }
// i GLB, già compressi con meshopt, entrano nella pagina anche sotto gzip: il browser li riapre da solo
const zip = { name: 'glb-gzip', setup: b => b.onLoad({ filter: /\.glb$/ }, a => ({ contents: gzipSync(readFileSync(a.path), { level: 9 }), loader: 'binary' })) };
const r = await build({ plugins: [zip], entryPoints: ['src/main.js'], bundle: true, format: 'esm', minify: true, write: false, loader: { '.jpg': 'dataurl' }, target: 'es2022', legalComments: 'none' });
const font = [600, 800, 900].map(w => `@font-face{font-family:Grandstander;font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/grandstander/files/grandstander-latin-${w}-normal.woff2`).toString('base64')}) format('woff2')}`).join('\n');
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script'); writeFileSync('index.html', readFileSync('src/index.html', 'utf8').replace('/*GIOCO*/', () => js).replace('/*CARATTERE*/', () => font)); console.log('index.html', (js.length / 1e6).toFixed(1) + ' MB');
