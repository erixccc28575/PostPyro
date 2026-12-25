import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { X, type LucideIcon } from 'lucide-react';
import { mediaUrl, follows, staff, toggleFollow, me, type Person } from '../lib/api';
import { useT, type Key } from '../lib/i18n';
import { toasts } from '../lib/toast';
import { go } from '../lib/router';
import type { PostList } from '../lib/usePosts';

export function Flame({ size = 28 }: { size?: number }) {
  return (
    <svg width={size * 0.76} height={size} viewBox="0 0 38 50" aria-hidden="true">
      <path fill="#ff6a1f" d="M20 0c2 9-3 13-8 19-2-2-3-4-3-7C3 18 0 25 0 31c0 11 8 19 19 19s19-8 19-19c0-9-5-14-9-19-1 3-2 5-4 6C26 11 25 5 20 0Z" />
      <path fill="#ffc247" d="M19 25c-4 6-9 9-9 15 0 6 4 10 9 10s9-4 9-10c0-6-5-9-9-15Z" />
    </svg>
  );
}
export function Logo({ size = 28, flame = true }: { size?: number; flame?: boolean }) {
  return <span className="logo" style={{ fontSize: size }} role="img" aria-label="PostPyro">{flame && <Flame size={size * 1.35} />}<span aria-hidden="true"><b>Post</b><i>Pyro</i></span></span>;
}

export function IconBtn({ icon: I, label, badge, size = 24, ...p }: { icon: LucideIcon; label: string; badge?: number; size?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...p} className={'iconbtn ' + (p.className ?? '')} aria-label={badge ? `${label} (${badge})` : label} title={label}><I size={size} aria-hidden="true" />{!!badge && <em className="badge">{badge > 99 ? '99+' : badge}</em>}</button>;
}

export function Avatar({ p, size = 40 }: { p: Pick<Person, 'username' | 'avatar_path'>; size?: number }) {
  return p.avatar_path
    ? <img className="avatar" src={mediaUrl(p.avatar_path)} alt="" width={size} height={size} loading="lazy" />
    : <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">{p.username[0]?.toUpperCase()}</span>;
}

export function RoleBadge({ id }: { id: string }) {
  const t = useT();
  const role = staff.use()[id];
  return role ? <span className={`owner ${role}`}>{t(role)}</span> : null;
}

export function FollowBtn({ id, small }: { id: string; small?: boolean }) {
  const t = useT(), on = !!follows.use()[id], my = me.use();
  if (my?.id === id) return null;
  return <button type="button" className={`btn ${on ? 'ghost' : 'solid'} ${small ? 'small' : ''}`} aria-pressed={on} onClick={e => { e.stopPropagation(); void toggleFollow(id); }}>{t(on ? 'unfollow' : 'follow')}</button>;
}

export function PersonRow({ p, children, onClick }: { p: Person; children?: ReactNode; onClick?: () => void }) {
  return (
    <div className="person">
      <button type="button" className="person-main" onClick={onClick ?? (() => go('/user/' + p.username))}>
        <Avatar p={p} size={46} /><span><strong>{p.display_name}<RoleBadge id={p.id} /></strong><small>@{p.username}</small></span>
      </button>
      {children}
    </div>
  );
}

/** Bottom sheet on phones, side panel or centred box on larger screens. */
export function Sheet({ title, onClose, children, kind = 'box' }: { title: string; onClose: () => void; children: ReactNode; kind?: 'box' | 'panel' }) {
  const ref = useRef<HTMLDialogElement>(null), t = useT();
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className={'sheet ' + kind} aria-label={title} onCancel={e => { if (e.target !== ref.current) return; e.preventDefault(); onClose(); }} onClick={e => { e.stopPropagation(); if (e.target === ref.current) onClose(); }}>
      <div className="sheet-in">
        <header><h2>{title}</h2><IconBtn icon={X} label={t('close')} onClick={onClose} /></header>
        {children}
      </div>
    </dialog>
  );
}
export function Confirm({ text, action, onYes, onClose }: { text: string; action: string; onYes: () => void; onClose: () => void }) {
  const t = useT();
  return <Sheet title={action} onClose={onClose}><p className="pad">{text}</p><div className="row pad"><button type="button" className="btn ghost" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn danger" onClick={() => { onClose(); onYes(); }}>{action}</button></div></Sheet>;
}

export function Spinner() { const t = useT(); return <div className="spinner" role="status" aria-label={t('loading')} />; }
export function Empty({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return <div className="empty"><h2>{title}</h2>{text && <p>{text}</p>}{children}</div>;
}
export function Failed({ error, retry }: { error: Key; retry: () => void }) {
  const t = useT();
  return <div className="empty" role="alert"><p>{t(error === 'actionError' ? 'loadError' : error)}</p><button type="button" className="btn ghost" onClick={retry}>{t('retry')}</button></div>;
}

/** Loads the next page shortly before the end of the list becomes visible. */
export function Sentinel({ list }: { list: PostList }) {
  const ref = useRef<HTMLDivElement>(null), t = useT();
  const { loading, done, error, more, ids } = list;
  useEffect(() => {
    if (loading || done || error || !ref.current) return;
    const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) void more(); }, { root: ref.current.closest('.scroll'), rootMargin: '900px 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [loading, done, error, more, ids.length]);
  return <div ref={ref} className="sentinel">{loading ? <Spinner /> : error ? <Failed error={error} retry={ids.length ? more : list.refresh} /> : done && ids.length > 0 ? <small>{t('seenAll')}</small> : null}</div>;
}

export function Toasts() {
  const list = toasts.use(), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { // re-open so it stays above any dialog opened in the meantime
    const el = ref.current; if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (list.length) el.showPopover();
  }, [list]);
  return <div ref={ref} popover="manual" className="toasts" role="status">{list.map(x => <div key={x.id} className={'toast ' + x.tone}>{x.text}</div>)}</div>;
}
export function Tabs<T extends string>({ value, items, onChange, label, className = 'tabs' }: { value: T; items: [T, string][]; onChange: (v: T) => void; label: string; className?: string }) {
  return <div className={className} role="group" aria-label={label}>{items.map(([k, name]) => <button type="button" key={k} aria-pressed={k === value} onClick={() => onChange(k)}>{name}</button>)}</div>;
}
