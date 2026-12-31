# Frigor Mortis

Boss fight 3D nel browser: un piccolo chef con la padella contro un frigorifero senziente.
Three.js, TypeScript e Vite. Modelli, texture, particelle e suoni sono generati dal codice.

## Avvio

```bash
npm install
npm run dev
```

`npm run build` produce un solo file, `dist/index.html`, che si apre anche con un doppio clic.

## Comandi

| Tasto | Azione |
| --- | --- |
| WASD o frecce | muovi |
| Mouse | mira |
| Clic (anche tenuto) | combo da tre colpi |
| Spazio | schivata, invulnerabile per 0,32 s |
| Shift o clic destro | parata, perfetta nei primi 0,22 s |
| R / P / M | ricomincia / pausa / audio |

- **Rosso a terra:** schiva o esci dall'area.
- **Oro:** si può parare. I surgelati tornano al mittente, i colpi di porta stordiscono il frigo.
- **Porte aperte:** il boss subisce il 50% di danni in più.
- **Schivata perfetta:** rallenta il tempo e potenzia il colpo successivo.
- **Fase 3:** il pavimento ghiaccia, solo i tappeti verdi tengono.

## Codice

- `src/tuning.ts`: tutti i numeri di bilanciamento.
- `src/boss.ts`: gli attacchi, scritti come generatori, e le tre fasi.
- `src/player.ts`: movimento, combo, schivata e parata.
- `src/hazards.ts`: proiettili, oggetti in caduta, onde d'urto.
- `src/game.ts`: ciclo di gioco, vittoria, sconfitta, telecamera.
