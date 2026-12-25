import { useEffect, useState } from 'react';
import { Bell, Play, Search } from 'lucide-react';
import { badges } from '../lib/api';
import { createStore } from '../lib/store';
import { useT } from '../lib/i18n';
import { go } from '../lib/router';
import { IconBtn, Logo } from '../components/ui';
import { Fireworks } from '../components/Fireworks';
import { VideoFeed } from '../components/VideoFeed';
import { PhotoFeed } from '../components/PhotoFeed';

type Kind = 'video' | 'photo'; type Scope = 'foryou' | 'following';
const WIDE = '(min-width: 900px)';
/** Tapping Home while already there refreshes the open feed. */
export const reloadHome = createStore(0);
export function Home({ visible }: { visible: boolean }) {
  const t = useT(), b = badges.use(), pulse = reloadHome.use();
  const [kind, setKind] = useState<Kind>('video'), [scope, setScope] = useState<Record<Kind, Scope>>({ video: 'foryou', photo: 'foryou' });
  // Feeds stay mounted once opened, so each keeps its posts and scroll position.
  const [opened, setOpened] = useState<string[]>(['video-foryou']), [keys, setKeys] = useState<Record<string, number>>({}), [seen, setSeen] = useState(pulse);
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => { const m = matchMedia(WIDE), f = () => setWide(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  const cur = `${kind}-${scope[kind]}`;
  const refresh = () => setKeys(k => ({ ...k, [cur]: (k[cur] ?? 0) + 1 }));
  if (seen !== pulse) { setSeen(pulse); refresh(); }
  const show = (k: Kind, s: Scope) => {
    if (k === kind && s === scope[k]) return refresh();
    setKind(k); setScope(x => ({ ...x, [k]: s })); setOpened(o => (o.includes(`${k}-${s}`) ? o : [...o, `${k}-${s}`]));
  };
  return (
    <div className={`home ${kind}`} hidden={false}>
      <div className="topbar">
        <div className="topline"><Logo size={26} /><div className="row tight"><IconBtn icon={Search} label={t('search')} onClick={() => go('/search')} /><IconBtn icon={Bell} label={t('notifications')} badge={b.notifications} onClick={() => go('/notifications')} /></div></div>
        <div className="kinds" role="group" aria-label={`${t('videos')} / ${t('photos')}`}>
          <button type="button" aria-pressed={kind === 'video'} onClick={() => show('video', scope.video)}><Play size={15} fill="currentColor" />{t('videos')}</button>
          <button type="button" aria-pressed={kind === 'photo'} onClick={() => show('photo', scope.photo)}>{t('photos')}</button>
        </div>
        <div className="scopes" role="group" aria-label={t('home')}>{(['foryou', 'following'] as const).map(s => <button type="button" key={s} aria-pressed={scope[kind] === s} onClick={() => show(kind, s)}>{t(s === 'foryou' ? 'forYou' : 'followingTab')}</button>)}</div>
      </div>
      <div className="feeds">
        {wide && visible && kind === 'video' && <Fireworks gap={1.4} />}
        {opened.map(o => {
          const [k, s] = o.split('-') as [Kind, Scope], on = o === cur, p = { params: { scope: s, kind: k }, reloadKey: keys[o] ?? 0, empty: s === 'foryou' ? 'beFirst' as const : 'noFollowing' as const };
          return <div key={o} className={on ? 'feed on' : 'feed'} inert={!on}>{k === 'video' ? <VideoFeed {...p} visible={on && visible} /> : <PhotoFeed {...p} />}</div>;
        })}
      </div>
    </div>
  );
}
