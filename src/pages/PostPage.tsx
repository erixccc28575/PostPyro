import { useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { errorKey, getPost, gone, posts } from '../lib/api';
import { ago, useT, type Key } from '../lib/i18n';
import { useSettings } from '../lib/settings';
import { back, go } from '../lib/router';
import { Avatar, Empty, Failed, FollowBtn, IconBtn, OwnerBadge, Spinner } from '../components/ui';
import { Actions, Caption, Carousel } from '../components/PostParts';
import { Comments } from '../components/Comments';
import { Player } from '../components/VideoFeed';

export function PostPage({ id }: { id: string }) {
  const t = useT(), { lang } = useSettings(), post = posts.use()[id], g = gone.use(), [err, setErr] = useState<Key | null>(null), [missing, setMissing] = useState(false);
  const load = () => { setErr(null); getPost(id).then(p => setMissing(!p), e => ((e as { code?: string }).code === '22P02' ? setMissing(true) : setErr(errorKey(e)))); };
  useEffect(load, [id]);
  const lost = g.posts.has(id) || (post && g.users.has(post.author_id));
  return (
    <div className="page postpage">
      <header className="pagebar"><IconBtn icon={ChevronLeft} label={t('back')} onClick={back} /><h1>{post ? t(post.kind === 'video' ? 'videos' : 'photos') : ''}</h1></header>
      {lost || missing ? <Empty title={t('notFound')}><button type="button" className="btn ghost" onClick={() => go('/')}>{t('home')}</button></Empty> : !post ? (err ? <Failed error={err} retry={load} /> : <Spinner />) :
        <div className="pp">
          <div className="pp-media" style={{ '--ar': post.media[0].w / post.media[0].h } as React.CSSProperties}>{post.kind === 'video' ? <Player post={post} state="active" /> : <Carousel post={post} />}</div>
          <div className="pp-side">
            <div className="pp-author"><button type="button" className="plain" onClick={() => go('/user/' + post.username)}><Avatar p={post} size={42} /><span><strong>{post.display_name}<OwnerBadge id={post.author_id} /></strong><small>@{post.username} · {ago(post.created_at, lang)}</small></span></button><FollowBtn id={post.author_id} small /></div>
            {post.caption && <p className="pp-cap"><Caption text={post.caption} /></p>}
            <button type="button" className="chip" onClick={() => go('/search/category/' + post.category)}>{t(`c_${post.category}` as Key)}</button>
            <Actions post={post} onComment={() => document.querySelector<HTMLInputElement>('.pp .composer input')?.focus()} />
            <Comments post={post} />
          </div>
        </div>}
    </div>
  );
}
