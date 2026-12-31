import { defineConfig } from 'vite';

// Percorsi relativi: la cartella dist/ funziona da qualunque sottocartella.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
