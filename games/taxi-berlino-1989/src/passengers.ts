import * as THREE from 'three';
import { Geo } from './geo';

/** Ciò che i passeggeri "sentono" della guida, a ogni passo di simulazione. */
export interface Ride {
  kmh: number; inPuddle: boolean; drifting: boolean; sinceHorn: number; onKerb: boolean;
  t: number; // secondi dalla salita
  arriving: boolean; // vicino alla fermata: le regole di velocità minima si sospendono
}
export type RideEvent = 'crash' | 'splash' | 'horn' | 'pedestrian' | 'fine';

export interface Passenger {
  id: string; name: string; rule: string; tip: string; meter: string;
  gauge: { min?: number; max?: number };
  pace: number; // m/s medi concessi: decide il tempo aggiunto alla corsa
  voice: number;
  exitKmh: number; // velocità massima a cui accetta di scendere
  /** Variazione di condizione al secondo; negativa = richiesta violata. */
  feel(r: Ride): number;
  react: Partial<Record<RideEvent, number>>;
  crash: number; // moltiplicatore danni da urto
  hello: string; good: string[]; bad: string[]; ouch: string[]; bye: string; quit: string;
}

export const PASSENGERS: Passenger[] = [
  {
    id: 'cat', name: 'Frau Krause e Mauzi', rule: 'Evita le pozzanghere', tip: 'Il gatto odia l’acqua: le macchie blu sulla mappa sono pozzanghere.',
    meter: 'Calma del gatto', gauge: {}, pace: 11.5, voice: 1.5, exitKmh: 14, crash: 1,
    feel: (r) => (r.inPuddle ? -20 : 2), react: { splash: -14 },
    hello: 'Mauzi odia l’acqua. Se si bagna, morde lei, non me.',
    good: ['Senta come fa le fusa!', 'Asciutto come un biscotto.', 'Mauzi approva la traiettoria.'],
    bad: ['ACQUA! Mauzi ha tirato fuori le unghie!', 'Mi sta salendo in testa!', 'Quella era una pozzanghera, signore!'],
    ouch: ['Il gatto ha visto Dio.', 'Mauzi ora è sul lunotto!'], bye: 'Mauzi le regala mezzo topo. E la mancia.', quit: 'Il gatto guida meglio di lei. Scendiamo!',
  },
  {
    id: 'cake', name: 'Nonna Hilde', rule: 'Vai piano, ho una torta', tip: 'Resta sotto i 50 km/h e non sbattere: la torta è sul tetto.',
    meter: 'Integrità torta', gauge: { max: 50 }, pace: 8.6, voice: 1.25, exitKmh: 14, crash: 1.7,
    feel: (r) => (r.drifting ? -14 : r.kmh > 52 ? -5 - (r.kmh - 52) * 0.5 : 1.2), react: { splash: -2 },
    hello: 'Foresta Nera, tre piani. Vada piano o la mangia lei, dal cruscotto.',
    good: ['Bravo, neanche una ciliegia fuori posto.', 'Così guidava il mio Otto.', 'La panna ringrazia.'],
    bad: ['PIANO! La panna sta migrando!', 'Ho visto volare una ciliegia!', 'Non è un rally, è un dolce!'],
    ouch: ['Il secondo piano è diventato il primo!', 'La mia Foresta Nera!'], bye: 'Intera! Ne tenga una fetta.', quit: 'Questa non è più una torta. È una zuppa.',
  },
  {
    id: 'spy', name: 'Agente „Viktor“', rule: 'Non fermarti mai', tip: 'Sopra i 15 km/h, sempre. Lui scende al volo.',
    meter: 'Copertura', gauge: { min: 15 }, pace: 12.5, voice: 0.62, exitKmh: 65, crash: 0.7,
    feel: (r) => (r.kmh < 15 && r.t > 3.5 && !r.arriving ? -17 : 2.5), react: { horn: -1, fine: 6 },
    hello: 'Ci seguono. Se si ferma, io non sono mai esistito.',
    good: ['Bene. Li abbiamo quasi seminati.', 'La Trabant beige ci ha persi.', 'Lei non mi ha mai visto.'],
    bad: ['Perché siamo FERMI?!', 'Si muova! L’ombrello ci sta fissando!', 'Un taxi fermo è un taxi morto!'],
    ouch: ['Sottile. Molto sottile.', 'Così ci sentono fino a Mosca!'], bye: 'Scendo al volo. I soldi sono nel posacenere.', quit: 'Copertura saltata. Addio, compagno.',
  },
  {
    id: 'punk', name: 'Zack dei Kaputt', rule: 'Più veloce, mi annoio', tip: 'Tieni il taxi sopra i 55 km/h: lui vive di adrenalina.',
    meter: 'Adrenalina', gauge: { min: 55 }, pace: 14, voice: 0.95, exitKmh: 25, crash: 0.35,
    feel: (r) => (r.kmh > 55 ? 11 : r.t < 4 || r.arriving ? 0 : -6.5), react: { crash: 3, splash: 4, fine: 12 },
    hello: 'Ho un concerto tra due minuti. Guida come se il motore fosse rubato.',
    good: ['SÌÌÌ! Questo è il ritornello!', 'La cresta sta prendendo il vento!', 'Più forte del basso!'],
    bad: ['Mia nonna ti sorpassa. È sepolta.', 'Zzz… siamo già arrivati?', 'Schiaccia quel pedale!'],
    ouch: ['Bella! Rifallo!', 'Assolo di paraurti!'], bye: 'Sei nella lista. Ingresso gratis, forse.', quit: 'Noia mortale. Vado a piedi, è più punk.',
  },
  {
    id: 'mime', name: 'Marcel, mimo', rule: 'Silenzio: niente clacson', tip: 'Non toccare H. I pedoni vanno schivati a mano.',
    meter: 'Quiete', gauge: {}, pace: 11.5, voice: 0, exitKmh: 14, crash: 1.4,
    feel: () => 2, react: { horn: -26, pedestrian: -10 },
    hello: '(indica le orecchie, poi il clacson, poi fa il gesto della gola tagliata)',
    good: ['(applaude senza rumore)', '(annusa un fiore che non c’è)', '(pollice in su)'],
    bad: ['(si tappa le orecchie, piange)', '(mima un infarto)', '(ti cancella dal mondo con la mano)'],
    ouch: ['(rimbalza su una parete invisibile)', '(cade per tre piani di scale inesistenti)'], bye: '(ti paga con soldi veri, sorprendentemente)', quit: '(apre una porta invisibile e se ne va)',
  },
  {
    id: 'crystal', name: 'Baronessa von Glas', rule: 'Non toccare niente: è cristallo', tip: 'Un lampadario sul tetto: ogni urto e ogni marciapiede costano caro.',
    meter: 'Gocce intatte', gauge: {}, pace: 11, voice: 1.7, exitKmh: 14, crash: 3,
    feel: (r) => (r.onKerb && r.kmh > 8 ? -9 : 1.5), react: { pedestrian: -10 },
    hello: 'Lampadario boemo, 1.200 gocce. Le ho contate. Le riconterò.',
    good: ['Tintinna in do maggiore. Incantevole.', '1.200 gocce. Per ora.', 'Guida quasi aristocratica.'],
    bad: ['Il marciapiede non è una strada!', 'Questo tintinnio costa tremila marchi!', 'Le mie gocce!'],
    ouch: ['CRISTALLO! Letteralmente!', '1.140 gocce… 1.139…'], bye: 'Miracolo. Tenga, compri una giacca decente.', quit: 'Lei ha ucciso un lampadario. Mi faccia scendere.',
  },
  {
    id: 'dj', name: 'DJ Traktor', rule: 'Suona il clacson a tempo', tip: 'Premi H almeno ogni 4 secondi: il clacson è la sua cassa.',
    meter: 'Groove', gauge: {}, pace: 12.5, voice: 0.8, exitKmh: 18, crash: 0.8,
    feel: (r) => (Math.min(r.sinceHorn, r.t) > 4 ? -11 : 3), react: { horn: 3 },
    hello: 'La techno sta per nascere e le manca il clacson. H, fratello. A tempo.',
    good: ['Questo lo campiono!', 'BUM. HONK. BUM. Genio.', 'Tra dieci anni balleranno su questo.'],
    bad: ['Dov’è il clacson? Il pezzo muore!', 'Silenzio? In che anno siamo, 1950?', 'HONK! Dammi un honk!'],
    ouch: ['Bel rullante!', 'Quello era fuori tempo.'], bye: 'Ti metto nei crediti: „feat. Taxi“.', quit: 'Zero groove. Prendo la metro, almeno stride.',
  },
  {
    id: 'stunt', name: 'Rolf, stuntman', rule: 'Derapa, sono in prova', tip: 'Spazio in curva: ogni derapata lo ricarica.',
    meter: 'Brivido', gauge: {}, pace: 12.5, voice: 0.72, exitKmh: 30, crash: 0.25,
    feel: (r) => (r.drifting ? 34 : r.t < 4 || r.arriving ? 0 : -4.2), react: { crash: 4, fine: 10 },
    hello: 'Domani giro una scena a Babelsberg. Freno a mano, prego.',
    good: ['DI TRAVERSO! Stupendo!', 'Ciak, buona la prima!', 'Ho perso una lente a contatto!'],
    bad: ['Sempre dritto? Sono uno stuntman, non un pacco.', 'Freno a mano. È quella leva lì.', 'Mi si sta fermando il cuore. Di noia.'],
    ouch: ['Senza controfigura!', 'Questo lo teniamo nel montaggio!'], bye: 'Assunto! Tieni, comprati gomme nuove.', quit: 'Troppo sicuro per me. Salto!',
  },
];

