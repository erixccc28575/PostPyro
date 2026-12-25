import { useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { ChevronLeft, Eye, EyeOff } from 'lucide-react';
import { errorKey, loadMe, logout, recovering, sb, session } from '../lib/api';
import { LANGS, useT, type Key, type Lang } from '../lib/i18n';
import { setSetting, useSettings } from '../lib/settings';
import { publicUrl } from '../lib/config';
import { toast } from '../lib/toast';
import { IconBtn, Logo } from '../components/ui';
import { Fireworks } from '../components/Fireworks';
import { RulesSheet } from '../components/Rules';

function Field({ label, hint, ...p }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return <label className="field"><span>{label}</span><input {...p} />{hint && <small>{hint}</small>}</label>;
}
export function PasswordField({ label, ...p }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  const t = useT(), [show, setShow] = useState(false);
  return <div className="field"><label><span>{label}</span><input {...p} type={show ? 'text' : 'password'} maxLength={72} /></label><IconBtn icon={show ? EyeOff : Eye} size={20} label={t(show ? 'hidePassword' : 'showPassword')} onClick={() => setShow(!show)} /></div>;
}
const usernameOk = (u: string) => /^[a-z0-9_.]{3,20}$/i.test(u);
const maxBirth = () => { const d = new Date(); d.setFullYear(d.getFullYear() - 16); return d.toISOString().slice(0, 10); };
function authError(e: unknown): Key {
  const x = e as { name?: string; status?: number; code?: string; message?: string };
  if (x.name === 'AuthRetryableFetchError' || x.message?.includes('Failed to fetch') || !navigator.onLine) return 'e_network';
  if (x.status === 429) return 'e_limit';
  if (x.code === 'email_not_confirmed') return 'e_confirm';
  if (x.code === 'invalid_credentials') return 'e_login';
  if (x.code === 'user_already_exists' || x.code === 'email_exists') return 'e_emailTaken';
  if (x.code === 'weak_password' || x.code === 'same_password') return 'e_weak';
  if (x.code === 'email_address_invalid' || x.code === 'validation_failed') return 'e_email';
  return errorKey(e);
}

export function Auth() {
  const t = useT(), { lang } = useSettings(), [view, setView] = useState<'welcome' | 'login' | 'register' | 'forgot' | 'sent' | 'confirm'>('welcome');
  return (
    <div className="auth">
      <Fireworks />
      <header>{view !== 'welcome' ? <IconBtn icon={ChevronLeft} label={t('back')} onClick={() => setView(view === 'forgot' ? 'login' : 'welcome')} /> : <span />}
        <select aria-label={t('language')} value={lang} onChange={e => setSetting('lang', e.target.value as Lang)}>{LANGS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></header>
      {view === 'welcome' && <div className="welcome"><Logo size={44} /><h1>{t('welcome')}</h1><p>{t('welcomeSub')}</p><button type="button" className="btn solid big" onClick={() => setView('register')}>{t('register')}</button><button type="button" className="btn ghost big" onClick={() => setView('login')}>{t('login')}</button></div>}
      {view === 'login' && <Login onForgot={() => setView('forgot')} onRegister={() => setView('register')} />}
      {view === 'register' && <Register onConfirm={() => setView('confirm')} onLogin={() => setView('login')} />}
      {view === 'forgot' && <Forgot onSent={() => setView('sent')} />}
      {(view === 'sent' || view === 'confirm') && <Card title={t(view === 'sent' ? 'forgotTitle' : 'register')}><p>{t(view === 'sent' ? 'linkSent' : 'checkEmail')}</p><button type="button" className="btn solid big" onClick={() => setView('login')}>{t('login')}</button></Card>}
    </div>
  );
}
const Card = ({ title, children }: { title: string; children: ReactNode }) => <div className="card"><h1>{title}</h1>{children}</div>;

/** Form with one error line and a button that locks while sending. */
function AuthForm({ title, action, run, children, foot }: { title: string; action: string; run: () => Promise<Key | void>; children: ReactNode; foot?: ReactNode }) {
  const t = useT(), [err, setErr] = useState<Key | null>(null), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return; setErr(null); setBusy(true);
    try { setErr((await run()) ?? null); } catch (x) { console.error(x); setErr(authError(x)); } finally { setBusy(false); }
  };
  return <Card title={title}><form onSubmit={e => void submit(e)} noValidate>{children}{err && <p className="error" role="alert">{t(err)}</p>}<button type="submit" className="btn solid big" disabled={busy}>{action}</button></form>{foot}</Card>;
}

function Login({ onForgot, onRegister }: { onForgot: () => void; onRegister: () => void }) {
  const t = useT(), [id, setId] = useState(''), [pw, setPw] = useState('');
  const run = async (): Promise<Key | void> => {
    let email = id.trim(); if (!email || !pw) return 'e_login';
    if (!email.includes('@')) {
      const r = await sb.rpc('pp_login_email', { p_username: email, p_password: pw });
      if (r.error) throw r.error;
      if (r.data === 'rate_limited') return 'e_limit';
      if (!r.data) return 'e_login';
      email = r.data;
    }
    const { error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error;
  };
  return <AuthForm title={t('login')} action={t('login')} run={run} foot={<div className="foot"><button type="button" className="link" onClick={onForgot}>{t('forgot')}</button><button type="button" className="link" onClick={onRegister}>{t('register')}</button></div>}>
    <Field label={t('userOrEmail')} value={id} onChange={e => setId(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} />
    <PasswordField label={t('password')} value={pw} onChange={e => setPw(e.target.value)} autoComplete="current-password" /></AuthForm>;
}

function RulesCheck({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  const t = useT(), [open, setOpen] = useState(false);
  return <div className="rules-check"><label><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} /><span>{t('acceptRules')}</span></label><button type="button" className="link" onClick={() => setOpen(true)}>{t('rules')}</button>{open && <RulesSheet onClose={() => setOpen(false)} />}</div>;
}
async function checkUsername(u: string): Promise<Key | null> {
  if (!usernameOk(u)) return 'e_username';
  const { data, error } = await sb.rpc('pp_username_state', { p_username: u }); if (error) throw error;
  return data === 'free' ? null : data === 'taken' ? 'e_taken' : data === 'invalid' ? 'e_username' : 'e_nameBad';
}
/** Says while typing whether the name can be used. */
function UsernameField({ value, onChange }: { value: string; onChange: (e: { target: { value: string } }) => void }) {
  const t = useT(), name = value.trim(), [res, setRes] = useState<{ name: string; bad: Key | null } | null>(null);
  useEffect(() => {
    if (name.length < 3) return;
    let live = true; const i = setTimeout(() => { checkUsername(name).then(bad => live && setRes({ name, bad }), console.error); }, 400);
    return () => { live = false; clearTimeout(i); };
  }, [name]);
  const now = res?.name === name ? res : null;
  return <div className="field"><Field label={t('username')} value={value} onChange={onChange} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={20} aria-invalid={!!now?.bad} />
    <small role="status" className={now ? (now.bad ? 'name-bad' : 'name-ok') : ''}>{now ? t(now.bad ?? 'nameFree') : ''}</small></div>;
}
function Register({ onConfirm, onLogin }: { onConfirm: () => void; onLogin: () => void }) {
  const t = useT(), [f, setF] = useState({ user: '', email: '', pw: '', pw2: '', birth: '' }), [rules, setRules] = useState(false);
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const run = async (): Promise<Key | void> => {
    const user = f.user.trim(), email = f.email.trim();
    if (!usernameOk(user)) return 'e_username';
    if (!/^\S+@\S+\.\S+$/.test(email)) return 'e_email';
    if (f.pw.length < 8) return 'e_password';
    if (f.pw !== f.pw2) return 'e_match';
    if (!f.birth || f.birth > maxBirth()) return 'e_young';
    if (!rules) return 'e_rules';
    const bad = await checkUsername(user); if (bad) return bad;
    const { data, error } = await sb.auth.signUp({ email, password: f.pw, options: { emailRedirectTo: publicUrl(), data: { pp_username: user, pp_birth_date: f.birth } } });
    if (error) throw error;
    if (!data.session) onConfirm();
  };
  return <AuthForm title={t('register')} action={t('register')} run={run} foot={<div className="foot"><button type="button" className="link" onClick={onLogin}>{t('login')}</button></div>}>
    <UsernameField value={f.user} onChange={on('user')} />
    <Field label={t('email')} type="email" value={f.email} onChange={on('email')} autoComplete="email" />
    <PasswordField label={t('password')} value={f.pw} onChange={on('pw')} autoComplete="new-password" />
    <PasswordField label={t('confirmPassword')} value={f.pw2} onChange={on('pw2')} autoComplete="new-password" />
    <Field label={t('birthDate')} hint={t('birthHint')} type="date" value={f.birth} onChange={on('birth')} autoComplete="bday" min="1900-01-01" />
    <RulesCheck on={rules} set={setRules} /></AuthForm>;
}
function Forgot({ onSent }: { onSent: () => void }) {
  const t = useT(), [email, setEmail] = useState('');
  return <AuthForm title={t('forgotTitle')} action={t('sendLink')} run={async () => { if (!/^\S+@\S+\.\S+$/.test(email.trim())) return 'e_email'; const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: publicUrl() }); if (error) throw error; onSent(); }}>
    <p>{t('forgotText')}</p><Field label={t('email')} type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></AuthForm>;
}
export function NewPassword() {
  const t = useT(), [a, setA] = useState(''), [b, setB] = useState('');
  return <div className="auth"><AuthForm title={t('forgotTitle')} action={t('save')} run={async () => { if (a.length < 8) return 'e_password'; if (a !== b) return 'e_match'; const { error } = await sb.auth.updateUser({ password: a }); if (error) throw error; toast(t('passwordChanged')); recovering.set(false); }}>
    <PasswordField label={t('newPassword')} value={a} onChange={e => setA(e.target.value)} autoComplete="new-password" /><PasswordField label={t('confirmPassword')} value={b} onChange={e => setB(e.target.value)} autoComplete="new-password" /></AuthForm></div>;
}
/** Shown when the account has no profile yet: older accounts, or a username taken in the meantime. */
export function FinishProfile() {
  const t = useT(), m = session.get()?.user, [user, setUser] = useState((m?.user_metadata.pp_username ?? m?.user_metadata.name ?? '') as string), [birth, setBirth] = useState((m?.user_metadata.pp_birth_date ?? '') as string), [rules, setRules] = useState(false);
  const run = async (): Promise<Key | void> => {
    if (!birth || birth > maxBirth()) return 'e_young';
    if (!rules) return 'e_rules';
    const bad = await checkUsername(user.trim()); if (bad) return bad;
    const { error } = await sb.rpc('pp_create_profile', { p_username: user.trim(), p_birth_date: birth });
    if (error) { if (error.message.includes('too_young')) return 'e_young'; if (error.message.includes('username')) return 'e_taken'; throw error; }
    await loadMe();
  };
  return <div className="auth"><AuthForm title={t('finishTitle')} action={t('continue')} run={run} foot={<div className="foot"><button type="button" className="link" onClick={() => void logout()}>{t('logout')}</button></div>}>
    <UsernameField value={user} onChange={e => setUser(e.target.value)} /><Field label={t('birthDate')} hint={t('birthHint')} type="date" value={birth} onChange={e => setBirth(e.target.value)} /><RulesCheck on={rules} set={setRules} /></AuthForm></div>;
}
