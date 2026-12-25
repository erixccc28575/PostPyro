import { useEffect, useState } from 'react';
import { errorKey, ok, sb } from '../lib/api';
import { useT, type Key } from '../lib/i18n';
import { useSettings } from '../lib/settings';
import { Failed, Sheet, Spinner } from './ui';

export function RulesSheet({ onClose }: { onClose: () => void }) {
  const t = useT(), { lang } = useSettings(), [body, setBody] = useState<string | null>(null), [err, setErr] = useState<Key | null>(null);
  const load = () => { setErr(null); ok(sb.from('pp_rules').select('body').eq('lang', lang).single()).then(r => setBody(r.body as string), e => setErr(errorKey(e))); };
  useEffect(load, [lang]);
  return <Sheet title={t('rules')} onClose={onClose}><div className="rules">{err ? <Failed error={err} retry={load} /> : body === null ? <Spinner /> : body.split('\n').map((l, i) => (l && l === l.toUpperCase() ? <h3 key={i}>{l[0] + l.slice(1).toLowerCase()}</h3> : l && <p key={i}>{l}</p>))}</div></Sheet>;
}
