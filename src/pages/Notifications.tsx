import { useEffect, useState } from 'react';
import { ChevronLeft, Heart, Mail, MessageCircle, UserPlus } from 'lucide-react';
import { errorKey, gone, live, loadBadges, ok, sb, uid, type Notice } from '../lib/api';
import { ago, useT, type Key } from '../lib/i18n';
import { useSettings } from '../lib/settings';
import { back, go } from '../lib/router';
import { Avatar, Empty, Failed, IconBtn, OwnerBadge, Spinner } from '../components/ui';

const ICON = { follow: UserPlus, like: Heart, comment: MessageCircle, reply: MessageCircle, message: Mail };
export function Notifications() {
  const t = useT(), { lang } = useSettings(), tick = live.use(), g = gone.use(), [list, setList] = useState<Notice[] | null>(null), [err, setErr] = useState<Key | null>(null);
  const load = () => {
    ok(sb.from('pp_notifications').select('id,type,post_id,read_at,created_at,actor:pp_profiles!actor_id(id,username,display_name,avatar_path)').eq('user_id', uid()).order('created_at', { ascending: false }).limit(60)).then(async r => {
      const rows = (r as unknown as Notice[]).filter(n => n.actor);
      setErr(null); setList(old => rows.map(n => (old?.some(o => o.id === n.id && !o.read_at) ? { ...n, read_at: null } : n))); // keep "new" marks while the page is open
      if (rows.some(n => !n.read_at)) { await sb.rpc('pp_mark_notifications'); void loadBadges(); }
    }, e => setErr(errorKey(e)));
  };
  useEffect(load, [tick]);
  const l = list?.filter(n => !g.users.has(n.actor.id));
  return <div className="page scroll"><header className="pagebar"><IconBtn icon={ChevronLeft} label={t('back')} onClick={back} /><h1>{t('notifications')}</h1></header>
    {!l ? (err ? <Failed error={err} retry={load} /> : <Spinner />) : !l.length ? <Empty title={t('noNotifications')} /> : l.map(n => { const I = ICON[n.type]; return (
      <button type="button" key={n.id} className={`note ${n.read_at ? '' : 'new'}`} onClick={() => go(n.type === 'message' ? '/inbox/' + n.actor.id : n.post_id ? '/post/' + n.post_id : '/user/' + n.actor.username)}><span className="note-a"><Avatar p={n.actor} size={46} /><i className={n.type}><I size={13} /></i></span><span><strong>{n.actor.username}</strong><OwnerBadge id={n.actor.id} /> {t(`n_${n.type}` as Key)}<small>{ago(n.created_at, lang)}</small></span></button>); })}</div>;
}
