import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Play, Volume2, VolumeX } from 'lucide-react';
import { mediaUrl, posts, toggleLike, type ListParams, type Post } from '../lib/api';
import { usePosts } from '../lib/usePosts';
import { createStore } from '../lib/store';
import { settings } from '../lib/settings';
import { useT, type Key } from '../lib/i18n';
import { go } from '../lib/router';
import { Actions, Caption } from './PostParts';
import { Avatar, Empty, Failed, FollowBtn, IconBtn, OwnerBadge, Spinner } from './ui';

export const muted = createStore(!settings.get().videoSound);

/** `state`: active plays, near preloads, far only shows the poster. */
export function Player({ post, state, clean }: { post: Post; state: 'active' | 'next' | 'prev' | 'far'; clean?: boolean }) {
  const t = useT(), ref = useRef<HTMLVideoElement>(null), quiet = muted.use(), m = post.media[0];
  const [paused, setPaused] = useState(false), [pos, setPos] = useState(0), [dur, setDur] = useState(0), [wait, setWait] = useState(false), [bad, setBad] = useState(false);
  const active = state === 'active', tap = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), [heart, setHeart] = useState(0);

  useEffect(() => {
    const v = ref.current; if (!v) return;
    if (!active) { v.pause(); if (v.currentTime) v.currentTime = 0; setPaused(false); setPos(0); return; }
    if (paused) { v.pause(); return; }
    let live = true;
    v.muted = muted.get();
    v.play().catch((e: DOMException) => {
      // Browsers refuse sound before the first tap: start silently instead.
      if (live && e.name === 'NotAllowedError' && !v.muted) { muted.set(true); v.muted = true; v.play().catch(() => live && setPaused(true)); }
      else if (live && e.name === 'NotAllowedError') setPaused(true);
    });
    return () => { live = false; v.pause(); };
  }, [active, paused]);
  useEffect(() => { if (ref.current) ref.current.muted = quiet; }, [quiet, state]);
  useEffect(() => () => clearTimeout(tap.current), []);

  const click = () => {
    if (tap.current) { clearTimeout(tap.current); tap.current = undefined; if (!posts.get()[post.id]?.liked) void toggleLike(post.id); setHeart(h => h + 1); return; }
    tap.current = setTimeout(() => { tap.current = undefined; setPaused(p => !p); }, 230);
  };
  return (
    <div className="player" style={{ '--ar': m.w / m.h } as React.CSSProperties}>
      {m.poster && <img className="blur" src={mediaUrl(m.poster)} alt="" loading="lazy" />}
      {state === 'far' ? m.poster && <img className="frame" src={mediaUrl(m.poster)} alt="" loading="lazy" /> :
        <video ref={ref} className="frame" src={mediaUrl(m.path)} poster={m.poster && mediaUrl(m.poster)} loop playsInline preload={state === 'prev' ? 'metadata' : 'auto'}
          onTimeUpdate={e => setPos(e.currentTarget.currentTime)} onDurationChange={e => setDur(e.currentTarget.duration || 0)}
          onWaiting={() => setWait(true)} onPlaying={() => { setWait(false); setBad(false); }} onError={() => setBad(true)} />}
      <button type="button" className="tap" aria-label={t(paused ? 'play' : 'pause')} onClick={click}>{paused && <span className="bigplay"><Play size={38} /></span>}</button>
      {heart > 0 && <svg key={heart} className="burst" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5-10-11c-1-4 2-7 5-7 2 0 4 1 5 3 1-2 3-3 5-3 3 0 6 3 5 7-2 6-10 11-10 11Z" /></svg>}
      {active && wait && !bad && <Spinner />}
      {bad && <p className="badvideo" role="alert">{t('videoError')}</p>}
      <IconBtn icon={quiet ? VolumeX : Volume2} label={t(quiet ? 'unmute' : 'mute')} className="sound" onClick={() => { muted.set(!quiet); if (ref.current) ref.current.muted = !quiet; }} />
      {!clean && active && <input className="seek" type="range" min={0} max={dur || 1} step={0.05} value={Math.min(pos, dur || 1)} aria-label={t('videos')} style={{ '--p': dur ? (pos / dur) * 100 + '%' : '0%' } as React.CSSProperties}
        onChange={e => { const v = +e.target.value; setPos(v); if (ref.current) ref.current.currentTime = v; }} />}
    </div>
  );
}

