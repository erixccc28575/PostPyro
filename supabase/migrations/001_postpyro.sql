-- PostPyro backend. Run once in Supabase: SQL Editor -> paste -> Run.
-- Every object is prefixed with pp_, so tables of the previous app
-- (posts, reactions, ratings) and existing accounts are left untouched.

begin;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ───────────────────────── tables ─────────────────────────

create table public.pp_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  bio text not null default '' check (char_length(bio) <= 200),
  avatar_path text,
  messages_from text not null default 'everyone' check (messages_from in ('everyone','following','nobody')),
  role text not null default 'user' check (role in ('user','admin')),
  banned boolean not null default false,
  followers_count int not null default 0,
  following_count int not null default 0,
  posts_count int not null default 0,
  likes_count int not null default 0,
  created_at timestamptz not null default now()
);

-- Birth date is private: readable by nobody through the API.
create table public.pp_private (
  id uuid primary key references public.pp_profiles(id) on delete cascade,
  birth_date date not null,
  rules_accepted_at timestamptz not null default now()
);

create table public.pp_follows (
  follower_id uuid not null default auth.uid() references public.pp_profiles(id) on delete cascade,
  followee_id uuid not null references public.pp_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index on public.pp_follows (followee_id);

create table public.pp_blocks (
  blocker_id uuid not null default auth.uid() references public.pp_profiles(id) on delete cascade,
  blocked_id uuid not null references public.pp_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index on public.pp_blocks (blocked_id);

create table public.pp_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.pp_profiles(id) on delete cascade,
  kind text not null check (kind in ('video','photo')),
  caption text not null default '' check (char_length(caption) <= 1000),
  hashtags text[] not null default '{}',
  category text not null default 'show' check (category in ('show','festival','newyear','competition','city','effects','behind','safety')),
  media jsonb not null,
  removed boolean not null default false,
  likes_count int not null default 0,
  comments_count int not null default 0,
  favorites_count int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.pp_posts (kind, created_at desc, id desc);
create index on public.pp_posts (author_id, created_at desc);
create index on public.pp_posts using gin (hashtags);

create table public.pp_likes (
  user_id uuid not null default auth.uid() references public.pp_profiles(id) on delete cascade,
  post_id uuid not null references public.pp_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index on public.pp_likes (post_id);

create table public.pp_favorites (
  user_id uuid not null default auth.uid() references public.pp_profiles(id) on delete cascade,
  post_id uuid not null references public.pp_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index on public.pp_favorites (post_id);

create table public.pp_hidden (
  user_id uuid not null default auth.uid() references public.pp_profiles(id) on delete cascade,
  post_id uuid not null references public.pp_posts(id) on delete cascade,
  primary key (user_id, post_id)
);
create index on public.pp_hidden (post_id);

create table public.pp_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.pp_posts(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.pp_profiles(id) on delete cascade,
  parent_id uuid references public.pp_comments(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  likes_count int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.pp_comments (post_id, created_at);
create index on public.pp_comments (parent_id);
create index on public.pp_comments (author_id, created_at desc);

create table public.pp_comment_likes (
  user_id uuid not null default auth.uid() references public.pp_profiles(id) on delete cascade,
  comment_id uuid not null references public.pp_comments(id) on delete cascade,
  primary key (user_id, comment_id)
);
create index on public.pp_comment_likes (comment_id);

create table public.pp_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null default auth.uid() references public.pp_profiles(id) on delete cascade,
  recipient_id uuid not null references public.pp_profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  post_id uuid references public.pp_posts(id) on delete set null,
  has_post boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index on public.pp_messages (sender_id, recipient_id, created_at desc);
create index on public.pp_messages (recipient_id, sender_id, created_at desc);
create index on public.pp_messages (post_id);

create table public.pp_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.pp_profiles(id) on delete cascade,
  actor_id uuid not null references public.pp_profiles(id) on delete cascade,
  type text not null check (type in ('follow','like','comment','reply','message')),
  post_id uuid references public.pp_posts(id) on delete cascade,
  comment_id uuid references public.pp_comments(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.pp_notifications (user_id, created_at desc);
create index on public.pp_notifications (post_id);
create index on public.pp_notifications (comment_id);
create index on public.pp_notifications (actor_id);

create table public.pp_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.pp_profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post','comment','user','message')),
  target_id uuid not null,
  reason text not null check (reason in ('spam','abuse','dangerous','sales','illegal','other')),
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

create table public.pp_banned_words (
  word text primary key check (word ~ '^[a-z]{3,30}$'),
  whole_word boolean not null default false
);

create table public.pp_rules (
  lang text primary key check (lang in ('sk','cs','en','pl')),
  body text not null,
  updated_at timestamptz not null default now()
);

create table public.pp_login_attempts (
  username text not null,
  at timestamptz not null default now()
);
create index on public.pp_login_attempts (username, at);

-- ───────────────────────── helpers ─────────────────────────

create function public.pp_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pp_profiles where id = auth.uid() and not banned)
$$;

create function public.pp_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pp_profiles where id = auth.uid() and role = 'admin' and not banned)
$$;

-- True when either side has blocked the other.
create function public.pp_blocked(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pp_blocks
    where (blocker_id = auth.uid() and blocked_id = other)
       or (blocker_id = other and blocked_id = auth.uid()))
$$;

create function public.pp_is_banned(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select banned from public.pp_profiles where id = other), true)
$$;

create function public.pp_can_message(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.pp_active() and not public.pp_blocked(other) and exists (
    select 1 from public.pp_profiles p where p.id = other and not p.banned and (
      p.messages_from = 'everyone'
      or (p.messages_from = 'following' and exists (
        select 1 from public.pp_follows f where f.follower_id = other and f.followee_id = auth.uid()))))
$$;

-- Length-preserving normalisation: lower case, no diacritics, common digit swaps.
create function public.pp_norm(t text) returns text
language sql immutable set search_path = '' as $$
  select translate(lower(t),
    'áäąàâčćçďéěęèëíìîľĺłňńñóôöőòŕřśšťúůüűùýžźż013457$',
    'aaaaacccdeeeeeiiilllnnnooooorrsstuuuuuyzzzoieasts')
$$;

create function public.pp_has_banned(t text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pp_banned_words w
    where public.pp_norm(t) ~ ('(^|[^a-z])' || w.word || case when w.whole_word then '([^a-z]|$)' else '' end))
$$;

-- Replaces every banned word with ***.
create function public.pp_clean(t text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare w record; n text; pat text; s int; e int; g int;
begin
  if t is null or t = '' then return t; end if;
  n := public.pp_norm(t);
  if length(n) <> length(t) then n := lower(t); end if;
  for w in select word, whole_word from public.pp_banned_words loop
    if position(w.word in n) = 0 then continue; end if;
    pat := '(^|[^a-z])(' || w.word || case when w.whole_word then ')(?![a-z])' else '[a-z]*)' end;
    g := 0;
    loop
      s := regexp_instr(n, pat, 1, 1, 0, '', 2);
      exit when s = 0 or g > 300;
      e := regexp_instr(n, pat, 1, 1, 1, '', 2);
      t := overlay(t placing '***' from s for e - s);
      n := overlay(n placing '***' from s for e - s);
      g := g + 1;
    end loop;
  end loop;
  return t;
end $$;

-- ───────────────────────── triggers ─────────────────────────

create function public.pp_profile_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.display_name := public.pp_clean(btrim(new.display_name));
  new.bio := public.pp_clean(btrim(new.bio));
  if tg_op = 'INSERT' and public.pp_has_banned(new.username) then
    raise exception 'username_not_allowed';
  end if;
  if new.avatar_path is not null and split_part(new.avatar_path, '/', 1) <> new.id::text then
    raise exception 'bad_media_path';
  end if;
  return new;
end $$;
create trigger pp_profile_guard before insert or update of display_name, bio, avatar_path, username
  on public.pp_profiles for each row execute function public.pp_profile_guard();

create function public.pp_post_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m jsonb; n int;
begin
  if jsonb_typeof(new.media) <> 'array' then raise exception 'bad_media'; end if;
  n := jsonb_array_length(new.media);
  if n < 1 or n > 10 or (new.kind = 'video' and n <> 1) then raise exception 'bad_media'; end if;
  for m in select * from jsonb_array_elements(new.media) loop
    if split_part(coalesce(m->>'path',''), '/', 1) <> new.author_id::text
      or (m->>'poster' is not null and split_part(m->>'poster', '/', 1) <> new.author_id::text)
      or jsonb_typeof(m->'w') is distinct from 'number' or jsonb_typeof(m->'h') is distinct from 'number'
      or (m->>'w')::numeric not between 1 and 20000 or (m->>'h')::numeric not between 1 and 20000 then
      raise exception 'bad_media_path';
    end if;
  end loop;
  if (select count(*) from public.pp_posts where author_id = new.author_id and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited';
  end if;
  new.caption := public.pp_clean(btrim(new.caption));
  new.hashtags := coalesce((select array_agg(distinct lower(x[1])) from regexp_matches(new.caption, '#([[:alnum:]_]{2,40})', 'g') x), '{}');
  return new;
end $$;
create trigger pp_post_guard before insert on public.pp_posts for each row execute function public.pp_post_guard();

create function public.pp_comment_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p record;
begin
  if (select count(*) from public.pp_comments where author_id = new.author_id and created_at > now() - interval '1 minute') >= 15 then
    raise exception 'rate_limited';
  end if;
  if new.parent_id is not null then
    select post_id, parent_id into p from public.pp_comments where id = new.parent_id;
    if p.post_id is distinct from new.post_id or p.parent_id is not null then raise exception 'bad_parent'; end if;
  end if;
  new.body := public.pp_clean(btrim(new.body));
  return new;
end $$;
create trigger pp_comment_guard before insert on public.pp_comments for each row execute function public.pp_comment_guard();

create function public.pp_message_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.pp_messages where sender_id = new.sender_id and created_at > now() - interval '1 minute') >= 40 then
    raise exception 'rate_limited';
  end if;
  new.body := public.pp_clean(btrim(new.body));
  new.has_post := new.post_id is not null;
  if new.body = '' and new.post_id is null then raise exception 'empty_message'; end if;
  return new;
end $$;
create trigger pp_message_guard before insert on public.pp_messages for each row execute function public.pp_message_guard();

create function public.pp_notify(target uuid, actor uuid, t text, post uuid, comment uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if target is null or target = actor then return; end if;
  -- Toggling a like or a follow, or a burst of messages, must not spam.
  if t in ('like','follow','message') and exists (select 1 from public.pp_notifications n
    where n.user_id = target and n.actor_id = actor and n.type = t
      and n.post_id is not distinct from post and n.comment_id is not distinct from comment
      and (n.read_at is null or (t <> 'message' and n.created_at > now() - interval '1 day'))) then return; end if;
  insert into public.pp_notifications (user_id, actor_id, type, post_id, comment_id) values (target, actor, t, post, comment);
end $$;

create function public.pp_on_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.pp_profiles set following_count = following_count + 1 where id = new.follower_id;
    update public.pp_profiles set followers_count = followers_count + 1 where id = new.followee_id;
    perform public.pp_notify(new.followee_id, new.follower_id, 'follow', null, null);
  else
    update public.pp_profiles set following_count = greatest(0, following_count - 1) where id = old.follower_id;
    update public.pp_profiles set followers_count = greatest(0, followers_count - 1) where id = old.followee_id;
  end if;
  return null;
end $$;
create trigger pp_on_follow after insert or delete on public.pp_follows for each row execute function public.pp_on_follow();

create function public.pp_on_like() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  if tg_op = 'INSERT' then
    update public.pp_posts set likes_count = likes_count + 1 where id = new.post_id returning author_id into a;
    update public.pp_profiles set likes_count = likes_count + 1 where id = a;
    perform public.pp_notify(a, new.user_id, 'like', new.post_id, null);
  else
    update public.pp_posts set likes_count = greatest(0, likes_count - 1) where id = old.post_id returning author_id into a;
    update public.pp_profiles set likes_count = greatest(0, likes_count - 1) where id = a;
  end if;
  return null;
end $$;
create trigger pp_on_like after insert or delete on public.pp_likes for each row execute function public.pp_on_like();

create function public.pp_on_favorite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then update public.pp_posts set favorites_count = favorites_count + 1 where id = new.post_id;
  else update public.pp_posts set favorites_count = greatest(0, favorites_count - 1) where id = old.post_id; end if;
  return null;
end $$;
create trigger pp_on_favorite after insert or delete on public.pp_favorites for each row execute function public.pp_on_favorite();

create function public.pp_on_post() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.pp_profiles set posts_count = posts_count + 1 where id = new.author_id;
  elsif tg_op = 'DELETE' then
    update public.pp_profiles set likes_count = greatest(0, likes_count - old.likes_count),
      posts_count = greatest(0, posts_count - case when old.removed then 0 else 1 end) where id = old.author_id;
  elsif new.removed is distinct from old.removed then
    update public.pp_profiles set posts_count = greatest(0, posts_count + case when new.removed then -1 else 1 end) where id = new.author_id;
  end if;
  return null;
end $$;
create trigger pp_on_post after insert or delete or update of removed on public.pp_posts for each row execute function public.pp_on_post();

create function public.pp_on_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a uuid; pa uuid;
begin
  if tg_op = 'INSERT' then
    update public.pp_posts set comments_count = comments_count + 1 where id = new.post_id returning author_id into a;
    if new.parent_id is not null then
      select author_id into pa from public.pp_comments where id = new.parent_id;
      perform public.pp_notify(pa, new.author_id, 'reply', new.post_id, new.id);
    end if;
    if a is distinct from pa then perform public.pp_notify(a, new.author_id, 'comment', new.post_id, new.id); end if;
  else
    update public.pp_posts set comments_count = greatest(0, comments_count - 1) where id = old.post_id;
  end if;
  return null;
end $$;
create trigger pp_on_comment after insert or delete on public.pp_comments for each row execute function public.pp_on_comment();

create function public.pp_on_comment_like() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then update public.pp_comments set likes_count = likes_count + 1 where id = new.comment_id;
  else update public.pp_comments set likes_count = greatest(0, likes_count - 1) where id = old.comment_id; end if;
  return null;
end $$;
create trigger pp_on_comment_like after insert or delete on public.pp_comment_likes for each row execute function public.pp_on_comment_like();

create function public.pp_on_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.pp_notify(new.recipient_id, new.sender_id, 'message', null, null);
  return null;
end $$;
create trigger pp_on_message after insert on public.pp_messages for each row execute function public.pp_on_message();

-- Blocking ends follows in both directions.
create function public.pp_on_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.pp_follows where (follower_id = new.blocker_id and followee_id = new.blocked_id)
    or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return null;
end $$;
create trigger pp_on_block after insert on public.pp_blocks for each row execute function public.pp_on_block();

-- ───────────────────────── privileges + row level security ─────────────────────────

do $$ declare t text; begin
  foreach t in array array['profiles','private','follows','blocks','posts','likes','favorites','hidden','comments',
    'comment_likes','messages','notifications','reports','banned_words','rules','login_attempts'] loop
    execute format('alter table public.pp_%I enable row level security', t);
    execute format('revoke all on public.pp_%I from public, anon, authenticated', t);
  end loop;
end $$;

grant select on public.pp_profiles, public.pp_follows, public.pp_blocks, public.pp_posts, public.pp_likes, public.pp_favorites,
  public.pp_hidden, public.pp_comments, public.pp_comment_likes, public.pp_messages, public.pp_notifications,
  public.pp_reports, public.pp_banned_words, public.pp_rules to authenticated;
grant select on public.pp_rules to anon;
grant update (display_name, bio, avatar_path, messages_from) on public.pp_profiles to authenticated;
grant insert (followee_id), delete on public.pp_follows to authenticated;
grant insert (blocked_id), delete on public.pp_blocks to authenticated;
grant insert (kind, caption, category, media), delete on public.pp_posts to authenticated;
grant insert (post_id), delete on public.pp_likes, public.pp_favorites, public.pp_hidden to authenticated;
grant insert (post_id, parent_id, body), delete on public.pp_comments to authenticated;
grant insert (comment_id), delete on public.pp_comment_likes to authenticated;
grant insert (recipient_id, body, post_id) on public.pp_messages to authenticated;
grant delete on public.pp_notifications to authenticated;
grant insert (target_type, target_id, reason), update (status) on public.pp_reports to authenticated;
grant insert, update, delete on public.pp_banned_words to authenticated;
grant update (body, updated_at) on public.pp_rules to authenticated;

create policy "profiles read" on public.pp_profiles for select to authenticated
  using (id = auth.uid() or public.pp_is_admin() or (public.pp_active() and not banned and not public.pp_blocked(id))
    or exists (select 1 from public.pp_blocks b where b.blocker_id = auth.uid() and b.blocked_id = pp_profiles.id));
create policy "profiles update own" on public.pp_profiles for update to authenticated
  using (id = auth.uid() and not banned) with check (id = auth.uid());

create policy "follows read" on public.pp_follows for select to authenticated using (public.pp_active());
create policy "follows add" on public.pp_follows for insert to authenticated
  with check (follower_id = auth.uid() and public.pp_active() and not public.pp_blocked(followee_id));
create policy "follows remove" on public.pp_follows for delete to authenticated using (follower_id = auth.uid());

create policy "blocks own" on public.pp_blocks for select to authenticated using (blocker_id = auth.uid());
create policy "blocks add" on public.pp_blocks for insert to authenticated with check (blocker_id = auth.uid());
create policy "blocks remove" on public.pp_blocks for delete to authenticated using (blocker_id = auth.uid());

create policy "posts read" on public.pp_posts for select to authenticated
  using (public.pp_is_admin() or (not removed and public.pp_active() and not public.pp_is_banned(author_id) and not public.pp_blocked(author_id)));
create policy "posts add" on public.pp_posts for insert to authenticated with check (author_id = auth.uid() and public.pp_active());
create policy "posts delete own" on public.pp_posts for delete to authenticated using (author_id = auth.uid());

create policy "likes own" on public.pp_likes for select to authenticated using (user_id = auth.uid());
create policy "likes add" on public.pp_likes for insert to authenticated
  with check (user_id = auth.uid() and public.pp_active() and exists (select 1 from public.pp_posts p where p.id = post_id));
create policy "likes remove" on public.pp_likes for delete to authenticated using (user_id = auth.uid());

create policy "favorites own" on public.pp_favorites for select to authenticated using (user_id = auth.uid());
create policy "favorites add" on public.pp_favorites for insert to authenticated
  with check (user_id = auth.uid() and public.pp_active() and exists (select 1 from public.pp_posts p where p.id = post_id));
create policy "favorites remove" on public.pp_favorites for delete to authenticated using (user_id = auth.uid());

create policy "hidden own" on public.pp_hidden for select to authenticated using (user_id = auth.uid());
create policy "hidden add" on public.pp_hidden for insert to authenticated with check (user_id = auth.uid());
create policy "hidden remove" on public.pp_hidden for delete to authenticated using (user_id = auth.uid());

create policy "comments read" on public.pp_comments for select to authenticated
  using (public.pp_is_admin() or (public.pp_active() and not public.pp_is_banned(author_id) and not public.pp_blocked(author_id)
    and exists (select 1 from public.pp_posts p where p.id = post_id)));
create policy "comments add" on public.pp_comments for insert to authenticated
  with check (author_id = auth.uid() and public.pp_active() and exists (select 1 from public.pp_posts p where p.id = post_id));
create policy "comments delete" on public.pp_comments for delete to authenticated using (author_id = auth.uid() or public.pp_is_admin());

create policy "comment likes own" on public.pp_comment_likes for select to authenticated using (user_id = auth.uid());
create policy "comment likes add" on public.pp_comment_likes for insert to authenticated
  with check (user_id = auth.uid() and public.pp_active() and exists (select 1 from public.pp_comments c where c.id = comment_id));
create policy "comment likes remove" on public.pp_comment_likes for delete to authenticated using (user_id = auth.uid());

create policy "messages read" on public.pp_messages for select to authenticated
  using (auth.uid() in (sender_id, recipient_id) and public.pp_active());
create policy "messages send" on public.pp_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.pp_can_message(recipient_id)
    and (post_id is null or exists (select 1 from public.pp_posts p where p.id = post_id)));

create policy "notifications read" on public.pp_notifications for select to authenticated
  using (user_id = auth.uid() and not public.pp_blocked(actor_id));
create policy "notifications delete" on public.pp_notifications for delete to authenticated using (user_id = auth.uid());

create policy "reports add" on public.pp_reports for insert to authenticated with check (reporter_id = auth.uid() and public.pp_active());
create policy "reports read" on public.pp_reports for select to authenticated using (public.pp_is_admin() or reporter_id = auth.uid());
create policy "reports resolve" on public.pp_reports for update to authenticated using (public.pp_is_admin()) with check (public.pp_is_admin());

create policy "words admin" on public.pp_banned_words for all to authenticated using (public.pp_is_admin()) with check (public.pp_is_admin());
create policy "rules read" on public.pp_rules for select to anon, authenticated using (true);
create policy "rules admin" on public.pp_rules for update to authenticated using (public.pp_is_admin()) with check (public.pp_is_admin());

-- ───────────────────────── API functions ─────────────────────────

create function public.pp_username_free(p_username text) returns boolean
language sql stable security definer set search_path = '' as $$
  select lower(p_username) ~ '^[a-z0-9_.]{3,20}$'
    and not exists (select 1 from public.pp_profiles where username = lower(p_username))
    and not public.pp_has_banned(lower(p_username))
$$;

-- Called after the first sign-in. The minimum age is enforced here, on the server.
create function public.pp_create_profile(p_username text, p_birth_date date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_birth_date is null or p_birth_date > current_date - interval '16 years' or p_birth_date < date '1900-01-01' then
    raise exception 'too_young';
  end if;
  begin
    insert into public.pp_profiles (id, username, display_name) values (auth.uid(), lower(btrim(p_username)), btrim(p_username));
  exception when unique_violation then
    if exists (select 1 from public.pp_profiles where id = auth.uid()) then return; end if;
    raise exception 'username_taken';
  end;
  insert into public.pp_private (id, birth_date) values (auth.uid(), p_birth_date);
end $$;

-- Sign-in by username: returns the e-mail only if the password is correct, so
-- e-mail addresses cannot be harvested. Limited to 10 failures per 15 minutes.
create function public.pp_login_email(p_username text, p_password text) returns text
language plpgsql security definer set search_path = '' as $$
declare u text := lower(btrim(p_username)); r record;
begin
  if char_length(u) > 60 or char_length(p_password) > 200 then return null; end if;
  delete from public.pp_login_attempts where at < now() - interval '15 minutes';
  if (select count(*) from public.pp_login_attempts where username = u) >= 10 then return 'rate_limited'; end if;
  select a.email::text as email, a.encrypted_password as h into r
    from public.pp_profiles p join auth.users a on a.id = p.id where p.username = u;
  if r.h is not null and r.h <> '' and extensions.crypt(p_password, r.h) = r.h then return r.email; end if;
  insert into public.pp_login_attempts (username) values (u);
  return null;
end $$;

create function public.pp_posts_list(
  p_scope text, p_kind text default null, p_user uuid default null, p_query text default null, p_tag text default null,
  p_category text default null, p_id uuid default null, p_rank float8 default null, p_after uuid default null, p_limit int default 10
) returns table (id uuid, kind text, caption text, hashtags text[], category text, media jsonb, likes_count int, comments_count int,
  favorites_count int, created_at timestamptz, author_id uuid, username text, display_name text, avatar_path text,
  liked boolean, favorited boolean, following boolean, rank float8)
language sql stable security invoker set search_path = '' as $$
  with base as (
    select p.*, l.created_at as liked_at, f.created_at as fav_at,
      case p_scope
        -- "Hot" order: engagement counts logarithmically, one unit is worth two days of freshness.
        when 'foryou' then ln(1 + p.likes_count + 2 * p.comments_count + 3 * p.favorites_count)::float8 + extract(epoch from p.created_at)::float8 / 172800
        when 'liked' then extract(epoch from l.created_at)::float8
        when 'favorites' then extract(epoch from f.created_at)::float8
        else extract(epoch from p.created_at)::float8 end as rk
    from public.pp_posts p
    left join public.pp_likes l on l.post_id = p.id and l.user_id = auth.uid()
    left join public.pp_favorites f on f.post_id = p.id and f.user_id = auth.uid()
    where not p.removed
      and (p_kind is null or p.kind = p_kind)
      and (p_id is null or p.id = p_id)
      and (p_user is null or p.author_id = p_user)
      and (p_tag is null or p.hashtags @> array[lower(p_tag)])
      and (p_category is null or p.category = p_category)
      and (p_query is null or position(public.pp_norm(p_query) in public.pp_norm(p.caption)) > 0)
      and (p_scope <> 'liked' or l.user_id is not null)
      and (p_scope <> 'favorites' or f.user_id is not null)
      and (p_scope <> 'following' or exists (select 1 from public.pp_follows w where w.follower_id = auth.uid() and w.followee_id = p.author_id))
      and (p_scope not in ('foryou','following') or not exists (select 1 from public.pp_hidden h where h.user_id = auth.uid() and h.post_id = p.id))
  )
  select b.id, b.kind, b.caption, b.hashtags, b.category, b.media, b.likes_count, b.comments_count, b.favorites_count, b.created_at,
    b.author_id, a.username, a.display_name, a.avatar_path, b.liked_at is not null, b.fav_at is not null,
    exists (select 1 from public.pp_follows w where w.follower_id = auth.uid() and w.followee_id = b.author_id), b.rk
  from base b join public.pp_profiles a on a.id = b.author_id
  where p_rank is null or (b.rk, b.id) < (p_rank, p_after)
  order by b.rk desc, b.id desc
  limit least(greatest(p_limit, 1), 30)
$$;

create function public.pp_conversations() returns table (other_id uuid, username text, display_name text, avatar_path text,
  body text, has_post boolean, mine boolean, created_at timestamptz, unread bigint)
language sql stable security invoker set search_path = '' as $$
  with m as (
    select *, case when sender_id = auth.uid() then recipient_id else sender_id end as other from public.pp_messages
  ), last as (select distinct on (other) * from m order by other, created_at desc)
  select l.other, p.username, p.display_name, p.avatar_path, l.body, l.has_post, l.sender_id = auth.uid(), l.created_at,
    (select count(*) from m where m.other = l.other and m.recipient_id = auth.uid() and m.read_at is null)
  from last l join public.pp_profiles p on p.id = l.other
  where not public.pp_blocked(l.other)
  order by l.created_at desc
$$;

create function public.pp_mark_read(p_other uuid) returns void
language sql security definer set search_path = '' as $$
  update public.pp_messages set read_at = now() where recipient_id = auth.uid() and sender_id = p_other and read_at is null;
  update public.pp_notifications set read_at = now() where user_id = auth.uid() and actor_id = p_other and type = 'message' and read_at is null;
$$;

create function public.pp_mark_notifications() returns void
language sql security definer set search_path = '' as $$
  update public.pp_notifications set read_at = now() where user_id = auth.uid() and read_at is null;
$$;

create function public.pp_badges() returns table (messages bigint, notifications bigint)
language sql stable security invoker set search_path = '' as $$
  select (select count(distinct sender_id) from public.pp_messages where recipient_id = auth.uid() and read_at is null and not public.pp_blocked(sender_id)),
         (select count(*) from public.pp_notifications where user_id = auth.uid() and read_at is null and type <> 'message')
$$;

create function public.pp_suggested(p_limit int default 20) returns setof public.pp_profiles
language sql stable security invoker set search_path = '' as $$
  select p.* from public.pp_profiles p
  where p.id <> auth.uid() and not p.banned and not public.pp_blocked(p.id)
    and not exists (select 1 from public.pp_follows f where f.follower_id = auth.uid() and f.followee_id = p.id)
  order by (select count(*) from public.pp_follows a join public.pp_follows b on b.follower_id = a.followee_id
            where a.follower_id = auth.uid() and b.followee_id = p.id) desc, p.followers_count desc, p.created_at desc
  limit least(p_limit, 50)
$$;

create function public.pp_hashtags(p_query text) returns table (tag text, uses bigint)
language sql stable security invoker set search_path = '' as $$
  select t, count(*) from public.pp_posts p, unnest(p.hashtags) t
  where not p.removed and starts_with(public.pp_norm(t), public.pp_norm(p_query)) group by t order by 2 desc, 1 limit 20
$$;

create function public.pp_search_users(p_query text) returns setof public.pp_profiles
language sql stable security invoker set search_path = '' as $$
  select * from public.pp_profiles p where not banned and not public.pp_blocked(id)
    and (position(lower(p_query) in p.username) > 0 or position(public.pp_norm(p_query) in public.pp_norm(p.display_name)) > 0)
  order by p.username = lower(p_query) desc, p.followers_count desc limit 30
$$;

create function public.pp_delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- ───────────────────────── administration (checked on the server) ─────────────────────────

create function public.pp_admin_reports() returns table (id uuid, target_type text, target_id uuid, reason text, status text,
  created_at timestamptz, reporter text, owner_id uuid, owner text, content text, media jsonb, removed boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.pp_is_admin() then raise exception 'forbidden'; end if;
  return query
  select r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at, rp.username, o.id, o.username,
    coalesce(p.caption, c.body, m.body, u.bio), p.media, coalesce(p.removed, false)
  from public.pp_reports r
  join public.pp_profiles rp on rp.id = r.reporter_id
  left join public.pp_posts p on r.target_type = 'post' and p.id = r.target_id
  left join public.pp_comments c on r.target_type = 'comment' and c.id = r.target_id
  left join public.pp_messages m on r.target_type = 'message' and m.id = r.target_id and r.reporter_id in (m.sender_id, m.recipient_id)
  left join public.pp_profiles u on r.target_type = 'user' and u.id = r.target_id
  left join public.pp_profiles o on o.id = coalesce(p.author_id, c.author_id, m.sender_id, u.id)
  order by r.status, r.created_at desc limit 200;
end $$;

create function public.pp_admin_set_banned(p_user uuid, p_banned boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.pp_is_admin() or p_user = auth.uid() then raise exception 'forbidden'; end if;
  update public.pp_profiles set banned = p_banned where id = p_user;
end $$;

create function public.pp_admin_set_removed(p_post uuid, p_removed boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.pp_is_admin() then raise exception 'forbidden'; end if;
  update public.pp_posts set removed = p_removed where id = p_post;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname as n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.proname like 'pp\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.n in ('pp_active','pp_is_admin','pp_blocked','pp_is_banned','pp_can_message','pp_norm','pp_username_free','pp_create_profile',
      'pp_login_email','pp_posts_list','pp_conversations','pp_mark_read','pp_mark_notifications','pp_badges','pp_suggested','pp_hashtags',
      'pp_search_users','pp_delete_account','pp_admin_reports','pp_admin_set_banned','pp_admin_set_removed') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
grant execute on function public.pp_username_free(text), public.pp_login_email(text, text) to anon;

-- ───────────────────────── media storage ─────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pp-media', 'pp-media', true, 52428800, array['image/jpeg','video/mp4','video/webm','video/quicktime'])
on conflict (id) do nothing;

create policy "pp media upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'pp-media' and (storage.foldername(name))[1] = auth.uid()::text and public.pp_active());
create policy "pp media list own" on storage.objects for select to authenticated
  using (bucket_id = 'pp-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "pp media delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'pp-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- Live messages and notifications.
alter publication supabase_realtime add table public.pp_messages, public.pp_notifications;

-- ───────────────────────── seed: word filter (stems, without diacritics) ─────────────────────────

insert into public.pp_banned_words (word, whole_word) values
  -- sk + cs
  ('kokot',false),('kokt',false),('picov',false),('pica',true),('pici',true),('picu',true),('pice',true),('kurv',false),('kurev',false),
  ('jebat',false),('jeban',false),('jebn',false),('jebe',false),('jebo',false),('jebu',false),('vyjeb',false),('zajeb',false),('dojeb',false),('pojeb',false),('odjeb',false),('prijeb',false),
  ('mrdat',false),('mrdk',false),('zmrd',false),('chuj',false),('cuzak',false),('buzerant',false),('buzna',false),('curak',false),('kunda',true),('kundo',false),
  ('hajzel',false),('hajzl',false),('debil',false),('sracka',false),('srack',false),('hovado',false),('sukat',false),('sukan',false),('kreten',false),('zasran',false),('posran',false),
  -- en
  ('fuck',false),('motherfuck',false),('shit',false),('bullshit',false),('bitch',false),('cunt',false),('asshole',false),('dickhead',false),('whore',false),('slut',false),('bastard',false),('faggot',false),('nigger',false),('nigga',false),('retard',false),('wanker',false),
  -- pl
  ('kurw',false),('kurew',false),('jebac',false),('jebi',false),('pierdol',false),('pierdal',false),('spierd',false),('wypierd',false),('zapierd',false),('pizd',false),('dziwk',false),('skurw',false),('wkurw',false),('cwel',false),('pojeba',false),('zjeb',false),('huj',true),('dupek',true)
on conflict do nothing;

insert into public.pp_rules (lang, body) values
('sk', E'PRAVIDLÁ KOMUNITY\n\nPovolené sú fotografie a videá ohňostrojových predstavení a všeobecné bezpečnostné informácie.\n\nZakázané sú:\n• návody na výrobu alebo úpravu pyrotechniky,\n• nebezpečné návody na používanie,\n• ponuky predaja a nákupu vekovo obmedzených výrobkov,\n• nebezpečný alebo nelegálny obsah,\n• obťažovanie, nenávisť, spam a cudzí obsah bez súhlasu autora.\n\nPorušenie pravidiel môže viesť k odstráneniu obsahu alebo zablokovaniu účtu. Obsah môžete nahlásiť cez ponuku Viac.\n\nVEK\n\nPostPyro je určené osobám od 16 rokov. Dátum narodenia uvádza používateľ sám.\n\nOCHRANA ÚDAJOV\n\nUkladáme e-mail, heslo v nečitateľnej podobe (hash), dátum narodenia, profil, príspevky, komentáre a správy. Dátum narodenia ani e-mail nevidia iní používatelia. Súkromné správy vidia obaja účastníci; nahlásenú správu vidí aj správca. Fotografie a videá sú dostupné každému, kto pozná ich adresu. Účet aj s obsahom môžete kedykoľvek vymazať v Nastaveniach.'),
('cs', E'PRAVIDLA KOMUNITY\n\nPovoleny jsou fotografie a videa ohňostrojových představení a obecné bezpečnostní informace.\n\nZakázány jsou:\n• návody na výrobu nebo úpravu pyrotechniky,\n• nebezpečné návody k použití,\n• nabídky prodeje a nákupu věkově omezených výrobků,\n• nebezpečný nebo nelegální obsah,\n• obtěžování, nenávist, spam a cizí obsah bez souhlasu autora.\n\nPorušení pravidel může vést k odstranění obsahu nebo zablokování účtu. Obsah můžete nahlásit přes nabídku Více.\n\nVĚK\n\nPostPyro je určeno osobám od 16 let. Datum narození uvádí uživatel sám.\n\nOCHRANA ÚDAJŮ\n\nUkládáme e-mail, heslo v nečitelné podobě (hash), datum narození, profil, příspěvky, komentáře a zprávy. Datum narození ani e-mail ostatní uživatelé nevidí. Soukromé zprávy vidí oba účastníci; nahlášenou zprávu vidí i správce. Fotografie a videa jsou dostupné každému, kdo zná jejich adresu. Účet i s obsahem můžete kdykoli smazat v Nastavení.'),
('en', E'COMMUNITY RULES\n\nPhotos and videos of firework shows and general safety information are welcome.\n\nNot allowed:\n• instructions for making or modifying pyrotechnics,\n• dangerous usage instructions,\n• offers to buy or sell age-restricted products,\n• dangerous or illegal content,\n• harassment, hate, spam, or other people''s content without permission.\n\nBreaking the rules can lead to content removal or an account ban. You can report content from the More menu.\n\nAGE\n\nPostPyro is for people aged 16 and over. The date of birth is self-declared.\n\nPRIVACY\n\nWe store your e-mail, a hashed password, date of birth, profile, posts, comments and messages. Other users cannot see your date of birth or e-mail. Private messages are visible to both participants; a reported message is also visible to an administrator. Photos and videos are reachable by anyone who knows their address. You can delete your account and its content at any time in Settings.'),
('pl', E'ZASADY SPOŁECZNOŚCI\n\nDozwolone są zdjęcia i filmy z pokazów fajerwerków oraz ogólne informacje o bezpieczeństwie.\n\nZabronione są:\n• instrukcje wytwarzania lub przerabiania pirotechniki,\n• niebezpieczne instrukcje użycia,\n• oferty sprzedaży i kupna produktów z ograniczeniem wiekowym,\n• treści niebezpieczne lub nielegalne,\n• nękanie, nienawiść, spam i cudze treści bez zgody autora.\n\nNaruszenie zasad może skutkować usunięciem treści lub blokadą konta. Treść można zgłosić w menu Więcej.\n\nWIEK\n\nPostPyro jest przeznaczone dla osób od 16 lat. Datę urodzenia podaje sam użytkownik.\n\nPRYWATNOŚĆ\n\nPrzechowujemy e-mail, zahaszowane hasło, datę urodzenia, profil, posty, komentarze i wiadomości. Inni użytkownicy nie widzą daty urodzenia ani adresu e-mail. Prywatne wiadomości widzą obaj uczestnicy; zgłoszoną wiadomość widzi też administrator. Zdjęcia i filmy są dostępne dla każdego, kto zna ich adres. Konto wraz z treścią można usunąć w każdej chwili w Ustawieniach.');

commit;
