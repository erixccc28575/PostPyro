-- Only the owner moderates. Administrators are trusted helpers: they can report,
-- and each of their reports notifies the owner.
begin;

create or replace function public.pp_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pp_profiles where id = auth.uid() and role = 'owner' and not banned)
$$;

create or replace function public.pp_admin_set_banned(p_user uuid, p_banned boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.pp_is_admin() or p_user = auth.uid() then raise exception 'forbidden'; end if;
  update public.pp_profiles set banned = p_banned where id = p_user;
end $$;

create function public.pp_admin_set_helper(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.pp_is_admin() or p_user = auth.uid() then raise exception 'forbidden'; end if;
  update public.pp_profiles set role = case when p_on then 'admin' else 'user' end where id = p_user and role <> 'owner';
end $$;
revoke all on function public.pp_admin_set_helper(uuid, boolean) from public, anon, authenticated;
grant execute on function public.pp_admin_set_helper(uuid, boolean) to authenticated;

alter table public.pp_notifications drop constraint pp_notifications_type_check;
alter table public.pp_notifications add constraint pp_notifications_type_check
  check (type in ('follow','like','comment','reply','message','report'));

create function public.pp_on_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare post uuid;
begin
  if exists (select 1 from public.pp_profiles where id = new.reporter_id and role = 'admin') then
    if new.target_type = 'post' then select id into post from public.pp_posts where id = new.target_id;
    elsif new.target_type = 'comment' then select post_id into post from public.pp_comments where id = new.target_id; end if;
    perform public.pp_notify((select id from public.pp_profiles where role = 'owner'), new.reporter_id, 'report', post, null);
  end if;
  return new;
end $$;
revoke all on function public.pp_on_report() from public, anon, authenticated;
create trigger pp_report_notify after insert on public.pp_reports for each row execute function public.pp_on_report();

-- Adds the reporter's role; open reports from administrators come first.
drop function public.pp_admin_reports();
create function public.pp_admin_reports() returns table (id uuid, target_type text, target_id uuid, reason text, status text,
  created_at timestamptz, reporter text, owner_id uuid, owner text, content text, media jsonb, removed boolean, reporter_role text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.pp_is_admin() then raise exception 'forbidden'; end if;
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
revoke all on function public.pp_admin_reports() from public, anon, authenticated;
grant execute on function public.pp_admin_reports() to authenticated;

commit;
