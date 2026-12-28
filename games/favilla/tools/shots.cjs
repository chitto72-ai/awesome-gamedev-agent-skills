// Prova il gioco vero in Chromium e scatta fotogrammi. uso: node tools/shots.cjs cartella scena...
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const [dir, ...want] = process.argv.slice(2); fs.mkdirSync(dir, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const mob = want.includes('mobile'), p = await b.newPage({ viewport: mob ? { width: 844, height: 390 } : want.includes('grande') ? { width: 1920, height: 1080 } : { width: 1280, height: 720 }, hasTouch: mob, isMobile: mob });
  p.on('pageerror', e => console.log('ERRORE', e.message)); p.on('console', m => /error|warn/i.test(m.type()) && !/ERR_|Failed to load|GPU stall|GL Driver|useProgram/.test(m.text()) && console.log(m.type(), m.text().slice(0, 600)));
  await p.goto('file://' + path.resolve(__dirname, '../index.html') + '?test'); await p.waitForFunction(() => globalThis.favilla, null, { timeout: 60000 }); await p.evaluate(() => { favilla.view.auto = false; });
  const shot = async n => { await p.screenshot({ path: `${dir}/${n}.png`, timeout: 120000 }); console.log(n, await p.evaluate(() => JSON.stringify({ st: favilla.state, tri: favilla.view.info?.triangles }))); };
  const pronto = async () => { await p.waitForTimeout(500); await p.waitForFunction(() => !document.querySelector('#wipe').classList.contains('on'), null, { timeout: 60000 }); await p.waitForTimeout(450); };
  const run = (n, dt = 1 / 30) => p.evaluate(([n, dt]) => { for (let i = 0; i < n; i++) favilla.tick(dt); }, [n, dt]);
  for (const s of want) {
    if (s === 'title') { await run(12, .1); await shot('title'); }
    if (s === 'map') { await p.evaluate(() => { favilla.save.done = 3; favilla.save.lv = { prati: { time: 61.2, rank: 'S', dreams: [true, true, true] }, bosco: { time: 88, rank: 'A', dreams: [true, false, false] } }; favilla.toMap(1); }); await pronto(); await run(30, .1); await shot('map'); }
    // mappa:atto  la mappa di quell'atto, tutta aperta
    if (s.startsWith('mappa')) { const a = +s.split(':')[1]; await p.evaluate(a => { Object.assign(favilla.save, { done: [3, 6, 11, 16][a], intro: true, a1: true, a2: true, a3: true }); favilla.toMap([1, 5, 10, 14][a]); }, a); await pronto(); await run(30, .1); await shot(s.replaceAll(':', '_')); }
    // rt:indice:tick  rigioca il percorso trovato dal bot fino a quel passo, con zoom facoltativo
    if (s.startsWith('rt')) { const [, i, t, z] = s.split(':').map(Number), route = JSON.parse(fs.readFileSync(`/tmp/favilla/route${i}.json`)); await p.evaluate(i => { favilla.save.done = Math.max(1, i); if (favilla.state !== 'play') favilla.enter(i); else favilla.enter(i); }, i); await pronto();
      const ok = await p.evaluate(([route, t, z]) => { const seq = []; for (const [x, j, d, n = 1] of route) for (let k = 0; k < n; k++) seq.push({ x, jump: !!j, dash: !!d }); const w = favilla.W; favilla.step(w, { x: 0 }); let i = 0; for (; i < t - 70 && i < seq.length; i++) { favilla.step(w, seq[i]); w.ev = []; } favilla.view.camP.set(w.p.x + 2, w.p.y + 3, 17); favilla.view.cy = w.p.y; if (z) favilla.view.zoomTest = z; favilla.bot(() => seq[i++] || { x: 0 }); return [w.p.x, w.p.hp, w.done]; }, [route, t, z]);
      await run(35); console.log(JSON.stringify(ok)); await shot(s.replaceAll(':', '_')); }
    // caccia:x  la fuga con l'ombra addosso
    if (s.startsWith('caccia')) { const x = +s.split(':')[1]; await p.evaluate(() => { favilla.save.done = 12; favilla.enter(10); }); await pronto(); await p.evaluate(x => { const w = favilla.W; w.p.x = x; w.p.y = 1; w.front = x - 6.5; favilla.view.camP.set(x + 2, 4, 18); favilla.bot(() => ({ x: 1 })); }, x); await run(16); await shot(s.replaceAll(':', '_')); }
    // lv:indice:x:y  mette Favilla in un punto del livello
    if (s.startsWith('lv')) { const [, i, x, y] = s.split(':').map(Number); await p.evaluate(i => { favilla.save.done = Math.max(3, i); favilla.enter(i); }, i); await pronto();
      await p.evaluate(([x, y]) => { const w = favilla.W; if (!isNaN(x)) { w.p.x = x; w.p.y = y; favilla.view.camP.set(x + 2, y + 3, 18); favilla.view.cy = y; } w.p.hp = 99; favilla.bot(() => ({ x: 1, jump: false, dash: false })); }, [x, y]); await run(9); await shot(s.replaceAll(':', '_')); }
  }
  await b.close();
})();
