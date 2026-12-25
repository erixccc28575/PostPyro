import type { Lang } from './i18n';
import { createStore } from './store';

export interface Settings { lang: Lang; theme: 'dark' | 'light'; introSound: boolean; videoSound: boolean; intro: boolean; fireworks: boolean; reduceMotion: boolean }
const KEY = 'postpyro-settings';
const defaults: Settings = {
  lang: 'en', // for everyone, until they choose another language
  theme: 'dark', introSound: true, videoSound: true, intro: true, fireworks: true,
  reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
};
function read(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Settings> & { v?: number };
    if (saved.v !== 2) delete saved.lang; // 1.0.0 stored the device language, not a choice
    return { ...defaults, ...saved };
  } catch { return defaults; }
}
export const settings = createStore<Settings>(read());
function apply() {
  const s = settings.get(), r = document.documentElement;
  r.lang = s.lang; r.dataset.theme = s.theme; r.dataset.motion = s.reduceMotion ? 'reduced' : 'full';
}
apply();
settings.subscribe(() => { try { localStorage.setItem(KEY, JSON.stringify({ ...settings.get(), v: 2 })); } catch { /* private mode */ } apply(); });
export const useSettings = settings.use;
export const setSetting = <K extends keyof Settings>(k: K, v: Settings[K]) => settings.set(s => ({ ...s, [k]: v }));
