import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// La build produce un unico dist/index.html apribile ovunque, senza file accessori.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  server: { port: 5173, host: true },
  preview: { port: 4173, host: true },
});
