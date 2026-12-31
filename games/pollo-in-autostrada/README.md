# Pollo in autostrada

Gioco browser 3D (Three.js, TypeScript, Vite): un pollo attraversa 500 metri di autostrada per un chiosco di mais.
Ogni 10 secondi cambia una regola. Modelli e suoni sono generati dal codice, senza asset esterni.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # un solo file: dist/index.html
```

WASD o frecce per muoversi, Spazio per saltare sul cofano delle auto con la freccia verde, Shift per lo scatto,
R ricomincia, P pausa, M audio. Tre colpi e la partita finisce.

`src/config.ts` contiene i valori di bilanciamento, `src/rules.ts` l'elenco delle regole.
