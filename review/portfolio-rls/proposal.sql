-- Fieldnote45 V4.7 | Review copy only. No data DML. PostgreSQL 17.
-- Apply only after independent approval and a fresh review of policy/grant drift.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '20s';
lock table public.portfolio_data in access exclusive mode;

-- Only replace the two known sets of client policies. Never silently combine
-- a new permissive policy with an unknown one.
do $guard$
begin
  if exists (select 1 from pg_catalog.pg_policies
    where schemaname='public' and tablename='portfolio_data' and policyname not in (
      'Users can read their own portfolio', 'Users can create their own portfolio',
      'Users can update their own portfolio', 'Users can delete their own portfolio',
      'portfolio_read_own','portfolio_insert_own','portfolio_update_own'
    )) then raise exception 'Unexpected portfolio policy. Review before proceeding.'; end if;
  if (select array_agg(attname::text order by attname) from pg_catalog.pg_attribute
      where attrelid='public.portfolio_data'::regclass and attnum>0 and not attisdropped)
      is distinct from array['holdings','research_records','snapshots','updated_at','user_id']
    then raise exception 'Unexpected portfolio schema'; end if;
end $guard$;

alter table public.portfolio_data enable row level security;
drop policy if exists "Users can read their own portfolio" on public.portfolio_data;
drop policy if exists "Users can create their own portfolio" on public.portfolio_data;
drop policy if exists "Users can update their own portfolio" on public.portfolio_data;
drop policy if exists "Users can delete their own portfolio" on public.portfolio_data;
drop policy if exists portfolio_insert_own on public.portfolio_data;
drop policy if exists portfolio_read_own on public.portfolio_data;
drop policy if exists portfolio_update_own on public.portfolio_data;

-- No service_role dependency on this table in the reviewed app. The feedback
-- function has a separate RPC. No change to auth.users or the FK cascade.
revoke all privileges on table public.portfolio_data from public, anon, authenticated, service_role;
revoke all privileges (user_id,holdings,snapshots,research_records,updated_at)
  on table public.portfolio_data from public, anon, authenticated, service_role;
grant select (user_id,holdings,snapshots,research_records,updated_at),
      insert (user_id,holdings,snapshots,research_records,updated_at),
      update (holdings,snapshots,research_records,updated_at)
  on table public.portfolio_data to authenticated;

-- Accept only a JSON boolean false. Missing, null or string claims fail closed.
create policy portfolio_read_own on public.portfolio_data
  for select to authenticated
  using ((select auth.uid()) = user_id
    and (select auth.jwt() -> 'is_anonymous') = 'false'::jsonb);
create policy portfolio_insert_own on public.portfolio_data
  for insert to authenticated
  with check ((select auth.uid()) = user_id
    and (select auth.jwt() -> 'is_anonymous') = 'false'::jsonb);
create policy portfolio_update_own on public.portfolio_data
  for update to authenticated
  using ((select auth.uid()) = user_id
    and (select auth.jwt() -> 'is_anonymous') = 'false'::jsonb)
  with check ((select auth.uid()) = user_id
    and (select auth.jwt() -> 'is_anonymous') = 'false'::jsonb);

-- Stop if inherited rights or BYPASSRLS would defeat the intended client ACL.
do $verify$
declare r text;
begin
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_table_privilege(r,'public.portfolio_data',
        'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES,MAINTAIN')
       or has_any_column_privilege(r,'public.portfolio_data','REFERENCES')
       or (r<>'authenticated' and has_any_column_privilege(r,'public.portfolio_data','SELECT,INSERT,UPDATE'))
    then raise exception 'Unexpected effective privileges for %',r; end if;
  end loop;
  if has_column_privilege('authenticated','public.portfolio_data','user_id','UPDATE')
     or exists (select from pg_roles where rolname in ('anon','authenticated') and (rolsuper or rolbypassrls))
  then raise exception 'Client role can bypass ownership controls'; end if;
end $verify$;
commit;