// ---- modelli 3D --------------------------------------------------------------
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const LOOK: Record<string, [coat: string, legs: string, hair: string]> = {
  cat: ['#7d3b5c', '#3a2a35', '#c9c4bd'], cake: ['#5f7a52', '#4b4038', '#e8e4dc'], spy: ['#8a7550', '#23211f', '#2a2522'],
  punk: ['#1b1b20', '#8c1f2b', '#39e06b'], mime: ['#f1f1ee', '#14161a', '#14161a'], crystal: ['#4a4fa3', '#2b2e66', '#e7cf8a'],
  dj: ['#e5542b', '#2b3a52', '#1d1512'], stunt: ['#e9e4d4', '#c5271c', '#e2b13c'],
};

export function makeFigure(id: string): THREE.Mesh {
  const [coat, legs, hair] = LOOK[id], g = new Geo(), skin = id === 'mime' ? '#ffffff' : id === 'dj' ? '#7a4d33' : '#dba987';
  for (const s of [-1, 1]) {
    g.box(0.2, 0.75, 0.22, s * 0.14, 0, 0, legs);
    g.at(new THREE.BoxGeometry(0.15, 0.62, 0.17), s * 0.36, 1.12, 0, coat, 0, 0, s * 0.22);
  }
  const long = id === 'spy' || id === 'cat' || id === 'crystal';
  g.cyl(0.25, long ? 0.38 : 0.3, long ? 0.95 : 0.7, 0, long ? 0.48 : 0.72, 0, coat, 8);
  g.box(0.32, 0.34, 0.32, 0, 1.48, 0, skin);
  if (id === 'punk') for (let i = 0; i < 4; i++) g.at(new THREE.ConeGeometry(0.07, 0.42, 4), 0, 1.98, 0.14 - i * 0.1, hair, -i * 0.12);
  else if (id === 'spy') { g.cyl(0.36, 0.36, 0.05, 0, 1.78, 0, hair, 10); g.cyl(0.19, 0.22, 0.2, 0, 1.82, 0, hair, 8); }
  else if (id === 'mime') g.cyl(0.24, 0.2, 0.1, 0.05, 1.8, 0, '#b5202a', 10);
  else if (id === 'stunt') g.at(new THREE.SphereGeometry(0.28, 8, 6), 0, 1.72, 0, '#c5271c');
  else if (id === 'dj') { g.box(0.34, 0.12, 0.34, 0, 1.78, 0, hair); for (const s of [-1, 1]) g.box(0.08, 0.2, 0.2, s * 0.2, 1.56, 0, '#ffd23c'); }
  else { g.box(0.36, 0.16, 0.36, 0, 1.74, 0, hair); g.at(new THREE.SphereGeometry(0.15, 6, 5), 0, 1.95, -0.06, hair); }
  return new THREE.Mesh(g.build(), mat);
}

