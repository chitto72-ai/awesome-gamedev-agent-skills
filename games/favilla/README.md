# Favilla e la Ninna Nanna Rubata

Platform fantasy cartoon per browser, in italiano e inglese. Apri `index.html` con un doppio clic: è tutto lì dentro.

Altrove vive sul dorso di Nonna Balena, che vola finché canta. Re Sbadiglio, insonne da mille anni,
le ha rubato la ninna nanna. Favilla, una scintilla uscita da un lampione, la rimette insieme una nota
alla volta. Il Re non va sconfitto: va addormentato. Ma appena chiude gli occhi escono mille anni di sogni
arretrati, e dietro i sogni aspetta Mezzanotte, il silenzio tra una nota e l'altra.
E quando la canzone è finalmente intera, da sotto le nuvole una vocina risponde.

| Atto | Tappe | Cosa c'è di nuovo |
|---|---|---|
| I. Altrove | Prati, Bosco, Castello, **Re Sbadiglio** | Scatto, planata, correnti |
| II. Il Sogno del Re | Merenda, Mare, Torre delle Ore, **La Gran Sveglia** | Salto a parete, soffioni, nuoto, Tic e Tac, scalata |
| III. Mezzanotte | Brina, Fucina, Corsa, Luna, **Mezzanotte** | Doppio scatto, ghiaccio, getti di fuoco, fuga, gravità lunare |
| IV. La Seconda Voce | Radici, Grotta delle Voci, Balenotto, **L'Eco** | Liane, fiori-campana e ponti di luce, cavalcata, un doppio che ti segue |

## Comandi

| Azione | Tastiera | Gamepad | Touch |
|---|---|---|---|
| Correre | Frecce o A D | Levetta | Levetta a sinistra |
| Saltare, doppio salto, planare | Spazio | A | Pulsante freccia |
| Scatto di Fiamma | X o Maiusc | X | Pulsante fiamma |
| Pausa, audio | Esc, M | Start | Pulsante pausa |

I poteri arrivano con la storia: scatto, planata, salto a parete (premi contro un muro, poi salta), doppio scatto.
I tredici livelli nascondono 39 sogni, tre ciascuno: a 5, 9, 16, 23, 30 e 39 si sblocca una nuova fiamma, da scegliere sulla mappa.
Chi rigioca un livello corre contro il fantasma del proprio tempo migliore. Nella pausa si può spegnere,
oppure attivare la modalità serena, senza danni. Progressi e fantasmi restano salvati nel browser.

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

Dopo aver cambiato un livello, controlla che si possa ancora finire. Il numero è quello del livello, contando da 0.
I boss sono 3, 7, 12 e 16 e hanno il loro bot. La cavalcata del Balenotto (15) ha il suo: `node tools/ride.mjs 15`.

```bash
node tools/solve.mjs 0
```

`node tools/boss.mjs 7 0.25` affronta la Sveglia sbagliando una mossa su quattro.
`node tools/solve.mjs 5 25 194 9` esplora per 25 secondi i dintorni di un punto, per vedere se note e sogni si raggiungono.
`tools/flow.cjs` gioca una partita intera in Chromium con Playwright, usando i percorsi salvati dai bot.

Il gioco parla italiano e inglese: `src/lingua.js` usa la frase italiana come chiave. La lingua iniziale è quella del
browser e si cambia dal titolo.

`npm run itch` prepara il pacchetto per itch.io; testi, immagini e istruzioni sono in `itch/`.

Il carattere Grandstander (SIL Open Font License) è incorporato nella pagina, che quindi funziona anche senza rete.
three.js è distribuito con licenza MIT.
