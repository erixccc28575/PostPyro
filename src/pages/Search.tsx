import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Hash } from 'lucide-react';
import { CATEGORIES, loadFollows, ok, sb, type Kind, type ListParams, type Person } from '../lib/api';
import { useT, type Key } from '../lib/i18n';
import { usePosts } from '../lib/usePosts';
import { back, go } from '../lib/router';
import { FollowBtn, IconBtn, PersonRow, Tabs } from '../components/ui';
import { Grid } from '../components/PhotoFeed';

const Results = ({ q }: { q: ListParams }) => <Grid list={usePosts(q, 18)} empty="noResults" />;
export function SearchPage({ tag, category }: { tag?: string; category?: string }) {
  const t = useT(), [text, setText] = useState(''), [q, setQ] = useState(''), [kind, setKind] = useState<'all' | Kind>('all'), [users, setUsers] = useState<Person[]>([]), [tags, setTags] = useState<{ tag: string; uses: number }[]>([]);
  useEffect(() => { const i = setTimeout(() => setQ(text.trim()), 300); return () => clearTimeout(i); }, [text]);
  const term = q.replace(/^[#@]/, '');
  useEffect(() => {
    let on = true; if (!term) { setUsers([]); setTags([]); return; }
    Promise.all([q.startsWith('#') ? [] : ok(sb.rpc('pp_search_users', { p_query: term })), q.startsWith('@') ? [] : ok(sb.rpc('pp_hashtags', { p_query: term }))]).then(async ([u, h]) => {
      await loadFollows((u as Person[]).map(p => p.id)); if (on) { setUsers(u as Person[]); setTags(h as { tag: string; uses: number }[]); }
    }).catch(e => console.error(e)); // the posts list below shows the connection error
    return () => { on = false; };
  }, [q, term]);
  const params = useMemo<ListParams>(() => ({ scope: 'search', kind: kind === 'all' ? undefined : kind, tag, category, query: tag || category ? undefined : q || undefined }), [kind, tag, category, q]);
  const filter = <Tabs label={t('search')} value={kind} onChange={setKind} items={[['all', t('all')], ['video', t('videos')], ['photo', t('photos')]]} />;
  return (
    <div className="page scroll"><header className="pagebar"><IconBtn icon={ChevronLeft} label={t('back')} onClick={back} />{tag || category ? <h1>{tag ? '#' + tag : t(`c_${category}` as Key)}</h1> : <input className="input" type="search" autoFocus value={text} onChange={e => setText(e.target.value)} placeholder={t('searchHint')} aria-label={t('search')} maxLength={60} />}</header>
      {!tag && !category && !q && <><h2 className="sec">{t('categories')}</h2><div className="chips pad">{CATEGORIES.map(c => <button type="button" className="chip" key={c} onClick={() => go('/search/category/' + c)}>{t(`c_${c}`)}</button>)}</div></>}
      {!tag && !category && q && <>
        {tags.length > 0 && <><h2 className="sec">{t('hashtags')}</h2><div className="chips pad">{tags.slice(0, 8).map(h => <button type="button" className="chip" key={h.tag} onClick={() => go('/search/tag/' + h.tag)}><Hash size={15} />{h.tag}<small>{h.uses}</small></button>)}</div></>}
        {users.length > 0 && <><h2 className="sec">{t('users')}</h2><div className="people">{users.slice(0, 6).map(p => <PersonRow key={p.id} p={p}><FollowBtn id={p.id} small /></PersonRow>)}</div></>}</>}
      {filter}<Results q={params} />
    </div>
  );
}
