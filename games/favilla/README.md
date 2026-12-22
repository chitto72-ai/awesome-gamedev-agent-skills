# Favilla e la Ninna Nanna Rubata

Platform fantasy cartoon per browser, in italiano. Apri `index.html` con un doppio clic: è tutto lì dentro.

Altrove vive sul dorso di Nonna Balena, che vola finché canta. Re Sbadiglio, insonne da mille anni,
le ha rubato la ninna nanna. Favilla, una scintilla uscita da un lampione, la rimette insieme una nota
alla volta. Il Re non va sconfitto: va addormentato.

## Comandi

| Azione | Tastiera | Gamepad | Touch |
|---|---|---|---|
| Correre | Frecce o A D | Levetta | Levetta a sinistra |
| Saltare, doppio salto, planare | Spazio | A | Pulsante freccia |
| Scatto di Fiamma | X o Maiusc | X | Pulsante fiamma |
| Pausa, audio | Esc, M | Start | Pulsante pausa |

Lo scatto si impara dopo il primo livello, la planata dopo il secondo. Ogni livello nasconde tre sogni:
trovali tutti e nove e la fiamma di Favilla cambia colore.

## Com'è fatto

- `src/levels.js` contiene i livelli come semplici numeri. Li leggono la fisica, i bot e Blender.
- `src/sim.js` è la simulazione a 60 passi al secondo, senza grafica.
- `src/view.js` disegna con three.js, `src/audio.js` sintetizza musica e suoni.
- `blender/` modella tutto a codice: personaggi, oggetti, terreni scolpiti dai livelli, illustrazioni in Cycles.
- `build/favilla.blend` è la scena con tutti i modelli, da aprire in Blender.

## Modificarlo

Serve Node 20 o più recente. Per rifare la grafica serve anche un Python con il modulo `bpy` (Blender 5).

```bash
npm install
npm run build
```

```bash
BLENDER_PY=/percorso/python npm run art
```

Dopo aver cambiato un livello, controlla che si possa ancora finire. Il primo numero è il livello, da 0 a 2.

```bash
node tools/solve.mjs 0
```

`node tools/boss.mjs 0.25` fa lo stesso con il Re, sbagliando una mossa su quattro.
`tools/flow.cjs` gioca una partita intera in Chromium con Playwright, usando i percorsi salvati dai bot.

Il carattere Grandstander arriva da Google Fonts. Senza rete il gioco usa un carattere di sistema.
three.js è distribuito con licenza MIT.
