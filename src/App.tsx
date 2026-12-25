import { Component, useEffect, useState, type ReactNode } from 'react';
import { Bell, House, Mail, Plus, Search, Settings, User, Users } from 'lucide-react';
import { badges, errorKey, loadMe, logout, me, recovering, session, startLive } from './lib/api';
import { useT, type Key } from './lib/i18n';
import { useSettings, settings } from './lib/settings';
import { go, route, useRoute } from './lib/router';
import { checkUpdates, update } from './lib/updates';
import { Avatar, Empty, Failed, Logo, OwnerBadge, Sheet, Spinner, Toasts } from './components/ui';
import { Intro } from './components/Intro';
import { Auth, FinishProfile, NewPassword } from './pages/Auth';
import { Home, reloadHome } from './pages/Home';
import { Friends } from './pages/Friends';
import { Create } from './pages/Create';
import { Inbox } from './pages/Inbox';
import { ProfilePage } from './pages/Profile';
import { PostPage } from './pages/PostPage';
import { Notifications } from './pages/Notifications';
import { SearchPage } from './pages/Search';
import { SettingsPage } from './pages/Settings';

export class Boundary extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? <div className="full"><button type="button" className="btn solid" onClick={() => location.reload()}>PostPyro ↻</button></div> : this.props.children; }
}
const press = (path: string) => () => { if (path === '/' && route.get() === '/') reloadHome.set(n => n + 1); else go(path); };
function Page({ path }: { path: string }) {
  const [, a, b, c] = path.split('/');
  switch (a) {
    case 'friends': return <Friends />;
    case 'create': return <Create />;
    case 'inbox': return <Inbox id={b} />;
    case 'profile': return <ProfilePage />;
    case 'user': return <ProfilePage key={b} username={b} />;
    case 'post': return <PostPage key={b} id={b} />;
    case 'notifications': return <Notifications />;
    case 'search': return <SearchPage key={path} tag={b === 'tag' ? c : undefined} category={b === 'category' ? c : undefined} />;
    case 'settings': return <SettingsPage />;
    default: return null;
  }
}
function UpdateBar() {
  const t = useT(), u = update.use(), [notes, setNotes] = useState(false), [hide, setHide] = useState(false);
  if (!u || hide) return null;
  return <div className="update" role="status"><span>{t('updateReady')} {u.version}</span>{u.notes && <button type="button" className="link" onClick={() => setNotes(true)}>{t('whatsNew')}</button>}<button type="button" className="btn solid small" onClick={u.run}>{t('updateNow')}</button><button type="button" className="link" onClick={() => setHide(true)}>{t('close')}</button>{notes && <Sheet title={t('whatsNew')} onClose={() => setNotes(false)}><p className="pad pre">{u.notes}</p></Sheet>}</div>;
}
function Shell() {
  const t = useT(), path = useRoute(), b = badges.use(), my = me.use()!, top = '/' + path.split('/')[1], home = path === '/';
  useEffect(startLive, []);
  const chat = path.startsWith('/inbox/'), nav: [string, typeof House, Key, number?][] = [['/', House, 'home'], ['/friends', Users, 'friends'], ['/create', Plus, 'create'], ['/inbox', Mail, 'inbox', b.messages], ['/profile', User, 'profile']];
  const item = ([p, I, k, n]: (typeof nav)[number]) => <button type="button" key={p} className={p === '/create' ? 'make' : ''} aria-current={top === p ? 'page' : undefined} aria-label={n ? `${t(k)} (${n})` : t(k)} onClick={press(p)}><span className="ni"><I size={p === '/create' ? 28 : 25} />{!!n && <em className="badge">{n}</em>}</span><span className="nl">{t(k)}</span></button>;
  return (
    <div className={`shell ${home ? 'at-home' : ''} ${chat ? 'at-chat' : ''}`}>
      <nav className="side" aria-label="PostPyro"><button type="button" className="plain" onClick={press('/')} aria-label={t('home')}><Logo size={27} /></button>
        {nav.slice(0, 2).map(item)}{item(['/search', Search, 'search'])}{item(['/notifications', Bell, 'notifications', b.notifications])}{nav.slice(3).map(item)}{item(nav[2])}
        <span className="grow" />{item(['/settings', Settings, 'settings'])}<button type="button" className="side-me" onClick={press('/profile')}><Avatar p={my} size={34} /><span>{my.username}<OwnerBadge id={my.id} /></span></button></nav>
      <main>
        <UpdateBar />
        <div className="view" style={{ visibility: home ? 'visible' : 'hidden' }} inert={!home}><Home visible={home} /></div>
        {!home && <div className="view over" key={top === '/inbox' ? top : path}><Page path={path} /></div>}
      </main>
      <nav className="bottom" aria-label="PostPyro">{nav.map(item)}</nav>
    </div>
  );
}
function Gate() {
  const t = useT(), s = session.use(), my = me.use(), rec = recovering.use(), [err, setErr] = useState<Key | null>(null), id = s?.user.id;
  const load = () => { setErr(null); loadMe().catch(e => { console.error(e); setErr(errorKey(e)); }); };
  useEffect(() => { if (id) load(); }, [id]);
  if (s === undefined) return <div className="full"><Spinner /></div>;
  if (!s) return <Auth />;
  if (rec) return <NewPassword />;
  if (my === undefined) return <div className="full">{err ? <div><Failed error={err} retry={load} /><button type="button" className="link" onClick={() => void logout()}>{t('logout')}</button></div> : <Spinner />}</div>;
  if (my === null) return <FinishProfile />;
  if (my.banned) return <div className="full"><Empty title={t('banned')}><button type="button" className="btn ghost" onClick={() => void logout()}>{t('logout')}</button></Empty></div>;
  return <Shell />;
}
export function App() {
  useSettings();
  const [intro, setIntro] = useState(() => settings.get().intro && !recovering.get());
  useEffect(() => { void checkUpdates(); const i = setInterval(() => void checkUpdates(), 6 * 3600e3); return () => clearInterval(i); }, []);
  return <Boundary><div className="app" inert={intro}>{<Gate />}</div>{intro && <Intro onDone={() => setIntro(false)} />}<Toasts /></Boundary>;
}
