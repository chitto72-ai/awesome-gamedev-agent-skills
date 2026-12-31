import './style.css';
import { Game } from './game';

const canvas = document.getElementById('game') as HTMLCanvasElement;
try {
  const game = new Game(canvas);
  game.start();
  // Appiglio per i test automatici, escluso dalla build.
  if (import.meta.env.DEV) Object.assign(window, { game });
} catch (err) {
  console.error(err);
  document.getElementById('ov-title')!.textContent = 'Niente 3D, niente pollo';
  document.getElementById('ov-text')!.textContent = 'Il gioco ha bisogno di WebGL 2. Attiva l’accelerazione grafica del browser e ricarica la pagina.';
  document.getElementById('ov-keys')!.hidden = true;
  document.getElementById('ov-btn')!.hidden = true;
}
