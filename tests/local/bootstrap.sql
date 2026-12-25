-- Minimal stand-in for what a Supabase project already contains.
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator login password 'postgres' noinherit; grant anon, authenticated, service_role to authenticator;
create role supabase_auth_admin login password 'postgres' createrole; create schema auth authorization supabase_auth_admin;
alter role supabase_auth_admin set search_path = auth; grant create on database postgres to supabase_auth_admin;
grant usage on schema public, auth to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
create schema extensions; create extension pgcrypto schema extensions; grant usage on schema extensions to anon, authenticated;
create schema storage; grant usage on schema storage to anon, authenticated;
create table storage.buckets(id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid() primary key, bucket_id text, name text, unique(bucket_id,name));
alter table storage.objects enable row level security; grant all on storage.objects to authenticated;
create function storage.foldername(name text) returns text[] language sql as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
create publication supabase_realtime;
