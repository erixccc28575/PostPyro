import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, Ellipsis, Flag, Ban, Send, Smile, SquarePen } from 'lucide-react';
import { blockUser, errorKey, fail, getPost, gone, listMessages, listPeople, live, loadBadges, mediaUrl, ok, posts, sb, sendMessage, uid, type Conversation, type Message, type Person } from '../lib/api';
import { ago, useT, type Key } from '../lib/i18n';
import { useSettings } from '../lib/settings';
import { back, go } from '../lib/router';
import { toast } from '../lib/toast';
import { Avatar, Confirm, Empty, Failed, IconBtn, OwnerBadge, PersonRow, Sheet, Spinner } from '../components/ui';
import { ReportSheet } from '../components/PostParts';

const EMOJI = '😀 😂 😍 🥰 😎 🤩 😮 😢 😅 🙌 👏 👍 👎 🙏 💪 👀 ❤️ 🧡 💛 🤍 🔥 ✨ 🎆 🎇 🎉 🌃 🌙 ⭐ 💥 💯'.split(' ');
function SharedPost({ id }: { id: string }) {
  const t = useT(), p = posts.use()[id], [missing, setMissing] = useState(false);
  useEffect(() => { if (!posts.get()[id]) getPost(id).then(x => setMissing(!x), () => setMissing(true)); }, [id]);
  if (!p) return <span className="muted">{missing ? t('notFound') : '…'}</span>;
  const m = p.media[0];
  return <button type="button" className="mpost" onClick={() => go('/post/' + id)}><img src={mediaUrl(p.kind === 'video' ? m.poster ?? '' : m.path)} alt="" /><span>@{p.username}</span></button>;
}
function Chat({ id }: { id: string }) {
  const t = useT(), { lang } = useSettings(), tick = live.use(), [who, setWho] = useState<Person | null>(null), [list, setList] = useState<Message[] | null>(null), [err, setErr] = useState<Key | null>(null), [older, setOlder] = useState(false);
  const [text, setText] = useState(''), [emoji, setEmoji] = useState(false), [busy, setBusy] = useState(false), [open, setOpen] = useState<'more' | 'report' | 'block' | null>(null), [rep, setRep] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), stick = useRef(true);
  const merge = (a: Message[], b: Message[]) => [...new Map([...a, ...b].map(m => [m.id, m])).values()].sort((x, y) => x.created_at.localeCompare(y.created_at));
  const load = useCallback(async () => {
    try {
      const m = await listMessages(id); setList(l => { if (!l) setOlder(m.length === 40); return merge(l ?? [], m); }); setErr(null);
      if (m.some(x => x.sender_id === id && !(x as Message & { read_at?: string }).read_at)) { await sb.rpc('pp_mark_read', { p_other: id }); void loadBadges(); }
    } catch (e) { console.error(e); setList(l => { if (!l) setErr(errorKey(e)); return l; }); }
  }, [id]);
  useEffect(() => { ok(sb.from('pp_profiles').select('id,username,display_name,avatar_path').eq('id', id).limit(1)).then(r => (r[0] ? setWho(r[0] as Person) : setErr('notFound')), e => setErr(errorKey(e))); }, [id]);
  useEffect(() => { void load(); }, [load, tick]);
  useEffect(() => { const i = setInterval(() => { if (!document.hidden) void load(); }, 5000); return () => clearInterval(i); }, [load]);
  useLayoutEffect(() => { if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight; }, [list]);
  const send = async () => {
    const body = text.trim(); if (!body || busy) return; setBusy(true);
    try { const m = await sendMessage(id, body); stick.current = true; setList(l => merge(l ?? [], [m])); setText(''); setEmoji(false); }
    catch (e) { if ((e as { code?: string }).code === '42501') toast(t('cantMessage'), 'error'); else fail(e); } finally { setBusy(false); input.current?.focus(); }
  };
  const loadOlder = async () => { try { const m = await listMessages(id, list![0].created_at), h = box.current!.scrollHeight; stick.current = false; setOlder(m.length === 40); setList(l => merge(l!, m)); requestAnimationFrame(() => { box.current!.scrollTop += box.current!.scrollHeight - h; }); } catch (e) { fail(e); } };
  return (
    <div className="chat">
      <header className="pagebar"><IconBtn icon={ChevronLeft} label={t('back')} className="chat-back" onClick={back} />{who && <button type="button" className="plain" onClick={() => go('/user/' + who.username)}><Avatar p={who} size={38} /><strong>{who.display_name}<OwnerBadge id={who.id} /></strong></button>}<span className="grow" />{who && <IconBtn icon={Ellipsis} label={t('more')} onClick={() => setOpen('more')} />}</header>
      <div ref={box} className="msgs" onScroll={e => { const b = e.currentTarget; stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }}>
        {err ? <Failed error={err} retry={() => void load()} /> : !list ? <Spinner /> : <>
          {older && <button type="button" className="btn ghost small" onClick={() => void loadOlder()}>{t('prev')}</button>}
          {list.length === 0 && <p className="muted center">{t('noMessages')}</p>}
          {list.map(m => { const mine = m.sender_id === uid(); return (
            <div key={m.id} className={mine ? 'msg mine' : 'msg'}><div className="bubble">{m.has_post && (m.post_id ? <SharedPost id={m.post_id} /> : <span className="muted">{t('notFound')}</span>)}{m.body && <p>{m.body}</p>}</div><small>{ago(m.created_at, lang)}{!mine && <button type="button" aria-label={t('report')} onClick={() => setRep(m.id)}><Flag size={13} /></button>}</small></div>); })}</>}
      </div>
      {emoji && <div className="emojis" role="group" aria-label={t('emoji')}>{EMOJI.map(e => <button type="button" key={e} onClick={() => { setText(x => x + e); input.current?.focus(); }}>{e}</button>)}</div>}
      <form className="composer" onSubmit={e => { e.preventDefault(); void send(); }}><IconBtn icon={Smile} label={t('emoji')} aria-expanded={emoji} onClick={() => setEmoji(!emoji)} /><input ref={input} value={text} maxLength={2000} onChange={e => setText(e.target.value)} placeholder={t('writeMessage')} aria-label={t('writeMessage')} enterKeyHint="send" autoComplete="off" /><IconBtn icon={Send} type="submit" className="accent" label={t('send')} disabled={!text.trim() || busy || !who} /></form>
      {open === 'more' && <Sheet title={t('more')} onClose={() => setOpen(null)}><div className="menu"><button type="button" onClick={() => setOpen('report')}><Flag size={20} />{t('report')}</button><button type="button" className="red" onClick={() => setOpen('block')}><Ban size={20} />{t('block')}</button></div></Sheet>}
      {open === 'report' && <ReportSheet target="user" id={id} onClose={() => setOpen(null)} />}
      {open === 'block' && <Confirm text={t('blockConfirm')} action={t('block')} onClose={() => setOpen(null)} onYes={() => { blockUser(id).then(() => { toast(t('blocked')); go('/inbox', true); }, fail); }} />}
      {rep && <ReportSheet target="message" id={rep} onClose={() => setRep(null)} />}
    </div>
  );
}
function NewMessage({ onClose }: { onClose: () => void }) {
  const t = useT(), [q, setQ] = useState(''), [list, setList] = useState<Person[] | null>(null);
  useEffect(() => { let on = true; const i = setTimeout(() => { (q.trim() ? ok(sb.rpc('pp_search_users', { p_query: q.trim() })) as Promise<Person[]> : listPeople('following', uid())).then(l => on && setList(l.filter(p => p.id !== uid())), e => { if (on) { setList([]); fail(e); } }); }, q ? 250 : 0); return () => { on = false; clearTimeout(i); }; }, [q]);
  return <Sheet title={t('newMessage')} onClose={onClose}><div className="pad"><input className="input" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} /></div>{!list ? <Spinner /> : list.length ? list.map(p => <PersonRow key={p.id} p={p} onClick={() => { onClose(); go('/inbox/' + p.id); }} />) : <p className="pad muted">{t(q ? 'noResults' : 'noMessagesHint')}</p>}</Sheet>;
}
export function Inbox({ id }: { id?: string }) {
  const t = useT(), { lang } = useSettings(), tick = live.use(), g = gone.use(), [list, setList] = useState<Conversation[] | null>(null), [err, setErr] = useState<Key | null>(null), [fresh, setFresh] = useState(false);
  const load = () => { ok(sb.rpc('pp_conversations')).then(l => { setList(l as Conversation[]); setErr(null); }, e => setErr(errorKey(e))); };
  useEffect(load, [tick, id]);
  const l = list?.filter(c => !g.users.has(c.other_id));
  return (
    <div className={`page inbox ${id ? 'open' : ''}`}>
      <div className="convs scroll"><header className="pagebar"><h1>{t('inbox')}</h1><span className="grow" /><IconBtn icon={SquarePen} label={t('newMessage')} onClick={() => setFresh(true)} /></header>
        {!l ? (err ? <Failed error={err} retry={load} /> : <Spinner />) : l.length === 0 ? <Empty title={t('noMessages')} text={t('noMessagesHint')}><button type="button" className="btn solid" onClick={() => setFresh(true)}>{t('newMessage')}</button></Empty> :
          l.map(c => <button type="button" key={c.other_id} className={`conv ${c.unread ? 'unread' : ''} ${c.other_id === id ? 'sel' : ''}`} onClick={() => go('/inbox/' + c.other_id)}><Avatar p={c} size={52} /><span><strong>{c.display_name}<OwnerBadge id={c.other_id} /></strong><small>{c.mine && t('you') + ': '}{c.body || t('sharedPost')}</small></span><span className="conv-r"><small>{ago(c.created_at, lang)}</small>{c.unread > 0 && <em>{c.unread}</em>}</span></button>)}</div>
      {id ? <Chat key={id} id={id} /> : <div className="chat none"><Empty title={t('pickChat')} /></div>}
      {fresh && <NewMessage onClose={() => setFresh(false)} />}
    </div>
  );
}
