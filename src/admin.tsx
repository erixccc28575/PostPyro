// Separate page for administrators. The database refuses every action here to anyone else.
import { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import './styles';
import { errorKey, fail, isOwner, loadMe, logout, me, mediaUrl, ok, sb, session, type Media, type Profile } from './lib/api';
import { LANGS, useT, type Key } from './lib/i18n';
import { toast } from './lib/toast';
import { Empty, Failed, Logo, Spinner, Tabs, Toasts } from './components/ui';
import { Auth, PasswordField } from './pages/Auth';

interface Report { id: string; target_type: string; target_id: string; reason: string; status: string; created_at: string; reporter: string; reporter_role: string; owner_id: string | null; owner: string | null; content: string | null; media: Media[] | null; removed: boolean }
function useLoad<T>(f: () => PromiseLike<T>) { const [d, setD] = useState<T | null>(null), [err, setErr] = useState<Key | null>(null); const load = () => { setErr(null); f().then(setD, e => { console.error(e); setErr(errorKey(e)); }); }; useEffect(load, []); return { d, err, load }; }
const run = async (p: PromiseLike<{ error: unknown }>, then: () => void) => { const { error } = await p; if (error) fail(error); else { toast('Hotovo'); then(); } };

function Reports() {
  const t = useT(), { d, err, load } = useLoad(() => ok(sb.rpc('pp_admin_reports')) as Promise<Report[]>);
  if (err) return <Failed error={err} retry={load} />; if (!d) return <Spinner />; if (!d.length) return <Empty title="Žiadne nahlásenia" />;
  return <div className="adm-list">{d.map(r => <article key={r.id} className={r.status}>
    {r.media?.[0] && <a href={mediaUrl(r.media[0].path)} target="_blank" rel="noreferrer"><img src={mediaUrl(r.media[0].poster ?? r.media[0].path)} alt="Nahlásené médium" /></a>}
    <div><strong>{t(`r_${r.reason}` as Key)}</strong><small>{({ post: 'Príspevok', comment: 'Komentár', user: 'Používateľ', message: 'Správa' } as Record<string, string>)[r.target_type]} od @{r.owner ?? 'vymazané'} · nahlásil(a) @{r.reporter}{r.reporter_role === 'admin' && <span className="owner admin">Admin</span>} · {new Date(r.created_at).toLocaleString('sk')}</small><p>{r.content || '(bez textu)'}</p>
      <div className="row wrap">{r.target_type === 'post' && r.owner_id && <button type="button" className="btn ghost small" onClick={() => void run(sb.rpc('pp_admin_set_removed', { p_post: r.target_id, p_removed: !r.removed }), load)}>{r.removed ? 'Vrátiť príspevok' : 'Odstrániť príspevok'}</button>}
        {r.target_type === 'comment' && r.owner_id && <button type="button" className="btn ghost small" onClick={() => void run(sb.from('pp_comments').delete().eq('id', r.target_id), load)}>Vymazať komentár</button>}
        {r.owner_id && r.owner_id !== me.get()!.id && <button type="button" className="btn danger small" onClick={() => { if (confirm(`Zablokovať účet @${r.owner}?`)) void run(sb.rpc('pp_admin_set_banned', { p_user: r.owner_id, p_banned: true }), load); }}>Zablokovať účet</button>}
        <button type="button" className="btn ghost small" onClick={() => void run(sb.from('pp_reports').update({ status: r.status === 'open' ? 'resolved' : 'open' }).eq('id', r.id), load)}>{r.status === 'open' ? 'Označiť ako vyriešené' : 'Znova otvoriť'}</button></div></div></article>)}</div>;
}
function UsersAdmin() {
  const [q, setQ] = useState(''), [l, setL] = useState<Profile[] | null>(null);
  const load = () => { let r = sb.from('pp_profiles').select('*').order('created_at', { ascending: false }).limit(50); const s = q.trim().toLowerCase().replace(/[^a-z0-9_.]/g, ''); if (s) r = r.ilike('username', `%${s.replace(/_/g, '\\_')}%`); ok(r).then(x => setL(x as Profile[]), fail); };
  useEffect(() => { const i = setTimeout(load, 250); return () => clearTimeout(i); }, [q]);
  return <><input className="input" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Hľadať používateľské meno" aria-label="Hľadať používateľské meno" />{!l ? <Spinner /> : <div className="adm-list">{l.map(p => <article key={p.id}><div><strong>@{p.username}{p.role === 'owner' ? ' (majiteľ)' : p.role === 'admin' && ' (Admin)'}{p.banned && ' (zablokovaný)'}</strong><small>{p.posts_count} príspevkov, {p.followers_count} sledovateľov</small></div>{p.id !== me.get()!.id && <button type="button" className="btn ghost small" onClick={() => { if (p.role === 'admin' || confirm(`Dať @${p.username} rolu Admin? Bude môcť iba nahlasovať a jeho nahlásenia vám prídu ako upozornenie.`)) void run(sb.rpc('pp_admin_set_helper', { p_user: p.id, p_on: p.role !== 'admin' }), load); }}>{p.role === 'admin' ? 'Zobrať Admina' : 'Dať Admina'}</button>}{p.id !== me.get()!.id && <button type="button" className={`btn small ${p.banned ? 'ghost' : 'danger'}`} onClick={() => { if (p.banned || confirm(`Zablokovať účet @${p.username}?`)) void run(sb.rpc('pp_admin_set_banned', { p_user: p.id, p_banned: !p.banned }), load); }}>{p.banned ? 'Odblokovať' : 'Zablokovať'}</button>}</article>)}</div>}</>;
}
function Words() {
  const { d, err, load } = useLoad(() => ok(sb.from('pp_banned_words').select('*').order('word')) as Promise<{ word: string; whole_word: boolean }[]>), [w, setW] = useState(''), [whole, setWhole] = useState(false);
  if (err) return <Failed error={err} retry={load} />; if (!d) return <Spinner />;
  const clean = w.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/gi, 'l').toLowerCase().trim();
  return <><form className="row wrap" onSubmit={e => { e.preventDefault(); if (!/^[a-z]{3,30}$/.test(clean)) return toast('Zadajte jedno slovo, 3 až 30 písmen.', 'error'); void run(sb.from('pp_banned_words').upsert({ word: clean, whole_word: whole }), () => { setW(''); load(); }); }}><input className="input" value={w} onChange={e => setW(e.target.value)} aria-label="Nové zakázané slovo" placeholder="Nové slovo" /><label className="row tight"><input type="checkbox" checked={whole} onChange={e => setWhole(e.target.checked)} />Iba celé slovo</label><button className="btn solid small">Pridať</button></form><p className="muted">Bez voľby „Iba celé slovo“ sa zakryjú aj všetky slová, ktoré sa takto začínajú. Zmena platí pre nový obsah.</p><div className="chips">{d.map(x => <button type="button" className="chip" key={x.word} aria-label={`Odstrániť slovo ${x.word}`} onClick={() => void run(sb.from('pp_banned_words').delete().eq('word', x.word), load)}>{x.word}{!x.whole_word && '…'} ×</button>)}</div></>;
}
function RulesAdmin() {
  const { d, err, load } = useLoad(() => ok(sb.from('pp_rules').select('*')) as Promise<{ lang: string; body: string }[]>), [lang, setLang] = useState('sk'), [text, setText] = useState<string | null>(null);
  if (err) return <Failed error={err} retry={load} />; if (!d) return <Spinner />;
  const cur = text ?? d.find(r => r.lang === lang)?.body ?? '';
  return <div className="form"><Tabs label="Jazyk" value={lang} onChange={v => { if (text === null || confirm('Zahodiť neuložené zmeny?')) { setLang(v); setText(null); } }} items={LANGS} /><textarea className="input" rows={18} aria-label="Text pravidiel" value={cur} onChange={e => setText(e.target.value)} /><p className="muted">Riadok napísaný veľkými písmenami sa zobrazí ako nadpis.</p><button type="button" className="btn solid" disabled={text === null} onClick={() => void run(sb.from('pp_rules').update({ body: cur, updated_at: new Date().toISOString() }).eq('lang', lang), () => { setText(null); load(); })}>Uložiť</button></div>;
}
const CODE_HOURS = 2; // the database closes the page after the same time
function CodeForm({ title, text, action, again, send }: { title: string; text: string; action: string; again?: boolean; send: (code: string) => Promise<string | null> }) {
  const [a, setA] = useState(''), [b, setB] = useState(''), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return;
    if (again && a.length < 6) return setErr('Kód musí mať aspoň 6 znakov.');
    if (again && a !== b) return setErr('Kódy sa nezhodujú.');
    setBusy(true); const r = await send(a); setBusy(false); setErr(r); if (r) { setA(''); setB(''); }
  };
  return <form className="form adm-code" onSubmit={e => void submit(e)}><h1>{title}</h1><p className="muted">{text}</p>
    <PasswordField label="Kód" value={a} onChange={e => setA(e.target.value)} autoComplete="off" autoFocus />
    {again && <PasswordField label="Zopakujte kód" value={b} onChange={e => setB(e.target.value)} autoComplete="off" />}
    {err && <p className="error" role="alert">{err}</p>}<button className="btn solid big" disabled={busy || !a}>{action}</button></form>;
}
const setCode = async (code: string) => { const { error } = await sb.rpc('pp_admin_set_code', { p_code: code }); if (!error) return null; console.error(error); return error.message.includes('bad_code') ? 'Kód musí mať 6 až 72 znakov.' : 'Kód sa nepodarilo uložiť. Skúste to znova.'; };
/** Asks for the code each time the page is opened. */
function Gate({ onOpen }: { onOpen: () => void }) {
  const { d: has, err, load } = useLoad(async () => { await ok(sb.rpc('pp_admin_lock')); return { code: await ok(sb.rpc('pp_admin_has_code')) as boolean }; });
  if (err) return <Failed error={err} retry={load} />; if (!has) return <Spinner />;
  if (!has.code) return <CodeForm again title="Nastavte si kód" text="Bez tohto kódu sa Správa neotvorí ani z vášho účtu. Nikomu ho nehovorte a zapíšte si ho na bezpečné miesto." action="Uložiť kód" send={async c => { const e = await setCode(c); if (!e) onOpen(); return e; }} />;
  return <CodeForm title="Zadajte kód" text="Správa je chránená kódom, ktorý poznáte iba vy." action="Otvoriť" send={async c => {
    const { data, error } = await sb.rpc('pp_admin_unlock', { p_code: c });
    if (error) { console.error(error); return 'Nepodarilo sa overiť kód. Skúste to znova.'; }
    if (data === 'ok') { onOpen(); return null; }
    return data === 'wait' ? 'Príliš veľa pokusov. Skúste to o 15 minút.' : 'Nesprávny kód.';
  }} />;
}
function Admin() {
  const s = session.use(), my = me.use(), [tab, setTab] = useState<'reports' | 'users' | 'words' | 'rules' | 'code'>('reports'), [open, setOpen] = useState(false), [err, setErr] = useState<Key | null>(null), id = s?.user.id;
  const load = () => { setErr(null); loadMe().catch(e => setErr(errorKey(e))); };
  useEffect(() => { setOpen(false); if (id) load(); }, [id]);
  useEffect(() => { if (!open) return; const i = setTimeout(() => setOpen(false), CODE_HOURS * 3600e3); return () => clearTimeout(i); }, [open]);
  if (s === undefined) return <Spinner />; if (!s) return <Auth />;
  if (err) return <Failed error={err} retry={load} />; if (my === undefined) return <Spinner />;
  if (!my || !isOwner(my) || my.banned) return <div className="full"><Empty title="Na túto stránku nemáte oprávnenie."><button type="button" className="btn ghost" onClick={() => void logout()}>Odhlásiť sa</button></Empty></div>;
  return <div className="adm scroll"><header><Logo size={24} /><strong>Správa</strong><span className="grow" />{open && <button type="button" className="link" onClick={() => setOpen(false)}>Zamknúť</button>}<button type="button" className="link" onClick={() => void logout()}>Odhlásiť sa</button></header>{!open ? <Gate onOpen={() => setOpen(true)} /> : <><Tabs label="Správa" value={tab} onChange={setTab} items={[['reports', 'Nahlásenia'], ['users', 'Používatelia'], ['words', 'Zakázané slová'], ['rules', 'Pravidlá'], ['code', 'Kód']]} />{tab === 'reports' ? <Reports /> : tab === 'users' ? <UsersAdmin /> : tab === 'words' ? <Words /> : tab === 'rules' ? <RulesAdmin /> : <CodeForm key={String(open)} again title="Zmeniť kód" text="Starý kód prestane platiť a Správa sa všade inde zamkne." action="Zmeniť kód" send={async c => { const e = await setCode(c); if (!e) { toast('Kód je zmenený'); setTab('reports'); } return e; }} />}</>}</div>;
}
createRoot(document.getElementById('root')!).render(<><Admin /><Toasts /></>);
