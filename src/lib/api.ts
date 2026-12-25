import { createClient, type Session } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { createStore } from './store';
import { toast } from './toast';
import { settings } from './settings';
import { translate } from './i18n';

const AUTH_KEY = 'postpyro-auth';
export const recovering = createStore(location.hash.includes('type=recovery'));
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storageKey: AUTH_KEY, flowType: 'implicit' } });
const BUCKET = 'pp-media';

export type Kind = 'video' | 'photo';
export const CATEGORIES = ['show', 'festival', 'newyear', 'competition', 'city', 'effects', 'behind', 'safety'] as const;
export type Category = (typeof CATEGORIES)[number];
export interface Media { path: string; poster?: string; w: number; h: number }
export interface Post {
  id: string; kind: Kind; caption: string; hashtags: string[]; category: Category; media: Media[];
  likes_count: number; comments_count: number; favorites_count: number; created_at: string;
  author_id: string; username: string; display_name: string; avatar_path: string | null;
  liked: boolean; favorited: boolean; following: boolean; rank: number;
}
export interface Profile {
  id: string; username: string; display_name: string; bio: string; avatar_path: string | null;
  messages_from: 'everyone' | 'following' | 'nobody'; role: 'user' | 'admin' | 'owner'; banned: boolean;
  followers_count: number; following_count: number; posts_count: number; likes_count: number;
}
export type Person = Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_path'>;
export interface Comment { id: string; post_id: string; author_id: string; parent_id: string | null; body: string; likes_count: number; created_at: string; author: Person; liked: boolean }
export interface Message { id: string; sender_id: string; recipient_id: string; body: string; post_id: string | null; has_post: boolean; created_at: string }
export interface Conversation { other_id: string; username: string; display_name: string; avatar_path: string | null; body: string; has_post: boolean; mine: boolean; created_at: string; unread: number }
export interface Notice { id: string; type: 'follow' | 'like' | 'comment' | 'reply' | 'message' | 'report'; post_id: string | null; read_at: string | null; created_at: string; actor: Person }
export type ReportTarget = 'post' | 'comment' | 'user' | 'message';

