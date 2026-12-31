# Rapina al treno

Gioco d'azione 3D da browser: affianca il treno a cavallo, salta sui vagoni, raccogli almeno
8 sacchi d'oro e scappa a cavallo prima del ponte. Three.js, TypeScript e Vite. Geometrie,
texture e suoni sono generati dal codice: nessun asset esterno e nessun backend.

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm test         # regole, bilanciamento e bot
npm run build    # controllo dei tipi + dist/
```

Richiede Node 22.18 o successivo.

| Tasto | A cavallo | Sul treno |
|---|---|---|
| A / D | verso il treno / lontano | sinistra / destra |
| W / S | accelera / rallenta | corri / indietro |
| Spazio | salta sul treno se allineato, altrimenti supera gli ostacoli | salta; dal bordo destro con D torna in sella |
| Ctrl o C | | abbassati e scivola |
| E | | calcia il barile |
| R, P, M, F | ricomincia, pausa, audio, schermo intero | idem |

**Ctrl + W** chiude la scheda in quasi tutti i browser e una pagina non può impedirlo: durante
la partita il gioco fa comparire la richiesta di conferma. Per scivolare basta un tocco di Ctrl,
oppure usa C. A schermo intero, Chrome ed Edge lasciano la combinazione al gioco.

## Struttura

- `src/config.ts`: livello, tempi, velocità e quota. Si bilancia tutto da qui.
- `src/sim.ts`: regole pure, senza DOM né Three.js, coperte da `test/`.
- `src/view.ts`, `world.ts`, `models.ts`, `particles.ts`: resa, camera e geometrie.
- `src/audio.ts`: sintesi WebAudio. `src/hud.ts`, `input.ts`, `main.ts`: interfaccia e ciclo.

La risoluzione scende da sola se il frame medio supera 19 ms.
