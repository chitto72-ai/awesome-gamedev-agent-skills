# Taxi Berlino 1989

Gioco 3D nel browser: di notte, in una città divisa da un muro, porti passeggeri assurdi a destinazione prima che scada il tempo.
Three.js + TypeScript + Vite. Nessun file esterno: modelli, texture, ritratti e suoni sono generati dal codice.

```bash
npm install
npm run dev      # sviluppo, http://localhost:5173
npm run build    # controllo dei tipi + build in dist/
npm run preview  # serve la build, http://localhost:4173
```

## Come si gioca

- `WASD` o frecce per guidare, `Spazio` freno a mano, `H` clacson, `P` pausa, `R` ricomincia, `M` audio. Su telefono compaiono i pulsanti.
- Segui la freccia, fermati nel cerchio giallo per caricare e in quello verde per consegnare.
- Ogni passeggero ha una richiesta: rispettarla fa crescere la mancia, violarla abbassa la sua condizione. A zero scende.
- Il muro si attraversa solo ai tre checkpoint: sotto i 46 km/h la sbarra si apre, altrimenti la sfondi e paghi la multa.
- Sei consegne vincono il turno. Poi si può continuare all'infinito, con tempi sempre più stretti.

## Dove mettere le mani

| File | Contenuto |
| --- | --- |
| `src/passengers.ts` | Passeggeri: regole, battute, modelli, ritratti |
| `src/game.ts` | Turno, tempo, mance, camera, finale |
| `src/car.ts` | Fisica del taxi |
| `src/layout.ts` | Griglia, percorsi, fermate, pozzanghere |
| `src/city.ts` | Palazzi, muro, checkpoint, lampioni, riflessi |
| `src/crowd.ts` | Pedoni e traffico |
| `src/audio.ts` | Suoni e musica WebAudio |
| `src/hud.ts`, `src/fx.ts`, `src/vehicles.ts` | HUD e minimappa, pioggia e particelle, automobili |