/** Unwraps a Supabase answer, turning its error value into an exception. */
export async function ok<T>(q: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> {
  const { data, error } = await q;
  if (error) throw error;
  return data as NonNullable<T>;
}
export function errorKey(e: unknown) {
  const m = String((e as { message?: string })?.message ?? e), code = (e as { code?: string })?.code;
  if (code === 'PGRST202' || code === 'PGRST205' || code === '42P01') return 'notSetUp' as const;
  if (m.includes('rate_limited')) return 'slowDown' as const;
  return 'actionError' as const;
}
export function fail(e: unknown) {
  console.error(e);
  toast(translate(settings.get().lang, errorKey(e)), 'error');
}

export const mediaUrl = (path: string) => sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

// ───────── session ─────────
export const session = createStore<Session | null | undefined>(undefined);
export const me = createStore<Profile | null | undefined>(undefined); // null = signed in without a profile
sb.auth.onAuthStateChange((ev, s) => {
  if (ev === 'PASSWORD_RECOVERY') recovering.set(true);
  if (s?.user.id !== session.get()?.user.id) me.set(undefined);
  session.set(s);
});
export const uid = () => session.get()!.user.id;

/** Owner and administrators, shown as a badge beside the name. */
export const staff = createStore<Record<string, 'owner' | 'admin'>>({});
export async function loadStaff() {
  const { data } = await sb.from('pp_profiles').select('id,role').in('role', ['owner', 'admin']);
  if (data) staff.set(Object.fromEntries(data.map(p => [p.id as string, p.role as 'owner' | 'admin'])));
}
/** Only decides what to show. The database checks every action again. */
export const isOwner = (p: Profile | null | undefined) => p?.role === 'owner';

export async function loadMe() {
  const { data, error } = await sb.from('pp_profiles').select('*').eq('id', uid()).maybeSingle();
  if (error) throw error;
  if (!data) {
    // First sign-in: finish the registration with the details given on the form.
    const m = session.get()!.user.user_metadata as { pp_username?: string; pp_birth_date?: string };
    if (m.pp_username && m.pp_birth_date) {
      const r = await sb.rpc('pp_create_profile', { p_username: m.pp_username, p_birth_date: m.pp_birth_date });
      if (!r.error) return loadMe();
    }
  }
  me.set(data as Profile | null);
}
export async function logout() {
  const { error } = await sb.auth.signOut({ scope: 'local' });
  // Without a connection the library keeps the session; remove it from this device regardless.
  if (error) localStorage.removeItem(AUTH_KEY);
  location.hash = '#/';
  location.reload();
}

// ───────── posts ─────────
export interface ListParams { scope: 'foryou' | 'following' | 'user' | 'liked' | 'favorites' | 'search'; kind?: Kind; user?: string; query?: string; tag?: string; category?: string }
export const posts = createStore<Record<string, Post>>({});
export const follows = createStore<Record<string, boolean>>({});
const patch = (id: string, f: (p: Post) => Post) => posts.set(m => (m[id] ? { ...m, [id]: f(m[id]) } : m));

function remember(list: Post[]) {
  posts.set(m => {
    const n = { ...m };
    // Keep the optimistic state of anything that is still being sent.
    for (const p of list) n[p.id] = busy.has('pp_likes' + p.id) || busy.has('pp_favorites' + p.id) ? { ...p, liked: m[p.id].liked, favorited: m[p.id].favorited } : p;
    return n;
  });
  follows.set(f => ({ ...f, ...Object.fromEntries(list.filter(p => !busy.has('f' + p.author_id)).map(p => [p.author_id, p.following])) }));
}
export async function listPosts(q: ListParams, after?: Post, limit = 10) {
  const list = await ok(sb.rpc('pp_posts_list', {
    p_scope: q.scope, p_kind: q.kind ?? null, p_user: q.user ?? null, p_query: q.query ?? null, p_tag: q.tag ?? null,
    p_category: q.category ?? null, p_rank: after?.rank ?? null, p_after: after?.id ?? null, p_limit: limit,
  })) as Post[];
  remember(list);
  return list;
}
export async function getPost(id: string) {
  const list = await ok(sb.rpc('pp_posts_list', { p_scope: 'search', p_id: id })) as Post[];
  remember(list);
  return list[0] as Post | undefined;
}

// Toggles are applied at once and sent one at a time per item, so quick double taps end in the right state.
const busy = new Map<string, boolean>();
async function sync(key: string, want: () => boolean, send: (on: boolean) => PromiseLike<{ error: unknown }>, undo: (server: boolean) => void) {
  if (busy.has(key)) return;
  let server = !want();
  busy.set(key, true);
  try {
    while (want() !== server) {
      const target = want();
      const { error } = await send(target);
      if (error && (error as { code?: string }).code !== '23505') { undo(server); fail(error); return; }
      server = target;
    }
  } finally { busy.delete(key); }
}
function togglePost(id: string, table: 'pp_likes' | 'pp_favorites', flag: 'liked' | 'favorited', count: 'likes_count' | 'favorites_count') {
  const set = (on: boolean) => patch(id, p => (p[flag] === on ? p : { ...p, [flag]: on, [count]: Math.max(0, p[count] + (on ? 1 : -1)) }));
  set(!posts.get()[id][flag]);
  return sync(table + id, () => posts.get()[id][flag],
    on => (on ? sb.from(table).insert({ post_id: id }) : sb.from(table).delete().eq('post_id', id).eq('user_id', uid())), set);
}
export const toggleLike = (id: string) => togglePost(id, 'pp_likes', 'liked', 'likes_count');
export const toggleFavorite = (id: string) => togglePost(id, 'pp_favorites', 'favorited', 'favorites_count');
export function toggleFollow(user: string) {
  const set = (on: boolean) => follows.set(f => ({ ...f, [user]: on }));
  set(!follows.get()[user]);
  return sync('f' + user, () => !!follows.get()[user],
    on => (on ? sb.from('pp_follows').insert({ followee_id: user }) : sb.from('pp_follows').delete().eq('followee_id', user).eq('follower_id', uid())), set);
}
export async function loadFollows(ids: string[]) {
  if (!ids.length) return;
  const rows = await ok(sb.from('pp_follows').select('followee_id').eq('follower_id', uid()).in('followee_id', ids));
  const on = new Set(rows.map(r => r.followee_id as string));
  follows.set(f => ({ ...f, ...Object.fromEntries(ids.map(i => [i, on.has(i)])) }));
}

/** Ids that must disappear from every open list. */
export const gone = createStore<{ posts: Set<string>; users: Set<string> }>({ posts: new Set(), users: new Set() });
const drop = (k: 'posts' | 'users', id: string) => gone.set(g => ({ ...g, [k]: new Set(g[k]).add(id) }));
export async function hidePost(id: string) { await ok(sb.from('pp_hidden').upsert({ post_id: id }, { ignoreDuplicates: true })); drop('posts', id); }
export async function deletePost(p: Post) {
  const rows = await ok(sb.from('pp_posts').delete().eq('id', p.id).select('id'));
  if (!rows.length) throw new Error('not deleted');
  drop('posts', p.id);
  await sb.storage.from(BUCKET).remove(p.media.flatMap(m => (m.poster ? [m.path, m.poster] : [m.path])));
}
export async function blockUser(id: string) {
  const { error } = await sb.from('pp_blocks').insert({ blocked_id: id });
  if (error && error.code !== '23505') throw error;
  follows.set(f => ({ ...f, [id]: false }));
  drop('users', id);
}
export async function unblockUser(id: string) {
  await ok(sb.from('pp_blocks').delete().eq('blocked_id', id).eq('blocker_id', uid()));
  gone.set(g => { const users = new Set(g.users); users.delete(id); return { ...g, users }; });
}
export async function setBanned(id: string, on: boolean) {
  await ok(sb.rpc('pp_admin_set_banned', { p_user: id, p_banned: on }));
  gone.set(g => { const users = new Set(g.users); if (on) users.add(id); else users.delete(id); return { ...g, users }; });
}
export async function report(target_type: ReportTarget, target_id: string, reason: string) {
  const { error } = await sb.from('pp_reports').insert({ target_type, target_id, reason });
  if (error && error.code !== '23505') throw error;
}

// ───────── comments ─────────
const PERSON = 'id,username,display_name,avatar_path';
export async function listComments(post: string) {
  const rows = await ok(sb.from('pp_comments').select(`*,author:pp_profiles!author_id(${PERSON})`).eq('post_id', post).order('created_at').limit(500)) as unknown as Comment[];
  const roots = rows.filter(r => r.author);
  const likes = roots.length ? await ok(sb.from('pp_comment_likes').select('comment_id,c:pp_comments!inner(post_id)').eq('c.post_id', post)) : [];
  const set = new Set(likes.map(l => l.comment_id as string));
  return roots.map(r => ({ ...r, liked: set.has(r.id) }));
}
export async function addComment(post_id: string, body: string, parent_id: string | null) {
  const c = await ok(sb.from('pp_comments').insert({ post_id, body, parent_id }).select(`*,author:pp_profiles!author_id(${PERSON})`).single()) as unknown as Comment;
  patch(post_id, p => ({ ...p, comments_count: p.comments_count + 1 }));
  return { ...c, liked: false };
}
export async function deleteComment(c: Comment, total: number) {
  await ok(sb.from('pp_comments').delete().eq('id', c.id));
  patch(c.post_id, p => ({ ...p, comments_count: Math.max(0, p.comments_count - total) }));
}
export const likeComment = (id: string, on: boolean) =>
  on ? sb.from('pp_comment_likes').insert({ comment_id: id }) : sb.from('pp_comment_likes').delete().eq('comment_id', id).eq('user_id', uid());

// ───────── media ─────────
async function putFile(blob: Blob, ext: string, type: string) {
  const path = `${uid()}/${crypto.randomUUID()}.${ext}`;
  await ok(sb.storage.from(BUCKET).upload(path, blob, { contentType: type, cacheControl: '31536000' }));
  return path;
}
/** Large upload with real progress. A dropped mobile connection is tried again with the same name. */
async function putVideo(blob: Blob, ext: string, type: string, progress: (f: number) => void) {
  const path = `${uid()}/${crypto.randomUUID()}.${ext}`;
  for (let i = 0; ; i++) {
    const { data } = await sb.auth.getSession(), token = data.session?.access_token; if (!token) throw new Error('signed out');
    const r = await new Promise<{ status: number; text: string }>(res => {
      const x = new XMLHttpRequest(); x.open('POST', `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`);
      for (const [k, v] of Object.entries({ authorization: `Bearer ${token}`, apikey: SUPABASE_KEY, 'content-type': type, 'cache-control': 'max-age=31536000', 'x-upsert': 'false' })) x.setRequestHeader(k, v);
      x.upload.onprogress = e => { if (e.lengthComputable) progress(e.loaded / e.total); };
      x.onload = () => res({ status: x.status, text: x.responseText }); x.onerror = x.onabort = () => res({ status: 0, text: '' });
      x.send(blob);
    });
    if (r.status >= 200 && r.status < 300) return path;
    if (i > 0 && /Duplicate|already exists/i.test(r.text)) return path; // the first try did arrive
    if (i === 3 || (r.status >= 400 && r.status < 500)) throw r.status ? new Error(`upload ${r.status} ${r.text}`) : new TypeError('Failed to fetch');
    await new Promise(z => setTimeout(z, 1500 * (i + 1)));
  }
}
function draw(src: CanvasImageSource, w: number, h: number, max: number, square = false): Promise<{ blob: Blob; w: number; h: number }> {
  const side = Math.min(w, h), sw = square ? side : w, sh = square ? side : h, k = Math.min(1, max / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); // transparent images get a white, not black, background
  x.drawImage(src, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob(b => (b ? res({ blob: b, w: c.width, h: c.height }) : rej(new Error('encode'))), 'image/jpeg', 0.86));
}
export async function readImage(file: Blob, max = 1920, square = false) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    return await draw(img, img.naturalWidth, img.naturalHeight, max, square);
  } finally { URL.revokeObjectURL(url); }
}
/** Reads size and a poster frame. Rejects when this device cannot decode the video. */
export async function readVideo(file: File) {
  const url = URL.createObjectURL(file), v = document.createElement('video');
  v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto';
  const wait = (ev: string) => new Promise<void>((res, rej) => {
    const t = setTimeout(() => rej(new Error('timeout')), 8000);
    v.addEventListener(ev, () => { clearTimeout(t); res(); }, { once: true });
    v.addEventListener('error', () => { clearTimeout(t); rej(new Error('decode')); }, { once: true });
  });
  try {
    const ready = wait('loadeddata'); v.src = url;
    v.play().then(() => v.pause(), () => { }); // iPhones load no picture before the video plays
    await ready; v.pause();
    const seek = wait('seeked'); v.currentTime = Math.min(1, (Number.isFinite(v.duration) ? v.duration : 2) / 2); await seek;
    if (!v.videoWidth) throw new Error('decode');
    const p = await draw(v, v.videoWidth, v.videoHeight, 960);
    return { poster: p.blob, w: v.videoWidth, h: v.videoHeight };
  } catch (e) {
    if ((e as Error).message !== 'timeout') throw e;
    const f = await (await import('./video')).grabFrame(file); if (!f) throw e;
    let pic = f.canvas;
    if (!pic) { const c = document.createElement('canvas'); c.width = f.w; c.height = f.h; c.getContext('2d')!.fillRect(0, 0, f.w, f.h); pic = c; }
    return { poster: (await draw(pic, f.w, f.h, 960)).blob, w: f.w, h: f.h };
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
export type Draft = { kind: 'photo'; photos: { blob: Blob; w: number; h: number }[] } | { kind: 'video'; file: File; poster: Blob; w: number; h: number };
export async function publish(d: Draft, caption: string, category: string, progress: (f: number) => void) {
  const media: Media[] = [];
  try {
    if (d.kind === 'video') {
      const webm = d.file.type === 'video/webm' || /\.webm$/i.test(d.file.name), mov = d.file.type === 'video/quicktime' || /\.mov$/i.test(d.file.name);
      const poster = await putFile(d.poster, 'jpg', 'image/jpeg'); progress(0.1);
      const m: Media = { path: '', poster, w: d.w, h: d.h }; media.push(m);
      m.path = await putVideo(d.file, webm ? 'webm' : mov ? 'mov' : 'mp4', webm ? 'video/webm' : mov ? 'video/quicktime' : 'video/mp4', f => progress(0.1 + f * 0.85));
    } else {
      for (const [i, p] of d.photos.entries()) { media.push({ path: await putFile(p.blob, 'jpg', 'image/jpeg'), w: p.w, h: p.h }); progress((i + 1) / (d.photos.length + 1)); }
    }
    const { id } = await ok(sb.from('pp_posts').insert({ kind: d.kind, caption, category, media }).select('id').single());
    progress(1);
    return id as string;
  } catch (e) {
    const orphans = media.flatMap(m => [m.path, m.poster]).filter((x): x is string => !!x);
    if (orphans.length) void sb.storage.from(BUCKET).remove(orphans);
    throw e;
  }
}
export async function saveProfile(f: { display_name: string; bio: string }, avatar?: Blob) {
  const old = me.get()!.avatar_path;
  const avatar_path = avatar ? await putFile(avatar, 'jpg', 'image/jpeg') : old;
  me.set(await ok(sb.from('pp_profiles').update({ ...f, avatar_path }).eq('id', uid()).select('*').single()) as Profile);
  if (avatar && old) void sb.storage.from(BUCKET).remove([old]);
}
export async function deleteAccount() {
  for (;;) {
    const files = await ok(sb.storage.from(BUCKET).list(uid(), { limit: 100 }));
    if (!files.length) break;
    const removed = await ok(sb.storage.from(BUCKET).remove(files.map(f => `${uid()}/${f.name}`)));
    if (!removed.length) throw new Error('storage');
  }
  await ok(sb.rpc('pp_delete_account'));
  await logout();
}

// ───────── badges + live updates ─────────
export const badges = createStore({ messages: 0, notifications: 0 });
export const live = createStore(0); // bumps whenever something new may have arrived
export async function loadBadges() {
  const { data } = await sb.rpc('pp_badges').single();
  if (data) badges.set(data as { messages: number; notifications: number });
}
export function startLive() {
  const bump = () => { live.set(n => n + 1); void loadBadges(); };
  void loadBadges(); void loadStaff();
  const ch = sb.channel('me-' + uid())
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pp_messages', filter: `recipient_id=eq.${uid()}` }, bump)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pp_notifications', filter: `user_id=eq.${uid()}` }, bump)
    .subscribe();
  // Fallback for networks that block web sockets.
  const t = setInterval(() => { if (!document.hidden) bump(); }, 15000);
  document.addEventListener('visibilitychange', bump);
  return () => { clearInterval(t); document.removeEventListener('visibilitychange', bump); void sb.removeChannel(ch); };
}

// ───────── people + messages ─────────
export async function listPeople(which: 'following' | 'followers', id: string): Promise<Person[]> {
  const [mine, other] = which === 'following' ? ['follower_id', 'followee_id'] : ['followee_id', 'follower_id'];
  const rows = await ok(sb.from('pp_follows').select(`created_at,p:pp_profiles!${other}(${PERSON})`).eq(mine, id).order('created_at', { ascending: false }).limit(200)) as unknown as { p: Person | null }[];
  return rows.map(r => r.p).filter((p): p is Person => !!p);
}
export async function sendMessage(recipient_id: string, body: string, post_id: string | null = null) {
  return await ok(sb.from('pp_messages').insert({ recipient_id, body, post_id }).select('*').single()) as Message;
}
export async function listMessages(other: string, before?: string) {
  let q = sb.from('pp_messages').select('*').or(`sender_id.eq.${other},recipient_id.eq.${other}`);
  if (before) q = q.lt('created_at', before);
  return (await ok(q.order('created_at', { ascending: false }).limit(40)) as Message[]).reverse();
}
