import { useEffect, useRef, useState } from 'react';
import { Ban, Bookmark, ChevronLeft, ChevronRight, Ellipsis, EyeOff, Flag, Heart, Link, MessageCircle, Send, Share2, ShieldBan, Trash2 } from 'lucide-react';
import { blockUser, deletePost, fail, hidePost, isAdmin, listPeople, me, mediaUrl, owner, report, sendMessage, setBanned, toggleFavorite, toggleLike, uid, type Person, type Post, type ReportTarget } from '../lib/api';
import { compact, useT, type Key } from '../lib/i18n';
import { useSettings } from '../lib/settings';
import { publicUrl } from '../lib/config';
import { toast } from '../lib/toast';
import { go } from '../lib/router';
import { Avatar, Confirm, Sheet, Spinner } from './ui';
import { Comments } from './Comments';

export async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); }
  catch { const a = document.createElement('textarea'); a.value = text; (document.querySelector('dialog[open]') ?? document.body).append(a); a.select(); document.execCommand('copy'); a.remove(); }
}
export const postLink = (id: string) => `${publicUrl()}#/post/${id}`;

/** Caption with clickable hashtags. */
export function Caption({ text }: { text: string }) {
  return <>{text.split(/(#[\p{L}\p{N}_]{2,40})/u).map((s, i) => (i % 2 ? <button type="button" key={i} className="tag" onClick={e => { e.stopPropagation(); go('/search/tag/' + s.slice(1).toLowerCase()); }}>{s}</button> : s))}</>;
}

export function ReportSheet({ target, id, onClose }: { target: ReportTarget; id: string; onClose: () => void }) {
  const t = useT();
  const send = async (r: string) => { onClose(); try { await report(target, id, r); toast(t('reported')); } catch (e) { fail(e); } };
  return <Sheet title={t('report')} onClose={onClose}><p className="pad muted">{t('reportWhy')}</p><div className="menu">{(['dangerous', 'sales', 'illegal', 'abuse', 'spam', 'other'] as const).map(r => <button type="button" key={r} onClick={() => void send(r)}>{t(`r_${r}` as Key)}</button>)}</div></Sheet>;
}

export function ShareSheet({ post, onClose }: { post: Post; onClose: () => void }) {
  const t = useT(), [people, setPeople] = useState<Person[] | null>(null), [sent, setSent] = useState<string[]>([]);
  useEffect(() => { listPeople('following', uid()).then(setPeople, e => { setPeople([]); fail(e); }); }, []);
  const send = async (p: Person) => {
    setSent(s => [...s, p.id]);
    try { await sendMessage(p.id, '', post.id); toast(t('sent')); }
    catch (e) { setSent(s => s.filter(x => x !== p.id)); if ((e as { code?: string }).code === '42501') toast(t('cantMessage'), 'error'); else fail(e); }
  };
  const native = async () => { try { await navigator.share({ title: 'PostPyro', url: postLink(post.id) }); onClose(); } catch { /* closed by the user */ } };
  return (
    <Sheet title={t('share')} onClose={onClose}>
      <div className="menu">
        <button type="button" onClick={() => void copy(postLink(post.id)).then(() => { toast(t('linkCopied')); onClose(); })}><Link size={20} />{t('copyLink')}</button>
        {'share' in navigator && <button type="button" onClick={() => void native()}><Share2 size={20} />{t('shareElsewhere')}</button>}
      </div>
      <h3 className="pad">{t('sendTo')}</h3>
      {!people ? <Spinner /> : people.length === 0 ? <p className="pad muted">{t('noMessagesHint')}</p> :
        <div className="sendto">{people.map(p => <button type="button" key={p.id} disabled={sent.includes(p.id)} onClick={() => void send(p)}><Avatar p={p} size={52} /><small>{sent.includes(p.id) ? t('sent') : p.display_name}</small></button>)}</div>}
    </Sheet>
  );
}

export function MoreSheet({ post, onClose }: { post: Post; onClose: () => void }) {
  const t = useT(), [step, setStep] = useState<'menu' | 'report' | 'block' | 'delete' | 'ban'>('menu'), mine = post.author_id === uid(), admin = isAdmin(me.get()), boss = owner.use() === post.author_id;
  const act = async (f: () => Promise<unknown>, msg: Key) => { try { await f(); toast(t(msg)); } catch (e) { fail(e); } };
  if (step === 'report') return <ReportSheet target="post" id={post.id} onClose={onClose} />;
  if (step === 'block') return <Confirm text={t('blockConfirm')} action={t('block')} onClose={onClose} onYes={() => void act(() => blockUser(post.author_id), 'blocked')} />;
  if (step === 'delete') return <Confirm text={t(mine ? 'deletePost' : 'deleteOther')} action={t('delete')} onClose={onClose} onYes={() => void act(() => deletePost(post), 'deleted')} />;
  if (step === 'ban') return <Confirm text={t('banConfirm')} action={t('ban')} onClose={onClose} onYes={() => void act(() => setBanned(post.author_id, true), 'bannedUser')} />;
  return (
    <Sheet title={t('more')} onClose={onClose}>
      <div className="menu">
        <button type="button" onClick={() => void copy(postLink(post.id)).then(() => { toast(t('linkCopied')); onClose(); })}><Link size={20} />{t('copyLink')}</button>
        {mine ? <button type="button" className="red" onClick={() => setStep('delete')}><Trash2 size={20} />{t('delete')}</button> : <>
          <button type="button" onClick={() => { onClose(); void act(() => hidePost(post.id), 'hiddenPost'); }}><EyeOff size={20} />{t('notInterested')}</button>
          <button type="button" onClick={() => setStep('report')}><Flag size={20} />{t('report')}</button>
          <button type="button" className="red" onClick={() => setStep('block')}><Ban size={20} />{t('block')}</button>
          {admin && <button type="button" className="red" onClick={() => setStep('delete')}><Trash2 size={20} />{t('delete')}</button>}
          {admin && !boss && <button type="button" className="red" onClick={() => setStep('ban')}><ShieldBan size={20} />{t('ban')}</button>}</>}
      </div>
    </Sheet>
  );
}

/** Like, comment, favorite, share and more. `rail` is the vertical version beside a video. */
export function Actions({ post, rail, onComment }: { post: Post; rail?: boolean; onComment?: () => void }) {
  const t = useT(), { lang } = useSettings(), [open, setOpen] = useState<'comments' | 'share' | 'more' | null>(null), [pop, setPop] = useState(0);
  const n = (v: number, k: Key) => <span>{v ? compact(v, lang) : rail ? t(k) : ''}</span>, z = rail ? 31 : 24;
  return (
    <div className={rail ? 'rail' : 'actions'}>
      <button type="button" className={post.liked ? 'on like' : 'like'} aria-pressed={post.liked} aria-label={`${t('like')}, ${post.likes_count}`} onClick={() => { if (!post.liked) setPop(p => p + 1); void toggleLike(post.id); }}><Heart key={pop} size={z} className={pop && post.liked ? 'pop' : ''} />{n(post.likes_count, 'like')}</button>
      <button type="button" aria-label={`${t('comments')}, ${post.comments_count}`} onClick={() => (onComment ? onComment() : setOpen('comments'))}><MessageCircle size={z} />{n(post.comments_count, 'comment')}</button>
      <button type="button" className={post.favorited ? 'on fav' : 'fav'} aria-pressed={post.favorited} aria-label={`${t('favorite')}, ${post.favorites_count}`} onClick={() => void toggleFavorite(post.id)}><Bookmark size={z} />{n(post.favorites_count, 'favorite')}</button>
      <button type="button" aria-label={t('share')} onClick={() => setOpen('share')}><Send size={z} />{rail && <span>{t('share')}</span>}</button>
      <button type="button" aria-label={t('more')} onClick={() => setOpen('more')}><Ellipsis size={z} /></button>
      {open === 'comments' && <Sheet kind="panel" title={t('comments')} onClose={() => setOpen(null)}><Comments post={post} /></Sheet>}
      {open === 'share' && <ShareSheet post={post} onClose={() => setOpen(null)} />}
      {open === 'more' && <MoreSheet post={post} onClose={() => setOpen(null)} />}
    </div>
  );
}

export function Carousel({ post }: { post: Post }) {
  const t = useT(), ref = useRef<HTMLDivElement>(null), [i, setI] = useState(0), n = post.media.length;
  const to = (k: number) => ref.current!.scrollTo({ left: k * ref.current!.clientWidth, behavior: document.documentElement.dataset.motion === 'reduced' ? 'auto' : 'smooth' });
  return (
    <div className="carousel">
      <div ref={ref} className="car-track" tabIndex={n > 1 ? 0 : undefined} onScroll={e => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        onKeyDown={e => { if (e.key === 'ArrowRight') { e.preventDefault(); to(Math.min(n - 1, i + 1)); } if (e.key === 'ArrowLeft') { e.preventDefault(); to(Math.max(0, i - 1)); } }}>
        {post.media.map((m, k) => <img key={m.path} src={mediaUrl(m.path)} width={m.w} height={m.h} loading={k > 1 ? 'lazy' : 'eager'} alt={post.caption || `${t('photos')} ${k + 1}`} />)}
      </div>
      {n > 1 && <>
        {i > 0 && <button type="button" className="car-btn l" aria-label={t('prev')} onClick={() => to(i - 1)}><ChevronLeft /></button>}
        {i < n - 1 && <button type="button" className="car-btn r" aria-label={t('next')} onClick={() => to(i + 1)}><ChevronRight /></button>}
        <span className="car-n">{i + 1} / {n}</span></>}
    </div>
  );
}
