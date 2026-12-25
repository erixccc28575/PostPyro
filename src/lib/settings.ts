import type { Lang } from './i18n';
import { createStore } from './store';

export interface Settings { lang: Lang; theme: 'dark' | 'light'; introSound: boolean; videoSound: boolean; intro: boolean; reduceMotion: boolean }
const KEY = 'postpyro-settings';
const sys = navigator.language.slice(0, 2);
const defaults: Settings = {
  lang: (['sk', 'cs', 'en', 'pl'].includes(sys) ? sys : 'sk') as Lang,
  theme: 'dark', introSound: true, videoSound: true, intro: true,
  reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
};
function read(): Settings {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return defaults; }
}
export const settings = createStore<Settings>(read());
function apply() {
  const s = settings.get(), r = document.documentElement;
  r.lang = s.lang; r.dataset.theme = s.theme; r.dataset.motion = s.reduceMotion ? 'reduced' : 'full';
}
apply();
settings.subscribe(() => { try { localStorage.setItem(KEY, JSON.stringify(settings.get())); } catch { /* private mode */ } apply(); });
export const useSettings = settings.use;
export const setSetting = <K extends keyof Settings>(k: K, v: Settings[K]) => settings.set(s => ({ ...s, [k]: v }));
