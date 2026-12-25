import { useEffect, useRef, useState } from 'react';
import { Flag, Heart, Send, Trash2, X } from 'lucide-react';
import { addComment, deleteComment, errorKey, fail, gone, isAdmin, likeComment, listComments, me, uid, type Comment, type Post } from '../lib/api';
import { ago, useT, type Key } from '../lib/i18n';
import { useSettings } from '../lib/settings';
import { toast } from '../lib/toast';
import { go } from '../lib/router';
import { Avatar, Confirm, Failed, IconBtn, OwnerBadge, Spinner } from './ui';
import { ReportSheet } from './PostParts';

export function Comments({ post }: { post: Post }) {
  const t = useT(), { lang } = useSettings(), [list, setList] = useState<Comment[] | null>(null), [err, setErr] = useState<Key | null>(null);
  const [text, setText] = useState(''), [parent, setParent] = useState<Comment | null>(null), [sending, setSending] = useState(false);
  const [rep, setRep] = useState<string | null>(null), [del, setDel] = useState<Comment | null>(null), input = useRef<HTMLInputElement>(null), end = useRef<HTMLDivElement>(null);
  const hidden = gone.use().users, pending = useRef(new Set<string>());
  const load = () => { setErr(null); listComments(post.id).then(setList, e => { console.error(e); setErr(errorKey(e)); }); };
  useEffect(load, [post.id]);

  const send = async () => {
    const body = text.trim(); if (!body || sending) return;
    setSending(true);
    try {
      const c = await addComment(post.id, body, parent ? parent.parent_id ?? parent.id : null);
      setList(l => [...(l ?? []), c]); setText(''); setParent(null);
      if (!c.parent_id) setTimeout(() => end.current?.scrollIntoView({ block: 'nearest' }), 30);
    } catch (e) { fail(e); } finally { setSending(false); }
  };
  const like = async (c: Comment) => {
    if (pending.current.has(c.id)) return; pending.current.add(c.id);
    const set = (on: boolean) => setList(l => l!.map(x => (x.id === c.id ? { ...x, liked: on, likes_count: x.likes_count + (on ? 1 : -1) } : x)));
    set(!c.liked);
    const { error } = await likeComment(c.id, !c.liked);
    if (error) { set(c.liked); fail(error); }
    pending.current.delete(c.id);
  };
  const remove = async (c: Comment) => {
    const ids = list!.filter(x => x.id === c.id || x.parent_id === c.id).map(x => x.id);
    try { await deleteComment(c, ids.length); setList(l => l!.filter(x => !ids.includes(x.id))); toast(t('deleted')); } catch (e) { fail(e); }
  };
  const view = (c: Comment) => (
    <div className="cmt" key={c.id}>
      <button type="button" className="plain" aria-label={c.author.display_name} onClick={() => go('/user/' + c.author.username)}><Avatar p={c.author} size={c.parent_id ? 28 : 36} /></button>
      <div className="cmt-b">
        <div className="cmt-h"><strong>{c.author.username}<OwnerBadge id={c.author_id} /></strong><small>{ago(c.created_at, lang)}</small></div>
        <p>{c.body}</p>
        <div className="cmt-a">
          <button type="button" onClick={() => { setParent(c); input.current?.focus(); }}>{t('reply')}</button>
          {(c.author_id === uid() || isAdmin(me.get())) && <button type="button" onClick={() => setDel(c)} aria-label={t('delete')}><Trash2 size={15} /></button>}
          {c.author_id !== uid() && <button type="button" onClick={() => setRep(c.id)} aria-label={t('report')}><Flag size={15} /></button>}
        </div>
      </div>
      <button type="button" className={c.liked ? 'cmt-like on' : 'cmt-like'} aria-pressed={c.liked} aria-label={`${t('like')}, ${c.likes_count}`} onClick={() => void like(c)}><Heart size={18} />{c.likes_count > 0 && <small>{c.likes_count}</small>}</button>
    </div>
  );
  const shown = list?.filter(c => !hidden.has(c.author_id));
  return (
    <div className="comments">
      <div className="cmt-list">
        {err ? <Failed error={err} retry={load} /> : !shown ? <Spinner /> : shown.length === 0 ? <p className="muted center">{t('noComments')}</p> :
          shown.filter(c => !c.parent_id).map(c => <div key={c.id}>{view(c)}<div className="replies">{shown.filter(r => r.parent_id === c.id).map(view)}</div></div>)}
        <div ref={end} />
      </div>
      <form className="composer" onSubmit={e => { e.preventDefault(); void send(); }}>
        {parent && <div className="replying">{t('replyingTo')} @{parent.author.username}<IconBtn icon={X} size={16} label={t('cancel')} onClick={() => setParent(null)} /></div>}
        <input ref={input} value={text} onChange={e => setText(e.target.value)} maxLength={500} placeholder={t('writeComment')} aria-label={t('writeComment')} enterKeyHint="send" />
        <IconBtn icon={Send} label={t('send')} type="submit" className="accent" disabled={!text.trim() || sending} />
      </form>
      {rep && <ReportSheet target="comment" id={rep} onClose={() => setRep(null)} />}
      {del && <Confirm text={t('deleteComment')} action={t('delete')} onClose={() => setDel(null)} onYes={() => void remove(del)} />}
    </div>
  );
}
