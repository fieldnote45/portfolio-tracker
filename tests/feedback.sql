-- Run against a disposable test database after applying the migration.
begin;
do $$ begin if exists(select from public.feedback) then raise exception 'test needs empty table'; end if; end $$;
set local role service_role;
do $$
begin
  if public.receive_feedback('bug','first') <> 'saved'
    or public.receive_feedback('bug','first') <> 'duplicate'
    or public.receive_feedback('other','x') <> 'invalid'
    or public.receive_feedback('suggestion',repeat('x',501)) <> 'invalid'
    or public.receive_feedback('bug','   ') <> 'invalid' then raise exception 'validation failed'; end if;
  for i in 2..20 loop
    if public.receive_feedback('suggestion',i::text) <> 'saved' then raise exception 'insert failed'; end if;
  end loop;
  if public.receive_feedback('bug','excess') <> 'limited' then raise exception 'limit failed'; end if;
end $$;
reset role;
do $$
declare r text;
begin
  if (select count(*) from public.feedback) <> 20 then raise exception 'wrong count'; end if;
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_table_privilege(r,'public.feedback','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
      or (r <> 'service_role' and has_function_privilege(r,'public.receive_feedback(text,text)','EXECUTE'))
      then raise exception 'unexpected permissions for %',r; end if;
  end loop;
end $$;
insert into public.feedback values ('bug','old',now()-interval '91 days');
delete from public.feedback where submitted_at <= now() - interval '90 days';
do $$
begin
  if exists(select from public.feedback where message='old') then raise exception 'expiry failed'; end if;
end $$;
set local role anon;
do $$
begin
  begin perform * from public.feedback; raise exception 'read allowed';
  exception when insufficient_privilege then null; end;
  begin delete from public.feedback; raise exception 'delete allowed';
  exception when insufficient_privilege then null; end;
  begin perform public.receive_feedback('bug','blocked'); raise exception 'RPC allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
do $$
begin
  begin perform * from public.feedback; raise exception 'read allowed';
  exception when insufficient_privilege then null; end;
  begin delete from public.feedback; raise exception 'delete allowed';
  exception when insufficient_privilege then null; end;
  begin perform public.receive_feedback('bug','blocked'); raise exception 'RPC allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
