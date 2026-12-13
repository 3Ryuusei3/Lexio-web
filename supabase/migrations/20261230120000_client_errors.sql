-- Errors from players' browsers (uncaught errors, rejected promises, screens
-- that crashed). Written only through log_client_error; read from the
-- Supabase dashboard:
--   select created_at, kind, count, message, url, build from public.client_errors
--   order by created_at desc limit 100;
begin;

create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null,
  message text not null,
  stack text,
  url text,
  build text,
  user_agent text,
  device_id text,
  -- the same error again from the same device (within a day) adds here
  count integer not null default 1
);

create index if not exists client_errors_created_at_idx
  on public.client_errors (created_at);
create index if not exists client_errors_device_message_idx
  on public.client_errors (device_id, message);

-- RLS on and no policies: nobody reads or writes the table directly
alter table public.client_errors enable row level security;

create or replace function public.log_client_error(
  p_kind text,
  p_message text,
  p_stack text default null,
  p_url text default null,
  p_build text default null,
  p_user_agent text default null,
  p_device_id text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_message text := left(coalesce(p_message, ''), 500);
  v_device text := left(coalesce(p_device_id, ''), 64);
begin
  if v_message = '' then
    return;
  end if;

  -- Same error, same device, same day: count it instead of a new row
  update public.client_errors
     set count = count + 1,
         created_at = now()
   where device_id = v_device
     and message = v_message
     and created_at > now() - interval '1 day';
  if found then
    return;
  end if;

  -- Guard against floods: at most 2000 new rows a day
  if (select count(*) from public.client_errors
       where created_at > now() - interval '1 day') >= 2000 then
    return;
  end if;

  insert into public.client_errors (kind, message, stack, url, build, user_agent, device_id)
  values (
    left(coalesce(p_kind, 'error'), 32),
    v_message,
    left(p_stack, 4000),
    left(p_url, 300),
    left(p_build, 64),
    left(p_user_agent, 300),
    v_device
  );

  -- Keep a month
  delete from public.client_errors where created_at < now() - interval '30 days';
end;
$$;

revoke all on function public.log_client_error(text, text, text, text, text, text, text) from public;
grant execute on function public.log_client_error(text, text, text, text, text, text, text) to anon, authenticated;

commit;
