// Tries to break the database rules as an ordinary user. Needs tests/local/up.sh, gateway and seed.
import { createClient } from '@supabase/supabase-js'; import { execFileSync } from 'node:child_process';
const mk = async n => { const sb = createClient('http://127.0.0.1:24321', 'x', { auth: { persistSession: false } }); const { data, error } = await sb.auth.signInWithPassword({ email: n + '@test.example', password: 'heslo-' + n }); if (error) throw error; return { sb, id: data.user.id }; };
let bad = 0; const t = (name, pass, extra) => { if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', name, pass ? '' : JSON.stringify(extra)); };
const sql = q => execFileSync('psql', ['-h', '127.0.0.1', '-p', '25432', '-U', 'postgres', '-Atc', q], { env: { ...process.env, PGPASSWORD: 'postgres' } }).toString().trim();
const anon = createClient('http://127.0.0.1:24321', 'x', { auth: { persistSession: false } });
const [A, B, C] = await Promise.all(['pyrofan', 'nightsky', 'aurora'].map(mk)); let r;
for (const tb of ['pp_profiles', 'pp_posts', 'pp_messages', 'pp_private', 'pp_login_attempts']) { r = await anon.from(tb).select('*'); t('guest cannot read ' + tb, !!r.error || !r.data.length, r); }
r = await A.sb.from('pp_private').select('*'); t('birth dates unreadable', !!r.error, r);
r = await A.sb.from('pp_profiles').update({ role: 'admin' }).eq('id', A.id).select(); t('cannot make self admin', !!r.error, r);
r = await A.sb.from('pp_profiles').update({ bio: 'hacked' }).eq('id', B.id).select(); t('cannot edit others', !r.data?.length, r);
const bp = (await B.sb.from('pp_posts').select('*').eq('author_id', B.id).limit(1)).data[0];
r = await A.sb.from('pp_posts').delete().eq('id', bp.id).select(); t('cannot delete others posts', !r.data?.length, r);
r = await A.sb.from('pp_posts').insert({ kind: 'photo', author_id: B.id, media: bp.media }); t('cannot post as another user', !!r.error, r);
r = await A.sb.from('pp_posts').insert({ kind: 'photo', media: [{ path: B.id + '/x.jpg', w: 1, h: 1 }] }); t('cannot use others media', !!r.error, r);
r = await A.sb.from('pp_posts').update({ likes_count: 999 }).eq('id', bp.id); t('cannot fake counters', !!r.error, r);
r = await A.sb.from('pp_messages').insert({ sender_id: B.id, recipient_id: C.id, body: 'x' }); t('cannot send as another user', !!r.error, r);
r = await B.sb.from('pp_messages').insert({ recipient_id: C.id, body: 'tajné' }); t('message is sent', !r.error, r);
r = await A.sb.from('pp_messages').select('*').eq('body', 'tajné'); t('third party cannot read messages', r.data.length === 0, r);
r = await A.sb.rpc('pp_admin_reports'); t('reports are admin only', !!r.error, r);
r = await A.sb.rpc('pp_admin_set_banned', { p_user: B.id, p_banned: true }); t('ban is admin only', !!r.error, r);
r = await A.sb.rpc('pp_username_state', { p_username: 'NightSky' }); t('taken username is reported, any letter case', r.data === 'taken', r);
const dup = createClient('http://127.0.0.1:24321', 'x', { auth: { persistSession: false } }); await dup.auth.signUp({ email: `dup${Date.now()}@test.example`, password: 'heslo-dup1' }); r = await dup.rpc('pp_create_profile', { p_username: 'NIGHTSKY', p_birth_date: '1990-01-01' }); t('second account cannot take the same name', /username_taken/.test(r.error?.message), r);
r = await anon.rpc('pp_username_state', { p_username: 'volne_meno' }); t('guest can check a free username', r.data === 'free', r);
r = await A.sb.from('pp_banned_words').insert({ word: 'ahoj' }); t('words are admin only', !!r.error, r);
r = await A.sb.rpc('pp_notify', { target: B.id, actor: A.id, t: 'like', post: null, comment: null }); t('internal functions are closed', !!r.error, r);
r = await A.sb.from('pp_likes').insert({ post_id: bp.id }); const c1 = (await A.sb.from('pp_posts').select('likes_count').eq('id', bp.id).single()).data.likes_count; await A.sb.from('pp_likes').delete().eq('post_id', bp.id).eq('user_id', A.id); const c2 = (await A.sb.from('pp_posts').select('likes_count').eq('id', bp.id).single()).data.likes_count; t('like counter follows likes', c1 === bp.likes_count + 1 && c2 === bp.likes_count, [bp.likes_count, c1, c2]);
const words = { 'Ty KOKOT jeden': 'Ty *** jeden', 'do riti kúrva fix': 'do riti *** fix', 'what the fuck?': 'what the ***?', 'o kurwa mać': 'o *** mać', 'to je k0kot': 'to je ***', 'ses zmrd.': 'ses ***.', 'Pekný ohňostroj v Piešťanoch, picasso': 'Pekný ohňostroj v Piešťanoch, picasso', 'kokot kokot #kokotina': '*** *** #***', 'skurwysyn i pierdolić': '*** i ***', 'nejebem to': 'nejebem to' };
for (const [i, o] of Object.entries(words)) { r = await A.sb.from('pp_comments').insert({ post_id: bp.id, body: i }).select('id,body').single(); t('filter: ' + i, r.data?.body === o, r.data?.body ?? r.error); await A.sb.from('pp_comments').delete().eq('id', r.data?.id); }
r = await A.sb.rpc('pp_username_free', { p_username: 'kokot99' }); t('bad username refused', r.data === false, r);
r = await anon.rpc('pp_login_email', { p_username: 'nightsky', p_password: 'zle' }); t('wrong password reveals nothing', r.data === null, r);
r = await anon.rpc('pp_login_email', { p_username: 'nightsky', p_password: 'heslo-nightsky' }); t('username login works', r.data === 'nightsky@test.example', r);
for (let i = 0; i < 11; i++) r = await anon.rpc('pp_login_email', { p_username: 'iskra', p_password: 'zle' + i }); t('guessing is throttled', r.data === 'rate_limited', r);
const kid = createClient('http://127.0.0.1:24321', 'x', { auth: { persistSession: false } }); await kid.auth.signUp({ email: `kid${Date.now()}@test.example`, password: 'heslo-kid1' }); r = await kid.rpc('pp_create_profile', { p_username: 'kid1', p_birth_date: new Date(Date.now() - 15 * 365 * 864e5).toISOString().slice(0, 10) }); t('under 16 refused by the server', r.error?.message === 'too_young', r);
r = await kid.from('pp_posts').select('id'); t('account without profile sees nothing', !r.data?.length, r);
// blocking
await B.sb.from('pp_blocks').insert({ blocked_id: A.id });
r = await A.sb.from('pp_messages').insert({ recipient_id: B.id, body: 'hej' }); t('blocked user cannot write', !!r.error, r);
r = await A.sb.from('pp_posts').select('id').eq('author_id', B.id); t('blocked user cannot see posts', r.data.length === 0, r);
await B.sb.from('pp_blocks').delete().eq('blocked_id', A.id).eq('blocker_id', B.id);
await B.sb.from('pp_profiles').update({ messages_from: 'nobody' }).eq('id', B.id); r = await A.sb.from('pp_messages').insert({ recipient_id: B.id, body: 'hej' }); t('messages can be switched off', !!r.error, r); await B.sb.from('pp_profiles').update({ messages_from: 'everyone' }).eq('id', B.id);
// admin and ban
sql(`update pp_profiles set role='owner' where username='skyshow'`); const O = await mk('skyshow');
r = await A.sb.from('pp_reports').insert({ target_type: 'post', target_id: bp.id, reason: 'spam' }); t('report is accepted', !r.error, r);
r = await O.sb.rpc('pp_admin_reports'); t('owner without a code cannot read reports', !!r.error, r);
r = await A.sb.rpc('pp_admin_set_code', { p_code: 'cudzi-kod' }); t('others cannot set the code', !!r.error, r);
r = await O.sb.rpc('pp_admin_set_code', { p_code: '123' }); t('short code refused', !!r.error, r);
r = await O.sb.rpc('pp_admin_set_code', { p_code: 'tajny-kod' }); t('owner sets the code', !r.error, r);
r = await O.sb.rpc('pp_admin_reports'); t('owner sees reports', r.data?.length >= 1, r);
r = await O.sb.rpc('pp_admin_set_removed', { p_post: bp.id, p_removed: true }); r = await A.sb.from('pp_posts').select('id').eq('id', bp.id); t('removed post disappears', r.data.length === 0, r); await O.sb.rpc('pp_admin_set_removed', { p_post: bp.id, p_removed: false });
await O.sb.rpc('pp_admin_set_banned', { p_user: A.id, p_banned: true }); r = await A.sb.from('pp_comments').insert({ post_id: bp.id, body: 'x' }); t('banned user cannot write', !!r.error, r); await O.sb.rpc('pp_admin_set_banned', { p_user: A.id, p_banned: false });
// owner and administrators, who can only report
r = await A.sb.rpc('pp_admin_set_helper', { p_user: A.id, p_on: true }); t('cannot make self administrator', !!r.error, r);
r = await O.sb.rpc('pp_admin_set_helper', { p_user: B.id, p_on: true }); t('owner can name an administrator', !r.error && sql(`select role from pp_profiles where id='${B.id}'`) === 'admin', r);
r = await O.sb.rpc('pp_admin_set_helper', { p_user: O.id, p_on: false }); t('owner cannot lose the role by mistake', !!r.error, r);
r = await B.sb.rpc('pp_admin_reports'); t('administrator cannot read reports', !!r.error, r);
r = await B.sb.rpc('pp_admin_set_banned', { p_user: A.id, p_banned: true }); t('administrator cannot ban', !!r.error, r);
r = await B.sb.rpc('pp_admin_set_helper', { p_user: A.id, p_on: true }); t('administrator cannot name others', !!r.error, r);
const cp = (await B.sb.from('pp_posts').select('id').eq('author_id', C.id).limit(1)).data[0].id;
r = await B.sb.from('pp_posts').delete().eq('id', cp).select('id'); t('administrator cannot delete posts', !r.data?.length, r);
const told = async () => (await O.sb.from('pp_notifications').select('actor_id,post_id').eq('type', 'report')).data;
t('report of an ordinary user does not notify', (await told()).length === 0);
r = await B.sb.from('pp_reports').insert({ target_type: 'post', target_id: cp, reason: 'dangerous' }); let n = await told(); t('report of an administrator notifies the owner', !r.error && n.length === 1 && n[0].actor_id === B.id && n[0].post_id === cp, [r, n]);
r = await B.sb.from('pp_reports').insert({ target_type: 'user', target_id: C.id, reason: 'spam' }); n = await told(); t('so does a report of a person', !r.error && n.length === 2, [r, n]);
r = await O.sb.rpc('pp_admin_reports'); t('administrator reports come first', r.data?.[0].reporter_role === 'admin' && r.data[1].reporter_role === 'admin', r);
r = await A.sb.from('pp_profiles').update({ role: 'owner' }).eq('id', A.id).select(); t('cannot make self owner', !!r.error, r);
r = await O.sb.rpc('pp_admin_set_banned', { p_user: B.id, p_banned: true }); t('owner can ban an administrator', !r.error, r);
r = await O.sb.rpc('pp_admin_set_banned', { p_user: B.id, p_banned: false }); t('owner can remove a ban', !r.error, r);
const ap = (await A.sb.from('pp_posts').insert({ kind: 'photo', media: [{ path: A.id + '/own.jpg', w: 1, h: 1 }] }).select('id').single()).data.id;
r = await C.sb.from('pp_posts').delete().eq('id', ap).select('id'); t('ordinary user still cannot delete others posts', !r.data?.length, r);
r = await O.sb.from('pp_posts').delete().eq('id', ap).select('id'); t('owner can delete any post', r.data?.length === 1, r);
// code of the admin page
for (const tb of ['pp_admin_code', 'pp_admin_unlocks']) { r = await O.sb.from(tb).select('*'); t('nobody can read ' + tb, !!r.error || !r.data.length, r); }
const O2 = await mk('skyshow'); r = await O2.sb.rpc('pp_admin_reports'); t('another sign-in of the owner needs the code', !!r.error, r);
r = await O2.sb.from('pp_banned_words').select('*'); t('words need the code', !r.data?.length, r);
r = await O2.sb.from('pp_rules').update({ body: 'x' }).eq('lang', 'sk').select(); t('rules need the code', !r.data?.length, r);
r = await O2.sb.rpc('pp_admin_set_helper', { p_user: A.id, p_on: true }); t('naming administrators needs the code', !!r.error, r);
r = await O2.sb.rpc('pp_admin_set_code', { p_code: 'iny-kod-1' }); t('the code cannot be replaced without knowing it', !!r.error, r);
r = await A.sb.rpc('pp_admin_unlock', { p_code: 'tajny-kod' }); t('right code does not help another account', !!r.error, r);
r = await O2.sb.rpc('pp_admin_unlock', { p_code: 'zly' }); t('wrong code is refused', r.data === 'wrong', r);
r = await O2.sb.rpc('pp_admin_unlock', { p_code: 'tajny-kod' }); r = r.data === 'ok' ? await O2.sb.rpc('pp_admin_reports') : r; t('right code opens it', !r.error && r.data?.length >= 1, r);
await O2.sb.rpc('pp_admin_lock'); r = await O2.sb.rpc('pp_admin_reports'); t('locking closes it', !!r.error, r);
for (let i = 0; i < 5; i++) r = await O2.sb.rpc('pp_admin_unlock', { p_code: 'zly' + i }); t('five wrong codes close it', r.data === 'wait', r);
r = await O2.sb.rpc('pp_admin_unlock', { p_code: 'tajny-kod' }); t('even the right code has to wait', r.data === 'wait', r);
sql('delete from pp_admin_code'); r = await O.sb.rpc('pp_admin_reports'); t('nothing is open without a code', !!r.error, r);
// paging returns every post exactly once
const seen = []; let last; for (;;) { r = await A.sb.rpc('pp_posts_list', { p_scope: 'foryou', p_kind: 'photo', p_limit: 7, p_rank: last?.rank ?? null, p_after: last?.id ?? null }); if (!r.data?.length) break; seen.push(...r.data.map(x => x.id)); last = r.data.at(-1); }
const total = +sql(`select count(*) from pp_posts where kind='photo' and not removed`); t('paging is complete, no duplicates', seen.length === total && new Set(seen).size === total, [seen.length, total]);
// account deletion
const D = createClient('http://127.0.0.1:24321', 'x', { auth: { persistSession: false } }), dn = 'del' + Date.now() % 1e6; const did = (await D.auth.signUp({ email: dn + '@test.example', password: 'heslo-del1' })).data.user.id; await D.rpc('pp_create_profile', { p_username: dn, p_birth_date: '1990-01-01' });
await D.from('pp_likes').insert({ post_id: bp.id }); await D.from('pp_comments').insert({ post_id: bp.id, body: 'ahoj' }); await D.from('pp_follows').insert({ followee_id: B.id }); await D.from('pp_messages').insert({ recipient_id: B.id, body: 'ahoj' });
const own = (await D.from('pp_posts').insert({ kind: 'photo', media: [{ path: did + '/a.jpg', w: 1, h: 1 }] }).select('id').single()).data.id; await A.sb.from('pp_likes').insert({ post_id: own }); await A.sb.from('pp_comments').insert({ post_id: own, body: 'pekné' });
r = await D.rpc('pp_delete_account'); t('account can be deleted', !r.error && sql(`select count(*) from auth.users where id='${did}'`) === '0', r);
t('counters are right after deletion', sql(`select count(*) from pp_posts p where likes_count<>(select count(*) from pp_likes where post_id=p.id) or comments_count<>(select count(*) from pp_comments where post_id=p.id)`) === '0' && sql(`select count(*) from pp_profiles p where followers_count<>(select count(*) from pp_follows where followee_id=p.id) or posts_count<>(select count(*) from pp_posts where author_id=p.id and not removed) or likes_count<>(select coalesce(sum(likes_count),0) from pp_posts where author_id=p.id)`) === '0', sql('select username,followers_count,posts_count,likes_count from pp_profiles'));
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
