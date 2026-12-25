import { createStore } from './store';
export interface Toast { id: number; text: string; tone: 'info' | 'error' }
export const toasts = createStore<Toast[]>([]);
let n = 0;
export function toast(text: string, tone: Toast['tone'] = 'info') {
  const id = ++n;
  toasts.set(t => [...t.filter(x => x.text !== text).slice(-2), { id, text, tone }]);
  setTimeout(() => toasts.set(t => t.filter(x => x.id !== id)), tone === 'error' ? 5000 : 2800);
}
