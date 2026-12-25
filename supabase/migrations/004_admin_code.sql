-- The admin page needs a code besides the owner's account. Only a bcrypt hash is stored.
-- The API refuses update and delete without WHERE, inside functions too.
-- Forgotten code: run  delete from pp_admin_code;  in the SQL editor, the page then asks for a new one.
begin;

create table public.pp_admin_code (
  one boolean primary key default true check (one),
  hash text not null,
  fails int not null default 0,
  locked_until timestamptz
);
-- A correct code opens the page for that one sign-in only.
create table public.pp_admin_unlocks (session_id text primary key, until timestamptz not null);
alter table public.pp_admin_code enable row level security;
alter table public.pp_admin_unlocks enable row level security;
revoke all on public.pp_admin_code, public.pp_admin_unlocks from public, anon, authenticated;

create function public.pp_session_id() returns text
language sql stable set search_path = '' as $$
  select nullif(current_setting('request.jwt.claims', true), '')::json ->> 'session_id'
$$;

create function public.pp_admin_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.pp_is_admin() and exists (select 1 from public.pp_admin_code)
    and exists (select 1 from public.pp_admin_unlocks where session_id = public.pp_session_id() and until > now())
$$;

create function public.pp_admin_has_code() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.pp_is_admin() then raise exception 'forbidden'; end if;
  return exists (select 1 from public.pp_admin_code);
end $$;

-- Returns ok, wrong or wait. Five wrong codes in a row close it for 15 minutes.
create function public.pp_admin_unlock(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  if not public.pp_is_admin() or public.pp_session_id() is null then raise exception 'forbidden'; end if;
  select * into c from public.pp_admin_code for update;
  if not found then return 'wrong'; end if;
  if c.locked_until > now() then return 'wait'; end if;
  if extensions.crypt(coalesce(p_code, ''), c.hash) = c.hash then
    update public.pp_admin_code set fails = 0, locked_until = null where one;
    delete from public.pp_admin_unlocks where until < now();
    insert into public.pp_admin_unlocks values (public.pp_session_id(), now() + interval '2 hours')
      on conflict (session_id) do update set until = excluded.until;
    return 'ok';
  end if;
  update public.pp_admin_code set fails = case when c.fails >= 4 then 0 else c.fails + 1 end,
    locked_until = case when c.fails >= 4 then now() + interval '15 minutes' end where one;
  return case when c.fails >= 4 then 'wait' else 'wrong' end;
end $$;

create function public.pp_admin_lock() returns void
language sql security definer set search_path = '' as $$
  delete from public.pp_admin_unlocks where session_id = public.pp_session_id()
$$;

-- First code, or a change while the page is open. A change closes the page everywhere else.
create function public.pp_admin_set_code(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.pp_is_admin() or public.pp_session_id() is null then raise exception 'forbidden'; end if;
  if coalesce(char_length(p_code), 0) < 6 or octet_length(p_code) > 72 then raise exception 'bad_code'; end if;
  if public.pp_admin_open() then
    update public.pp_admin_code set hash = extensions.crypt(p_code, extensions.gen_salt('bf', 10)), fails = 0, locked_until = null where one;
  else
    insert into public.pp_admin_code (hash) values (extensions.crypt(p_code, extensions.gen_salt('bf', 10))) on conflict do nothing;
    if not found then raise exception 'forbidden'; end if;
  end if;
  delete from public.pp_admin_unlocks where session_id is not null;
  insert into public.pp_admin_unlocks values (public.pp_session_id(), now() + interval '2 hours');
end $$;

do $$ declare f text; begin
  foreach f in array array['pp_session_id()','pp_admin_open()','pp_admin_has_code()','pp_admin_unlock(text)','pp_admin_lock()','pp_admin_set_code(text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Everything that only the admin page does now needs the code too.
-- Deleting posts and bans stay available to the owner inside the app.
alter policy "reports read" on public.pp_reports using (public.pp_admin_open() or reporter_id = auth.uid());
alter policy "reports resolve" on public.pp_reports using (public.pp_admin_open()) with check (public.pp_admin_open());
alter policy "words admin" on public.pp_banned_words using (public.pp_admin_open()) with check (public.pp_admin_open());
alter policy "rules admin" on public.pp_rules using (public.pp_admin_open()) with check (public.pp_admin_open());

create or replace function public.pp_admin_set_helper(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.pp_admin_open() or p_user = auth.uid() then raise exception 'forbidden'; end if;
  update public.pp_profiles set role = case when p_on then 'admin' else 'user' end where id = p_user and role <> 'owner';
end $$;

create or replace function public.pp_admin_reports() returns table (id uuid, target_type text, target_id uuid, reason text, status text,
  created_at timestamptz, reporter text, owner_id uuid, owner text, content text, media jsonb, removed boolean, reporter_role text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.pp_admin_open() then raise exception 'forbidden'; end if;
  return query
  select r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at, rp.username, o.id, o.username,
    coalesce(p.caption, c.body, m.body, u.bio), p.media, coalesce(p.removed, false), rp.role
  from public.pp_reports r
  join public.pp_profiles rp on rp.id = r.reporter_id
  left join public.pp_posts p on r.target_type = 'post' and p.id = r.target_id
  left join public.pp_comments c on r.target_type = 'comment' and c.id = r.target_id
  left join public.pp_messages m on r.target_type = 'message' and m.id = r.target_id and r.reporter_id in (m.sender_id, m.recipient_id)
  left join public.pp_profiles u on r.target_type = 'user' and u.id = r.target_id
  left join public.pp_profiles o on o.id = coalesce(p.author_id, c.author_id, m.sender_id, u.id)
  order by r.status, (r.status = 'open' and rp.role = 'admin') desc, r.created_at desc limit 200;
end $$;

commit;
