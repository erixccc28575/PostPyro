import { useEffect, useState } from 'react';
import { errorKey, listPeople, loadFollows, ok, sb, uid, gone, type Person } from '../lib/api';
import { useT, type Key } from '../lib/i18n';
import { usePosts } from '../lib/usePosts';
import { Failed, FollowBtn, PersonRow, Spinner, Tabs } from '../components/ui';
import { Grid } from '../components/PhotoFeed';

function People({ load, empty }: { load: () => Promise<Person[]>; empty: Key }) {
  const t = useT(), [list, setList] = useState<Person[] | null>(null), [err, setErr] = useState<Key | null>(null), g = gone.use();
  const run = () => { setErr(null); load().then(async l => { await loadFollows(l.map(p => p.id)); setList(l); }).catch(e => { console.error(e); setErr(errorKey(e)); }); };
  useEffect(run, []); // eslint-disable-line
  if (err) return <Failed error={err} retry={run} />;
  if (!list) return <Spinner />;
  const l = list.filter(p => !g.users.has(p.id));
  return l.length ? <div className="people">{l.map(p => <PersonRow key={p.id} p={p}><FollowBtn id={p.id} small /></PersonRow>)}</div> : <p className="pad muted">{t(empty)}</p>;
}
const Videos = () => <Grid list={usePosts({ scope: 'following', kind: 'video' }, 18)} empty="noVideos" />;
export function Friends() {
  const t = useT(), [tab, setTab] = useState<'suggested' | 'following' | 'videos'>('suggested');
  return <div className="page scroll"><header className="pagebar"><h1>{t('friends')}</h1></header>
    <Tabs label={t('friends')} value={tab} onChange={setTab} items={[['suggested', t('suggested')], ['following', t('followingTab')], ['videos', t('videos')]]} />
    {tab === 'suggested' && <People key="s" empty="noSuggested" load={async () => await ok(sb.rpc('pp_suggested')) as Person[]} />}
    {tab === 'following' && <People key="f" empty="noFollowing" load={() => listPeople('following', uid())} />}
    {tab === 'videos' && <Videos />}</div>;
}
