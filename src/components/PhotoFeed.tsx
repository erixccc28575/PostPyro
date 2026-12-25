import { useEffect, useMemo, useRef, useState } from 'react';
import { Heart, Images, Play } from 'lucide-react';
import { mediaUrl, type ListParams, type Post } from '../lib/api';
import { usePosts, type PostList } from '../lib/usePosts';
import { compact, useT, type Key } from '../lib/i18n';
import { useSettings } from '../lib/settings';
import { go } from '../lib/router';
import { Avatar, Empty, OwnerBadge, Sentinel } from './ui';

export function Tile({ p, natural }: { p: Post; natural?: boolean }) {
  const { lang } = useSettings(), t = useT(), m = p.media[0], [ok, setOk] = useState(false);
  return (
    <button type="button" className="tile" style={natural ? { aspectRatio: String(Math.max(0.56, Math.min(1.6, m.w / m.h))) } : undefined} onClick={() => go('/post/' + p.id)} aria-label={`${t(p.kind === 'video' ? 'videos' : 'photos')}, ${p.username}${p.caption ? ': ' + p.caption : ''}`}>
      <img className={ok ? 'ok' : ''} ref={el => { if (el?.complete && el.naturalWidth) setOk(true); }} onLoad={() => setOk(true)} src={mediaUrl(p.kind === 'video' ? m.poster ?? '' : m.path)} alt="" loading="lazy" decoding="async" />
      {(p.media.length > 1 || p.kind === 'video') && <span className="tile-k">{p.kind === 'video' ? <Play size={16} /> : <Images size={16} />}</span>}
      {natural && <span className="tile-by"><Avatar p={p} size={22} /><span>{p.username}<OwnerBadge id={p.author_id} /></span>{p.likes_count > 0 && <em><Heart size={14} />{compact(p.likes_count, lang)}</em>}</span>}
    </button>
  );
}
/** Masonry columns. Posts already placed never move when more are loaded. */
export function Masonry({ items }: { items: Post[] }) {
  const ref = useRef<HTMLDivElement>(null), [n, setN] = useState(2);
  useEffect(() => { const ro = new ResizeObserver(([e]) => setN(e.contentRect.width < 640 ? 2 : e.contentRect.width < 1080 ? 3 : 4)); ro.observe(ref.current!); return () => ro.disconnect(); }, []);
  const cols = useMemo(() => {
    const c: Post[][] = Array.from({ length: n }, () => []), h = Array(n).fill(0) as number[];
    for (const p of items) { const k = h.indexOf(Math.min(...h)); c[k].push(p); h[k] += 1 / Math.max(0.56, Math.min(1.6, p.media[0].w / p.media[0].h)) + 0.05; }
    return c;
  }, [items, n]);
  return <div ref={ref} className="masonry">{cols.map((c, i) => <div key={i}>{c.map(p => <Tile key={p.id} p={p} natural />)}</div>)}</div>;
}
export function Grid({ list, empty }: { list: PostList; empty: Key }) {
  const t = useT();
  return <>{list.items.length > 0 ? <div className="grid">{list.items.map(p => <Tile key={p.id} p={p} />)}</div> : !list.loading && !list.error && <Empty title={t(empty)} />}<Sentinel list={list} /></>;
}
export function PhotoFeed({ params, reloadKey, empty }: { params: ListParams; reloadKey: number; empty: Key }) {
  const t = useT(), list = usePosts(params, 16), box = useRef<HTMLDivElement>(null), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } box.current?.scrollTo({ top: 0 }); void list.refresh(); }, [reloadKey]); // eslint-disable-line
  return (
    <div ref={box} className="pfeed scroll">
      {list.items.length > 0 ? <Masonry items={list.items} /> : !list.loading && !list.error &&
        <Empty title={t('noPhotos')} text={t(empty)}><button type="button" className="btn solid" onClick={() => go(params.scope === 'following' ? '/friends' : '/create')}>{t(params.scope === 'following' ? 'findPeople' : 'create')}</button></Empty>}
      <Sentinel list={list} />
    </div>
  );
}