const STEP_MS = 420;
export function VideoFeed({ params, visible, reloadKey, empty }: { params: ListParams; visible: boolean; reloadKey: number; empty: Key }) {
  const t = useT(), list = usePosts(params, 8), { items, more, refresh, loading, done, error } = list;
  const box = useRef<HTMLDivElement>(null), [at, setAt] = useState(0), cur = useRef(0), count = useRef(0);
  count.current = items.length;
  const [awake, setAwake] = useState(!document.hidden);

  useEffect(() => { const f = () => setAwake(!document.hidden); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } box.current?.scrollTo({ top: 0 }); void refresh(); }, [reloadKey, refresh]);
  useEffect(() => { if (at >= items.length - 3 && !loading && !done && !error && items.length) void more(); }, [at, items.length, loading, done, error, more]);

  const target = useRef(0), until = useRef(0);
  const step = useCallback((d: number) => {
    const el = box.current!, now = performance.now();
    const from = now < until.current ? target.current : cur.current, n = Math.max(0, Math.min(count.current - 1, from + d));
    target.current = n; until.current = now + STEP_MS;
    el.scrollTo({ top: n * el.clientHeight, behavior: settings.get().reduceMotion ? 'auto' : 'smooth' });
  }, []);

  // One wheel or touchpad gesture moves exactly one video; the inertia that follows is swallowed.
  useEffect(() => {
    const el = box.current!; let last = 0, prev = 0, lock = 0, sum = 0;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      const now = performance.now(), d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1), a = Math.abs(d), fresh = now - last > 160;
      const rising = a > prev * 1.35 + 4 || (a >= 90 && a >= prev); // a new push, or the next notch of a mouse wheel
      last = now; prev = a;
      if (now < lock) return;
      if (fresh) sum = 0; else if (lock && !rising && sum === 0) return;
      sum += d;
      if (Math.abs(sum) < 24) return;
      step(sum > 0 ? 1 : -1); sum = 0; lock = now + STEP_MS;
    };
    el.addEventListener('wheel', wheel, { passive: false });
    const ro = new ResizeObserver(() => { el.scrollTo({ top: cur.current * el.clientHeight, behavior: 'instant' }); }); ro.observe(el);
    return () => { el.removeEventListener('wheel', wheel); ro.disconnect(); };
  }, [step]);
  useEffect(() => {
    if (!visible) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,dialog') || document.querySelector('dialog[open]')) return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); if (!e.repeat) step(1); }
      if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); if (!e.repeat) step(-1); }
      if (e.key === 'm') muted.set(!muted.get());
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [visible, step]);

  const scroll = () => { const el = box.current!; const n = Math.max(0, Math.min(count.current - 1, Math.round(el.scrollTop / el.clientHeight))); if (n !== cur.current) { cur.current = n; setAt(n); } };
  useEffect(() => { if (at > 0 && at >= items.length) { cur.current = Math.max(0, items.length - 1); setAt(cur.current); } }, [items.length, at]);

  return (
    <div className="vwrap">
      <div ref={box} className="vfeed scroll" onScroll={scroll}>
        {items.map((p, i) => (
          <section className="slide" key={p.id} aria-label={p.caption || p.username} inert={i !== at}>
            <div className="stage">
              <Player post={p} state={i === at && visible && awake ? 'active' : i === at || i === at + 1 ? 'next' : i === at - 1 ? 'prev' : 'far'} />
              <div className="vinfo">
                <div className="vauthor"><button type="button" className="plain" onClick={() => go('/user/' + p.username)}><Avatar p={p} size={36} /><strong>{p.username}<OwnerBadge id={p.author_id} /></strong></button><FollowBtn id={p.author_id} small /></div>
                {p.caption && <p><Caption text={p.caption} /></p>}
                <small>{t(`c_${p.category}` as Key)}</small>
              </div>
            </div>
            <Actions post={p} rail />
          </section>
        ))}
        {!items.length && (loading ? <div className="slide"><Spinner /></div> : error ? <div className="slide"><Failed error={error} retry={refresh} /></div> :
          <div className="slide"><Empty title={t('noVideos')} text={t(empty)}><button type="button" className="btn solid" onClick={() => go(params.scope === 'following' ? '/friends' : '/create')}>{t(params.scope === 'following' ? 'findPeople' : 'create')}</button></Empty></div>)}
      </div>
      {items.length > 1 && <div className="vnav"><IconBtn icon={ArrowUp} label={t('prev')} disabled={at === 0} onClick={() => step(-1)} /><IconBtn icon={ArrowDown} label={t('next')} disabled={at >= items.length - 1} onClick={() => step(1)} /></div>}
      {items.length > 0 && error && <div className="vfail"><button type="button" className="btn small ghost" onClick={() => void more()}>{t('retry')}</button></div>}
    </div>
  );
}
