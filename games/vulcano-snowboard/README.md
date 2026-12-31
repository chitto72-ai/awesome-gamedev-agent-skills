# Vulcano Snowboard

Discesa infinita in snowboard sul fianco di un vulcano in eruzione. Three.js + TypeScript + Vite, nessun asset esterno: geometrie, texture e suoni sono generati dal codice.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + build in dist/
```

**Obiettivo:** raggiungi il rifugio a 4000 m, poi continua all'infinito per il record. Toccare la lava è game over; tre urti con i massi distruggono la tavola.

| Tasto | A terra | In aria |
| --- | --- | --- |
| A / D (o frecce) | curva in carving | ruota |
| W / S | accelera / frena | frontflip / backflip |
| Spazio | salta (più alto sulle rampe) | |
| R · P · M | ricomincia · pausa · audio | |

Tieni una curva e poi cambia lato per uno scatto. Trick, anelli in volo e tre porte di fila alzano il moltiplicatore, che cala se non lo alimenti.

## Codice

- `config.ts`: numeri del bilanciamento
- `course.ts`, `sim.ts`: percorso e fisica, senza dipendenze da Three.js
- `world.ts`, `scenery.ts`, `rider.ts`, `particles.ts`, `trail.ts`: grafica
- `audio.ts`, `hud.ts`, `input.ts`, `main.ts`: suono, interfaccia, comandi, ciclo di gioco

Parametri URL: `?seed=3` fissa il percorso, `?quality=0..3` blocca la qualità (0 massima; di norma si adatta agli FPS), `?debug` espone `window.game`.
