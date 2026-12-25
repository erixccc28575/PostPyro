-- Owner role, and moderation by the owner and administrators inside the app.
-- To name the owner, run once: update pp_profiles set role = 'owner' where username = '…';
begin;

alter table public.pp_profiles drop constraint pp_profiles_role_check;
alter table public.pp_profiles add constraint pp_profiles_role_check check (role in ('user','admin','owner'));
create unique index pp_profiles_one_owner on public.pp_profiles (role) where role = 'owner';

create or replace function public.pp_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pp_profiles where id = auth.uid() and role in ('admin','owner') and not banned)
$$;

-- Nobody can ban the owner, and only the owner can ban an administrator.
create or replace function public.pp_admin_set_banned(p_user uuid, p_banned boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare mine text; theirs text;
begin
  select role into mine from public.pp_profiles where id = auth.uid() and not banned;
  select role into theirs from public.pp_profiles where id = p_user;
  if mine is null or mine not in ('admin','owner') or theirs is null or p_user = auth.uid()
    or theirs = 'owner' or (theirs = 'admin' and mine <> 'owner') then raise exception 'forbidden'; end if;
  update public.pp_profiles set banned = p_banned where id = p_user;
end $$;

create policy "posts delete admin" on public.pp_posts for delete to authenticated using (public.pp_is_admin());
create policy "pp media list admin" on storage.objects for select to authenticated
  using (bucket_id = 'pp-media' and public.pp_is_admin());
create policy "pp media delete admin" on storage.objects for delete to authenticated
  using (bucket_id = 'pp-media' and public.pp_is_admin());

-- Tells the sign-up form why a username cannot be used.
create function public.pp_username_state(p_username text) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when lower(btrim(p_username)) !~ '^[a-z0-9_.]{3,20}$' then 'invalid'
    when exists (select 1 from public.pp_profiles where username = lower(btrim(p_username))) then 'taken'
    when public.pp_has_banned(lower(btrim(p_username))) then 'not_allowed'
    else 'free' end
$$;
revoke all on function public.pp_username_state(text) from public;
grant execute on function public.pp_username_state(text) to anon, authenticated;

commit;