/** L'oggetto impossibile legato al tetto. Dondola con la guida e si rovina con la condizione. */
export function makeCargo(id: string): THREE.Group {
  const root = new THREE.Group();
  const part = (g: Geo) => { const m = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(g.build(), mat); root.add(m); return m; };
  if (id === 'cake') {
    part(new Geo().cyl(0.66, 0.6, 0.05, 0, 0, 0, '#d9dde0', 14));
    [0.54, 0.4, 0.26].forEach((r, i) => {
      const g = new Geo();
      g.cyl(r, r, 0.2, 0, 0.05 + i * 0.3, 0, '#4b2415', 14).cyl(r + 0.03, r + 0.03, 0.1, 0, 0.25 + i * 0.3, 0, '#fff4e6', 14);
      const n = 8 - i * 2;
      for (let k = 0; k < n; k++) g.at(new THREE.SphereGeometry(0.06, 6, 4), Math.cos((k / n) * 6.283) * (r - 0.05), 0.4 + i * 0.3, Math.sin((k / n) * 6.283) * (r - 0.05), '#d3172b');
      part(g).name = 'layer';
    });
  } else if (id === 'cat') {
    const g = new Geo().box(0.9, 0.06, 0.62, 0, 0, 0, '#b98a4e').box(0.9, 0.06, 0.62, 0, 0.6, 0, '#b98a4e');
    for (let i = 0; i < 7; i++) for (const z of [-0.29, 0.29]) g.box(0.03, 0.56, 0.03, -0.42 + i * 0.14, 0.05, z, '#d9b679');
    g.box(0.24, 0.24, 0.42, 0, 0.08, -0.03, '#e07a26').box(0.24, 0.22, 0.2, 0, 0.26, 0.17, '#e07a26');
    for (const s of [-1, 1]) g.at(new THREE.ConeGeometry(0.06, 0.12, 4), s * 0.08, 0.53, 0.17, '#e07a26');
    part(g);
  } else if (id === 'spy') {
    part(new Geo().box(0.95, 0.5, 0.34, 0, 0, 0, '#3b2c1f').box(0.3, 0.08, 0.08, 0, 0.5, 0, '#c9a24a').box(0.97, 0.06, 0.36, 0, 0.3, 0, '#c9a24a').cyl(0.02, 0.02, 0.9, 0.4, 0.5, 0, '#c7cdd0', 4));
  } else if (id === 'punk') {
    const g = new Geo().box(0.95, 0.85, 0.5, 0, 0, 0, '#17171b').box(0.85, 0.5, 0.04, 0, 0.06, -0.26, '#55504a').box(0.85, 0.12, 0.05, 0, 0.66, -0.26, '#c9a24a');
    for (const s of [-1, 1]) g.at(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 12), s * 0.21, 0.31, -0.29, '#26262b', Math.PI / 2);
    part(g);
  } else if (id === 'mime') {
    const g = new Geo(), c = '#eef3f5', t = 0.035;
    for (const a of [-0.45, 0.45]) for (const b of [-0.4, 0.4]) g.box(t, 0.85, t, a, 0, b, c).box(0.93, t, t, 0, a > 0 ? 0.83 : 0, b, c).box(t, t, 0.83, a, b > 0 ? 0.83 : 0, 0, c);
    part(g.cyl(0.2, 0.17, 0.09, 0, 0.04, 0, '#b5202a', 10));
  } else if (id === 'crystal') {
    const g = new Geo().cyl(0.03, 0.03, 0.95, 0, 0, 0, '#d8b24c', 5);
    [[0.62, 0.32, 12], [0.42, 0.6, 8]].forEach(([r, y, n]) => {
      g.at(new THREE.TorusGeometry(r, 0.03, 4, 16), 0, y, 0, '#d8b24c', Math.PI / 2);
      for (let k = 0; k < n; k++) g.at(new THREE.OctahedronGeometry(0.075), Math.cos((k / n) * 6.283) * r, y - 0.12, Math.sin((k / n) * 6.283) * r, '#e4f7ff');
    });
    const m = part(g); m.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.2, emissive: '#7fa9bd', emissiveIntensity: 0.35 });
  } else if (id === 'dj') {
    const m = part(new Geo().at(new THREE.IcosahedronGeometry(0.46, 1), 0, 0.5, 0, '#c9d4dc').cyl(0.16, 0.24, 0.1, 0, 0, 0, '#22262a'));
    m.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.6, flatShading: true, emissive: '#5c3a86', emissiveIntensity: 0.5 });
    m.name = 'spin';
  } else {
    const g = new Geo();
    for (const [x, z] of [[-0.3, 0], [0.3, 0.1], [0, -0.3]]) g.box(0.4, 0.05, 0.4, x, 0, z, '#e8551d').at(new THREE.ConeGeometry(0.16, 0.65, 8), x, 0.36, z, '#e8551d').cyl(0.1, 0.125, 0.12, x, 0.3, z, '#f4f1e8');
    part(g);
  }
  return root;
}

