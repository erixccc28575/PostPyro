import { createStore } from './store';

// Hash routes ("#/user/name") work the same on GitHub Pages, in Electron and in Capacitor.
const read = () => (location.hash.startsWith('#/') ? decodeURI(location.hash.slice(1)) : '/');
export const route = createStore(read());
let depth = 0;
addEventListener('hashchange', () => route.set(read()));
export const useRoute = route.use;
export function go(path: string, replace = false) {
  if (read() === path && location.hash) return;
  if (replace) { history.replaceState(null, '', '#' + encodeURI(path)); route.set(read()); }
  else { depth++; location.hash = encodeURI(path); }
}
export function back() { if (depth > 0) { depth--; history.back(); } else go('/', true); }
