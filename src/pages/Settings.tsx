import { useEffect, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { deleteAccount, errorKey, fail, logout, me, ok, sb, session, unblockUser, uid, type Person, type Profile } from '../lib/api';
import { LANGS, useT, type Key, type Lang } from '../lib/i18n';
import { setSetting, useSettings, type Settings } from '../lib/settings';
import { muted } from '../components/VideoFeed';
import { back } from '../lib/router';
import { toast } from '../lib/toast';
import { HISTORY } from '../lib/history';
import { publicUrl } from '../lib/config';
import { Failed, IconBtn, PersonRow, Sheet, Spinner, Tabs } from '../components/ui';
import { RulesSheet } from '../components/Rules';
import { PasswordField } from './Auth';

const Section = ({ title, children }: { title: string; children: ReactNode }) => <section className="set"><h2>{title}</h2><div>{children}</div></section>;
const Row = ({ label, onClick, red, value }: { label: string; onClick: () => void; red?: boolean; value?: string }) => <button type="button" className={red ? 'red' : ''} onClick={onClick}><span>{label}</span>{value ? <small>{value}</small> : <ChevronRight size={18} />}</button>;
function Toggle({ k, label }: { k: 'introSound' | 'videoSound' | 'intro' | 'fireworks' | 'reduceMotion'; label: string }) {
  const s = useSettings();
  return <label className="toggle"><span>{label}</span><input type="checkbox" role="switch" checked={s[k]} onChange={e => { setSetting(k, e.target.checked as Settings[typeof k]); if (k === 'videoSound') muted.set(!e.target.checked); }} /></label>;
}
function Blocked({ onClose }: { onClose: () => void }) {
  const t = useT(), [l, setL] = useState<Person[] | null>(null), [err, setErr] = useState<Key | null>(null);
  const load = () => { setErr(null); ok(sb.from('pp_blocks').select('p:pp_profiles!blocked_id(id,username,display_name,avatar_path)').eq('blocker_id', uid())).then(r => setL((r as unknown as { p: Person | null }[]).flatMap(x => x.p ?? [])), e => setErr(errorKey(e))); };
  useEffect(load, []);
  return <Sheet title={t('blockedUsers')} onClose={onClose}>{err ? <Failed error={err} retry={load} /> : !l ? <Spinner /> : l.length ? l.map(p => <PersonRow key={p.id} p={p} onClick={() => { }}><button type="button" className="btn ghost small" onClick={() => { unblockUser(p.id).then(() => setL(x => x!.filter(y => y.id !== p.id)), fail); }}>{t('unblock')}</button></PersonRow>) : <p className="pad muted">{t('noBlocked')}</p>}</Sheet>;
}
function Password({ onClose }: { onClose: () => void }) {
  const t = useT(), [a, setA] = useState(''), [b, setB] = useState(''), [err, setErr] = useState<Key | null>(null), [busy, setBusy] = useState(false);
  const save = async () => { if (a.length < 8) return setErr('e_password'); if (a !== b) return setErr('e_match'); setBusy(true); const { error } = await sb.auth.updateUser({ password: a }); setBusy(false); if (error) return setErr(error.code === 'weak_password' || error.code === 'same_password' ? 'e_weak' : 'actionError'); toast(t('passwordChanged')); onClose(); };
  return <Sheet title={t('changePassword')} onClose={onClose}><form className="pad form" onSubmit={e => { e.preventDefault(); void save(); }}><PasswordField label={t('newPassword')} value={a} onChange={e => setA(e.target.value)} autoComplete="new-password" /><PasswordField label={t('confirmPassword')} value={b} onChange={e => setB(e.target.value)} autoComplete="new-password" />{err && <p className="error" role="alert">{t(err)}</p>}<button type="submit" className="btn solid big" disabled={busy}>{t('save')}</button></form></Sheet>;
}
function Remove({ onClose }: { onClose: () => void }) {
  const t = useT(), [v, setV] = useState(''), [busy, setBusy] = useState(false), name = me.get()!.username;
  return <Sheet title={t('deleteAccount')} onClose={onClose}><form className="pad form" onSubmit={e => { e.preventDefault(); setBusy(true); deleteAccount().catch(x => { fail(x); setBusy(false); }); }}><p>{t('deleteAccountText')}</p><label className="field"><span>{t('username')} (@{name})</span><input value={v} onChange={e => setV(e.target.value)} autoCapitalize="none" autoComplete="off" /></label><button type="submit" className="btn danger big" disabled={busy || v.trim().toLowerCase() !== name}>{t('deleteAccount')}</button></form></Sheet>;
}
function History({ onClose }: { onClose: () => void }) {
  const t = useT(), { lang } = useSettings(), i = LANGS.findIndex(l => l[0] === lang);
  return <Sheet title={t('history')} onClose={onClose}><div className="rules history">{HISTORY.map(h => <section key={h.version}><h3>{t('version')} {h.version}<small>{new Date(h.date + 'T12:00').toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' })}</small></h3><ul>{h.changes.map(c => <li key={c[2]}>{c[i]}</li>)}</ul></section>)}</div></Sheet>;
}
export function SettingsPage() {
  const t = useT(), s = useSettings(), my = me.use()!, [open, setOpen] = useState<'blocked' | 'password' | 'delete' | 'rules' | 'history' | null>(null), close = () => setOpen(null);
  const who = async (messages_from: Profile['messages_from']) => { me.set({ ...my, messages_from }); try { await ok(sb.from('pp_profiles').update({ messages_from }).eq('id', uid()).select('id')); } catch (e) { me.set(my); fail(e); } };
  return (
    <div className="page scroll narrow"><header className="pagebar"><IconBtn icon={ChevronLeft} label={t('back')} onClick={back} /><h1>{t('settings')}</h1></header>
      <Section title={t('appearance')}><Tabs label={t('appearance')} value={s.theme} onChange={v => setSetting('theme', v)} items={[['dark', t('dark')], ['light', t('light')]]} />
        <label className="toggle"><span>{t('language')}</span><select value={s.lang} onChange={e => setSetting('lang', e.target.value as Lang)}>{LANGS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label></Section>
      <Section title={t('soundAnim')}><Toggle k="videoSound" label={t('videoSound')} /><Toggle k="introSound" label={t('effectSounds')} /><Toggle k="intro" label={t('introAnim')} /><Toggle k="fireworks" label={t('fireworks')} /><Toggle k="reduceMotion" label={t('reduceMotion')} /></Section>
      <Section title={t('privacy')}><label className="toggle"><span>{t('whoMessages')}</span><select value={my.messages_from} onChange={e => void who(e.target.value as Profile['messages_from'])}>{(['everyone', 'following', 'nobody'] as const).map(k => <option key={k} value={k}>{t(`w_${k}`)}</option>)}</select></label><Row label={t('blockedUsers')} onClick={() => setOpen('blocked')} /><Row label={t('rules')} onClick={() => setOpen('rules')} /></Section>
      <Section title={t('account')}><div className="toggle"><span>{t('email')}</span><small>{session.get()?.user.email}</small></div><Row label={t('changePassword')} onClick={() => setOpen('password')} /><Row label={t('logout')} onClick={() => void logout()} /><Row red label={t('deleteAccount')} onClick={() => setOpen('delete')} /></Section>
      <Section title={t('about')}><a href={publicUrl().replace(/index\.html$/, '') + 'download.html'} target="_blank" rel="noreferrer"><span>{t('downloadApps')}</span><ChevronRight size={18} /></a><Row label={t('history')} onClick={() => setOpen('history')} /><div className="toggle"><span>{t('version')}</span><small>{__APP_VERSION__}</small></div></Section>
      {open === 'blocked' && <Blocked onClose={close} />}{open === 'password' && <Password onClose={close} />}{open === 'delete' && <Remove onClose={close} />}{open === 'rules' && <RulesSheet onClose={close} />}{open === 'history' && <History onClose={close} />}
    </div>
  );
}