// ---- ritratto 2D -------------------------------------------------------------
export function drawPortrait(c: CanvasRenderingContext2D, id: string, cond: number, upset: boolean, t: number): void {
  const [coat, , hair] = LOOK[id], W = 120;
  const skin = id === 'mime' ? '#fbfaf6' : id === 'dj' ? '#8a583b' : '#e3b08c';
  c.setTransform(c.canvas.width / W, 0, 0, c.canvas.width / W, 0, 0);
  c.fillStyle = cond > 60 ? '#2f6f6a' : cond > 30 ? '#a8742a' : '#9b2f27';
  c.fillRect(0, 0, W, W);
  c.save();
  const j = upset ? 2.4 : cond < 30 ? 1 : 0;
  c.translate(60 + Math.sin(t * 41) * j, 62 + Math.cos(t * 37) * j + Math.sin(t * 3) * 1);
  const box = (x: number, y: number, w: number, h: number, f: string) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
  const poly = (f: string, ...p: number[]) => { c.fillStyle = f; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.fill(); };
  poly(coat, -46, 64, -34, 36, 34, 36, 46, 64);
  box(-9, 26, 18, 14, skin);
  if (id === 'crystal') poly(hair, -34, 30, -32, -30, 0, -46, 32, -30, 34, 30);
  poly(skin, -25, -24, 25, -24, 27, 12, 14, 30, -14, 30, -27, 12);
  // occhi: si spalancano col panico
  const wide = upset ? 8 : cond < 40 ? 6.5 : 5, blink = !upset && t % 3.4 < 0.12;
  for (const s of [-1, 1]) {
    if (id === 'spy') { box(s * 13 - 11, -8, 22, 13, '#101214'); box(s * 13 - 8, -6, 6, 3, upset ? '#ff6a55' : '#56646b'); continue; }
    if (blink) { box(s * 12 - 6, -2, 12, 2.5, '#1c1512'); continue; }
    c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 12, -2, wide + 1.5, 0, 7); c.fill();
    c.fillStyle = '#1c1512'; c.beginPath(); c.arc(s * 12 + Math.sin(t * 0.9) * 2, -2, upset ? 2.4 : 3.6, 0, 7); c.fill();
    c.strokeStyle = id === 'mime' ? '#111' : hair === '#e8e4dc' ? '#9d968c' : '#2a201b'; c.lineWidth = 3.5;
    const tilt = upset ? -5 : cond < 45 ? 3 : -1;
    c.beginPath(); c.moveTo(s * 5, -14 - tilt * 0.8); c.lineTo(s * 20, -14 + tilt * 0.8); c.stroke();
  }
  poly('#00000026', -3, 2, 4, 10, -4, 10);
  // bocca: curva guidata dalla condizione
  const m = upset ? -1 : (cond - 45) / 55;
  c.strokeStyle = id === 'mime' ? '#b5202a' : '#5b1f1c'; c.lineWidth = 4; c.lineCap = 'round';
  if (upset && id !== 'mime') { c.fillStyle = '#5b1f1c'; c.beginPath(); c.ellipse(0, 20, 8, 6 + Math.abs(Math.sin(t * 18)) * 3, 0, 0, 7); c.fill(); }
  else { c.beginPath(); c.moveTo(-11, 19 - m * 3); c.quadraticCurveTo(0, 19 + m * 9, 11, 19 - m * 3); c.stroke(); }
  // segni particolari
  if (id === 'cat') {
    poly(hair, -30, -4, -30, -30, -12, -42, 14, -42, 30, -30, 30, -4, 24, -22, -24, -22);
    box(-16, -52, 32, 13, '#e07a26'); poly('#e07a26', -15, -51, -11, -61, -5, -51); poly('#e07a26', 15, -51, 11, -61, 5, -51);
    box(-8, -48, 4, 4, '#111'); box(4, -48, 4, 4, '#111');
  } else if (id === 'cake') {
    poly(hair, -31, 0, -31, -28, -14, -44, 14, -44, 31, -28, 31, 0, 24, -20, -24, -20);
    c.fillStyle = hair; c.beginPath(); c.arc(0, -46, 11, 0, 7); c.fill();
    c.strokeStyle = '#c9a24a'; c.lineWidth = 2.5; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 12, -2, 11, 0, 7); c.stroke(); }
  } else if (id === 'spy') { box(-42, -26, 84, 7, hair); poly(hair, -25, -26, -20, -50, 20, -50, 25, -26); box(-24, -32, 48, 5, '#6d5a3a'); poly('#6d5637', -40, 64, -30, 24, -12, 38, 0, 64); poly('#6d5637', 40, 64, 30, 24, 12, 38, 0, 64); }
  else if (id === 'punk') { for (let i = -2; i <= 2; i++) poly(hair, i * 8 - 7, -22, i * 13, -58 + Math.abs(i) * 6, i * 8 + 7, -22); box(24, 6, 4, 4, '#d8dde0'); }
  else if (id === 'mime') { c.fillStyle = '#b5202a'; c.beginPath(); c.ellipse(4, -28, 33, 11, -0.12, 0, 7); c.fill(); box(3, -42, 4, 8, '#b5202a'); poly('#111', -14, 9, -10, 9, -12, 18); poly('#111', 14, 9, 10, 9, 12, 18); for (let y = 42; y < 62; y += 9) box(-36, y, 72, 4, '#15171b'); }
  else if (id === 'crystal') { poly(hair, -28, -16, -20, -36, 20, -36, 28, -16, 0, -26); poly('#e4f7ff', -16, -36, -10, -52, -4, -38, 0, -58, 4, -38, 10, -52, 16, -36); }
  else if (id === 'dj') { box(-27, -34, 54, 14, hair); c.strokeStyle = '#ffd23c'; c.lineWidth = 6; c.beginPath(); c.arc(0, -6, 33, Math.PI, 0); c.stroke(); box(-38, -10, 12, 22, '#ffd23c'); box(26, -10, 12, 22, '#ffd23c'); }
  else { poly('#c5271c', -34, 14, -34, -24, -18, -46, 18, -46, 34, -24, 34, 14, 26, 14, 26, -18, -26, -18, -26, 14); box(-5, -46, 10, 27, '#f4f1e8'); }
  c.restore();
}
