-- Staging only. This is a transaction fragment, not a standalone migration.
-- See README for the rollback-only runner. Do not run on production.
do $$ begin
  if to_regclass('pg_temp.fieldnote_rollback_guard') is null then
    raise exception 'Use the rollback runner';
  end if;
end $$;
set local role service_role;
do $svc$
begin
  begin perform user_id from public.portfolio_data; raise exception 'service access'; exception when insufficient_privilege then null; end;
  if not has_function_privilege(current_user,'public.receive_feedback(text,text)','execute') then raise exception 'feedback RPC disconnected'; end if;
end $svc$;
reset role;
-- Append INSIDE the proposed transaction in staging, replacing COMMIT.
-- Generated fixture UUIDs only. No pre-existing Auth accounts are modified.
do $seed$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
begin
  perform set_config('fixture.a',a::text,true);
  perform set_config('fixture.b',b::text,true);
  perform set_config('fixture.c',c::text,true);
  insert into auth.users(id,email) select x,x::text||'@fieldnote.invalid' from unnest(array[a,b,c]) x;
end $seed$;
set local role anon;
do $anon$
begin
  begin perform user_id from public.portfolio_data; raise exception 'anon read'; exception when insufficient_privilege then null; end;
  begin insert into public.portfolio_data(user_id) values(current_setting('fixture.c')::uuid); raise exception 'anon insert'; exception when insufficient_privilege then null; end;
  begin update public.portfolio_data set holdings='[]' where user_id=current_setting('fixture.c')::uuid; raise exception 'anon update'; exception when insufficient_privilege then null; end;
  begin delete from public.portfolio_data where user_id=current_setting('fixture.c')::uuid; raise exception 'anon delete'; exception when insufficient_privilege then null; end;
end $anon$;
reset role;
set local role authenticated;
do $checks$
declare a uuid:=current_setting('fixture.a')::uuid; b uuid:=current_setting('fixture.b')::uuid;
  c uuid:=current_setting('fixture.c')::uuid; u uuid; other_id uuid; claims jsonb;
  t timestamptz:=transaction_timestamp(); returned_stamp timestamptz;
begin
  foreach u in array array[a,b] loop
    perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','is_anonymous',false)::text,true);
    -- A different, as-yet unused ID must fail the policy, not a key constraint.
    begin
      insert into public.portfolio_data(user_id,holdings,snapshots,research_records,updated_at) values(c,'[]','[]','[]',t);
      raise exception 'foreign insert';
    exception when insufficient_privilege then null; end;
    insert into public.portfolio_data(user_id,holdings,snapshots,research_records,updated_at)
      values(u,'[{"qty":42}]','[]','[]',t) returning updated_at into returned_stamp;
    if returned_stamp is distinct from t then raise exception 'insert returning failed'; end if;
  end loop;
  foreach u in array array[a,b] loop
    other_id:=case when u=a then b else a end;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','is_anonymous',false)::text,true);
    if (select count(*) from public.portfolio_data)<>1 or
      not exists(select from public.portfolio_data where user_id=u and holdings->0->>'qty'='42')
      or exists(select from public.portfolio_data where user_id=other_id)
      then raise exception 'visibility mismatch'; end if;
    update public.portfolio_data set holdings='[]' where user_id=other_id;
    if found then raise exception 'foreign update'; end if;
    begin update public.portfolio_data set user_id=c where user_id=u; raise exception 'owner reassignment'; exception when insufficient_privilege then null; end;
    begin delete from public.portfolio_data where user_id=u; raise exception 'own delete'; exception when insufficient_privilege then null; end;
    begin delete from public.portfolio_data where user_id=other_id; raise exception 'foreign delete'; exception when insufficient_privilege then null; end;
    -- Empty state after last holding or research deletion.
    update public.portfolio_data set holdings='[]',snapshots='[]',research_records='[]',updated_at=t+interval '1 second'
      where user_id=u and updated_at=t returning updated_at into returned_stamp;
    if returned_stamp is distinct from t+interval '1 second' then raise exception 'empty save'; end if;
    update public.portfolio_data set holdings='[{"qty":99}]' where user_id=u and updated_at=t;
    if found then raise exception 'stale update'; end if;
    update public.portfolio_data set holdings='[{"qty":42}]',snapshots='[{"value":42}]',
      research_records='[{"company":"Rainbell Coffee"}]',updated_at=t+interval '2 seconds'
      where user_id=u and updated_at=returned_stamp;
    if not found then raise exception 'restore'; end if;
  end loop;
  for claims in select v from (values
    ('{"is_anonymous":true}'::jsonb),('{}'::jsonb),('{"is_anonymous":null}'::jsonb),
    ('{"is_anonymous":"false"}'::jsonb),('{"is_anonymous":0}'::jsonb)
  ) bad(v) loop
    perform set_config('request.jwt.claims',(claims||jsonb_build_object('sub',a,'role','authenticated'))::text,true);
    if exists(select from public.portfolio_data) then raise exception 'anonymous or invalid read'; end if;
    update public.portfolio_data set holdings='[]' where user_id=a;
    if found then raise exception 'anonymous or invalid update'; end if;
    perform set_config('request.jwt.claims',(claims||jsonb_build_object('sub',c,'role','authenticated'))::text,true);
    begin
      insert into public.portfolio_data(user_id,holdings,snapshots,research_records,updated_at) values(c,'[]','[]','[]',t);
      raise exception 'anonymous or invalid insert';
    exception when insufficient_privilege then null; end;
  end loop;
  perform set_config('request.jwt.claims','{"role":"authenticated","is_anonymous":false}',true);
  if exists(select from public.portfolio_data) then raise exception 'missing UID read'; end if;
end $checks$;
reset role;
-- Verify FK action by deleting ONLY a new transaction-local fixture.
do $cascade$
declare a uuid:=current_setting('fixture.a')::uuid; b uuid:=current_setting('fixture.b')::uuid;
begin
  if (select count(*) from public.portfolio_data where user_id in (a,b) and holdings->0->>'qty'='42'
      and research_records->0->>'company'='Rainbell Coffee' and snapshots->0->>'value'='42')<>2
    then raise exception 'fixture state mismatch'; end if;
  delete from auth.users where id=a and email=a::text||'@fieldnote.invalid';
  if not found or exists(select from public.portfolio_data where user_id=a)
     or not exists(select from public.portfolio_data where user_id=b) then raise exception 'cascade mismatch'; end if;
end $cascade$;
select 'passed' as owner_crud_without_delete, 'passed' as isolation, 'passed' as invalid_claims, 'passed' as cascade;
rollback;
