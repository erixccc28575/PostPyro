import { isElectron, isNative, REPO, WEB_URL } from './config';
import { createStore } from './store';

export interface Release { tag_name: string; body: string | null; published_at: string; html_url: string; assets: { name: string; size: number; browser_download_url: string }[] }
export const latestRelease = async (): Promise<Release | null> => {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('release ' + r.status);
  return r.json();
};
export const newer = (a: string, b: string) => { const p = (v: string) => v.replace(/^v/, '').split('.').map(Number), x = p(a), y = p(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
export interface Update { version: string; notes: string; run: () => void }
export const update = createStore<Update | null>(null);

export async function checkUpdates() {
  try {
    if (isElectron) {
      // The desktop shell downloads and verifies the installer itself, then tells us it is ready.
      window.postpyro?.onUpdate(async version => update.set({ version, notes: (await latestRelease().catch(() => null))?.body ?? '', run: () => window.postpyro!.install() }));
    } else if (isNative) {
      const r = await latestRelease();
      if (r && newer(r.tag_name, __APP_VERSION__) && r.assets.some(a => a.name.endsWith('.apk'))) update.set({ version: r.tag_name.replace(/^v/, ''), notes: r.body ?? '', run: () => window.open(WEB_URL + 'download.html', '_blank') });
    } else if (import.meta.env.PROD) {
      const v = (await (await fetch('./version.json?' + Date.now(), { cache: 'no-store' })).json()).version as string;
      if (newer(v, __APP_VERSION__)) update.set({ version: v, notes: (await latestRelease().catch(() => null))?.body ?? '', run: () => location.reload() });
    }
  } catch (e) { console.warn('update check failed', e); }
}
