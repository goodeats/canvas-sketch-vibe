import './styles.css';
import { activeSketch, activeSketchId, availableSketches } from './sketches/index.js';

const app = document.querySelector('#app');

if (!app) {
  throw new Error('Missing #app container');
}

const shell = document.createElement('main');
shell.className = 'app-shell';

const hud = document.createElement('section');
hud.className = 'hud';
hud.innerHTML = `
  <h1>${activeSketch.label}</h1>
  <p>${activeSketch.description}</p>
  <p>Active sketch: <code>${activeSketchId}</code> · Available versions: ${Object.keys(availableSketches).join(', ')}</p>
`;

shell.appendChild(hud);
app.appendChild(shell);

const cleanup = activeSketch.mount(shell);

window.addEventListener('beforeunload', () => {
  cleanup?.();
});
