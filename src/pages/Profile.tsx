import { useEffect, useMemo, useState } from 'react';
import { Ban, Bookmark, ChevronLeft, Ellipsis, Flag, Heart, Images, Link, Play, Settings, ShieldBan } from 'lucide-react';
import { blockUser, errorKey, fail, gone, listPeople, loadFollows, loadMe, me, ok, readImage, saveProfile, sb, follows, isAdmin, setBanned, type ListParams, type Person, type Profile } from '../lib/api';
import { compact, useT, type Key } from '../lib/i18n';
import { useSettings } from '../lib/settings';
import { usePosts } from '../lib/usePosts';
import { publicUrl } from '../lib/config';
import { back, go } from '../lib/router';
import { toast } from '../lib/toast';
import { Avatar, Confirm, Empty, Failed, FollowBtn, IconBtn, OwnerBadge, PersonRow, Sheet, Spinner } from '../components/ui';
import { Grid } from '../components/PhotoFeed';
import { copy, ReportSheet } from '../components/PostParts';

type Tab = 'videos' | 'photos' | 'favorites' | 'liked';
function Posts({ user, tab }: { user: string; tab: Tab }) {
  const q = useMemo<ListParams>(() => (tab === 'favorites' || tab === 'liked' ? { scope: tab } : { scope: 'user', user, kind: tab === 'videos' ? 'video' : 'photo' }), [user, tab]);
  return <Grid list={usePosts(q, 18)} empty="nothingHere" />;
}
export function PeopleSheet({ which, id, onClose }: { which: 'following' | 'followers'; id: string; onClose: () => void }) {
  const t = useT(), [list, setList] = useState<Person[] | null>(null), [err, setErr] = useState<Key | null>(null);
  const load = () => { setErr(null); listPeople(which, id).then(async l => { await loadFollows(l.map(p => p.id)); setList(l); }).catch(e => setErr(errorKey(e))); };
  useEffect(load, [which, id]);
  return <Sheet title={t(which === 'followers' ? 'followers' : 'followingN')} onClose={onClose}>{err ? <Failed error={err} retry={load} /> : !list ? <Spinner /> : list.length ? list.map(p => <PersonRow key={p.id} p={p} onClick={() => { onClose(); go('/user/' + p.username); }}><FollowBtn id={p.id} small /></PersonRow>) : <p className="pad muted">{t('nothingHere')}</p>}</Sheet>;
}
function Edit({ p, onClose }: { p: Profile; onClose: () => void }) {
  const t = useT(), [name, setName] = useState(p.display_name), [bio, setBio] = useState(p.bio), [pic, setPic] = useState<{ blob: Blob; url: string } | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => () => { if (pic) URL.revokeObjectURL(pic.url); }, [pic]);
  const save = async () => { setBusy(true); try { await saveProfile({ display_name: name.trim() || p.username, bio }, pic?.blob); toast(t('saved')); onClose(); } catch (e) { fail(e); setBusy(false); } };
  return <Sheet title={t('editProfile')} onClose={onClose}><form className="pad form" onSubmit={e => { e.preventDefault(); void save(); }}>
    <label className="pic">{pic ? <img className="avatar" src={pic.url} alt="" width={92} height={92} /> : <Avatar p={p} size={92} />}<span className="btn ghost small">{t('changePhoto')}</span><input type="file" accept="image/*" onChange={async e => { const f = e.target.files?.[0]; if (!f) return; try { const { blob } = await readImage(f, 512, true); setPic({ blob, url: URL.createObjectURL(blob) }); } catch { toast(t('badFile'), 'error'); } }} /></label>
    <label className="field"><span>{t('displayName')}</span><input value={name} maxLength={40} onChange={e => setName(e.target.value)} /></label>
    <label className="field"><span>{t('bio')}</span><textarea value={bio} maxLength={200} rows={3} onChange={e => setBio(e.target.value)} /></label>
    <button type="submit" className="btn solid big" disabled={busy}>{t('save')}</button></form></Sheet>;
}
export function ProfilePage({ username }: { username?: string }) {
  const t = useT(), { lang } = useSettings(), my = me.use()!, own = !username || username === my.username, [other, setOther] = useState<Profile | null>(null), [err, setErr] = useState<Key | null>(null), [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<Tab>('videos'), [open, setOpen] = useState<'edit' | 'followers' | 'following' | 'more' | 'report' | 'block' | 'ban' | null>(null), p = own ? my : other, following = follows.use(), g = gone.use();
  const [base, setBase] = useState(false);
  const load = () => {
    setErr(null); setMissing(false);
    if (own) { loadMe().catch(e => setErr(errorKey(e))); return; }
    setOther(null);
    ok(sb.from('pp_profiles').select('*').eq('username', username!.toLowerCase()).limit(1)).then(async r => { const x = r[0] as Profile | undefined; if (!x) return setMissing(true); await loadFollows([x.id]); setBase(!!follows.get()[x.id]); setOther(x); }).catch(e => setErr(errorKey(e)));
  };
  useEffect(load, [username, own]); // eslint-disable-line
  if (!p) return <div className="page"><header className="pagebar"><IconBtn icon={ChevronLeft} label={t('back')} onClick={back} /></header>{missing ? <Empty title={t('notFound')} /> : err ? <Failed error={err} retry={load} /> : <Spinner />}</div>;
  const n = p.followers_count + (own ? 0 : (following[p.id] ? 1 : 0) - (base ? 1 : 0)), num = (v: number) => compact(Math.max(0, v), lang), blocked = g.users.has(p.id) && !p.banned;
  const tabs: [Tab, typeof Play, string][] = [['videos', Play, t('videos')], ['photos', Images, t('photos')], ...(own ? [['favorites', Bookmark, t('favorites')], ['liked', Heart, t('liked')]] as [Tab, typeof Play, string][] : [])];
  const ban = (on: boolean) => { setOpen(null); setBanned(p.id, on).then(() => { setOther({ ...p, banned: on }); toast(t(on ? 'bannedUser' : 'unbannedUser')); }, fail); };
  return (
    <div className="page scroll profile">
      <header className="pagebar">{username ? <IconBtn icon={ChevronLeft} label={t('back')} onClick={back} /> : <span className="grow" />}<span className="grow" />{own ? <IconBtn icon={Settings} label={t('settings')} onClick={() => go('/settings')} /> : <IconBtn icon={Ellipsis} label={t('more')} onClick={() => setOpen('more')} />}</header>
      <div className="phead">
        <Avatar p={p} size={104} /><h1>{p.display_name}<OwnerBadge id={p.id} /></h1><p className="muted">@{p.username}</p>{p.banned && <p className="error">{t('bannedUser')}</p>}{p.bio && <p className="bio">{p.bio}</p>}
        <div className="stats"><button type="button" onClick={() => setOpen('followers')}><strong>{num(n)}</strong><small>{t('followers')}</small></button><button type="button" onClick={() => setOpen('following')}><strong>{num(p.following_count)}</strong><small>{t('followingN')}</small></button><div><strong>{num(p.likes_count)}</strong><small>{t('likes')}</small></div></div>
        <div className="row center">{own ? <button type="button" className="btn light" onClick={() => setOpen('edit')}>{t('editProfile')}</button> : !blocked && <><FollowBtn id={p.id} /><button type="button" className="btn ghost" onClick={() => go('/inbox/' + p.id)}>{t('message')}</button></>}</div>
      </div>
      {blocked ? <Empty title={t('blocked')} /> : <><div className="ptabs" role="group" aria-label={t('posts')}>{tabs.map(([k, I, name]) => <button type="button" key={k} aria-pressed={tab === k} onClick={() => setTab(k)}><I size={20} /><span>{name}</span></button>)}</div><Posts key={p.id + tab} user={p.id} tab={tab} /></>}
      {open === 'edit' && <Edit p={p} onClose={() => setOpen(null)} />}
      {(open === 'followers' || open === 'following') && <PeopleSheet which={open} id={p.id} onClose={() => setOpen(null)} />}
      {open === 'more' && <Sheet title={t('more')} onClose={() => setOpen(null)}><div className="menu"><button type="button" onClick={() => void copy(`${publicUrl()}#/user/${p.username}`).then(() => { toast(t('linkCopied')); setOpen(null); })}><Link size={20} />{t('copyLink')}</button><button type="button" onClick={() => setOpen('report')}><Flag size={20} />{t('report')}</button><button type="button" className="red" onClick={() => setOpen('block')}><Ban size={20} />{t('block')}</button>{isAdmin(my) && p.role !== 'owner' && (p.role !== 'admin' || my.role === 'owner') && <button type="button" className="red" onClick={() => (p.banned ? ban(false) : setOpen('ban'))}><ShieldBan size={20} />{t(p.banned ? 'unban' : 'ban')}</button>}</div></Sheet>}
      {open === 'ban' && <Confirm text={t('banConfirm')} action={t('ban')} onClose={() => setOpen(null)} onYes={() => ban(true)} />}
      {open === 'report' && <ReportSheet target="user" id={p.id} onClose={() => setOpen(null)} />}
      {open === 'block' && <Confirm text={t('blockConfirm')} action={t('block')} onClose={() => setOpen(null)} onYes={() => { blockUser(p.id).then(() => toast(t('blocked')), fail); }} />}
    </div>
  );
}
