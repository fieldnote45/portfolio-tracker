-- Run after review as postgres. Requires Supabase Cron.
create extension if not exists pg_cron;
create table public.feedback (
  category text not null check (category in ('bug','suggestion','confusing feature')),
  message text not null check (char_length(message) between 1 and 500 and message ~ '[^[:space:]]'),
  submitted_at timestamptz primary key default clock_timestamp()
);
alter table public.feedback enable row level security;
revoke all on public.feedback from public, anon, authenticated, service_role;

-- No client policies. Only the Edge Function's server role may call this RPC.
create function public.receive_feedback(p_category text, p_message text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  stamp timestamptz;
begin
  if p_category is null or p_category not in ('bug','suggestion','confusing feature')
     or p_message is null or char_length(p_message) not between 1 and 500
     or p_message !~ '[^[:space:]]' then
    return 'invalid';
  end if;
  -- Serialize across isolates. No IP, user identifier or fingerprint is stored.
  perform pg_advisory_xact_lock(45198374);
  stamp := clock_timestamp();
  if (select count(*) from public.feedback where submitted_at > stamp - interval '1 minute') >= 20
     or (select count(*) from public.feedback where submitted_at > stamp - interval '1 hour') >= 200 then
    return 'limited';
  end if;
  if exists (select from public.feedback where submitted_at > stamp - interval '10 minutes'
             and category = p_category and message = btrim(p_message)) then
    return 'duplicate';
  end if;
  insert into public.feedback(category,message,submitted_at) values(p_category,btrim(p_message),stamp);
  if not found then raise exception 'Feedback not saved'; end if;
  return 'saved';
end $$;
revoke all on function public.receive_feedback(text,text) from public, anon, authenticated;
grant execute on function public.receive_feedback(text,text) to service_role;

select cron.schedule('fieldnote-feedback-expiry', '* * * * *',
  $job$delete from public.feedback where submitted_at <= now() - interval '90 days'$job$);
