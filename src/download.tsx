import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Download, Globe, Monitor, Smartphone, TabletSmartphone } from 'lucide-react';
import './styles';
import { Logo, Spinner } from './components/ui';
import { LANGS, useT, type Key, type Lang } from './lib/i18n';
import { setSetting, useSettings } from './lib/settings';
import { latestRelease, type Release } from './lib/updates';

/** Fill in once the app is on the App Store or TestFlight. */
const IOS_URL = '';
const ITEMS: [string, typeof Monitor, RegExp | null, Key][] = [['Windows', Monitor, /^PostPyro-Setup.*\.exe$/, 'dlWin'], ['Android', Smartphone, /^PostPyro.*\.apk$/, 'dlAndroid'], ['iOS', TabletSmartphone, null, 'dlIos']];
function Page() {
  const t = useT(), { lang } = useSettings(), [r, setR] = useState<Release | null | undefined>(undefined), [bad, setBad] = useState(false);
  const load = () => { setBad(false); setR(undefined); latestRelease().then(setR, () => { setR(null); setBad(true); }); };
  useEffect(load, []);
  return <div className="dl"><header><Logo size={30} /><select aria-label={t('language')} value={lang} onChange={e => setSetting('lang', e.target.value as Lang)}>{LANGS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></header>
    <main><h1>{t('dlTitle')}</h1><p className="lead">{t('dlSub')}</p>
      {bad && <p className="error" role="alert">{t('loadError')} <button type="button" className="link" onClick={load}>{t('retry')}</button></p>}
      {ITEMS.map(([name, I, re, text]) => { const a = re && r?.assets.find(x => re.test(x.name)), url = a?.browser_download_url ?? (name === 'iOS' ? IOS_URL : ''); return (
        <section key={name}><I size={34} /><div><h2>{name}</h2><p>{t(text)}</p>{a && r && <dl><div><dt>{t('version')}</dt><dd>{r.tag_name.replace(/^v/, '')}</dd></div><div><dt>{t('size')}</dt><dd>{(a.size / 1048576).toLocaleString(lang, { maximumFractionDigits: 1 })} MB</dd></div><div><dt>{t('date')}</dt><dd>{new Date(r.published_at).toLocaleDateString(lang)}</dd></div></dl>}</div>
          {r === undefined ? <Spinner /> : url ? <a className="btn solid" href={url}><Download size={18} />{t('dl')}</a> : <span className="soon">COMING SOON</span>}</section>); })}
      {r?.body && <><h2>{t('whatsNew')}</h2><p className="pre">{r.body}</p></>}
      <a className="btn ghost" href="./"><Globe size={18} />{t('openWeb')}</a></main></div>;
}
createRoot(document.getElementById('root')!).render(<Page />);
