-- How many devices open the game each day and how many get to play: only
-- totals. No IP, no device id, no account: the device itself remembers
-- whether it has been counted (services/visits.ts) and asks to add one.
-- (access_log can't be used for this: it's for security only, see
-- public/privacidad.html)
--   visit_stats   a row per day, new / back, platform and way in
--   count_visit   adds one: 'open' (first time that day), 'name' (a new one
--                 picks a name), 'play', 'return' (a new one is back another
--                 day: added to the day it first came)
--   admin_visits  the rows, for the admin page
begin;

create table if not exists public.visit_stats (
  day      date not null,
  -- 'new': the device had never opened it; 'back': it had
  kind     text not null check (kind in ('new', 'back')),
  platform text not null,
  entry    text not null,
  opened   integer not null default 0,
  named    integer not null default 0,
  played   integer not null default 0,
  returned integer not null default 0,
  primary key (day, kind, platform, entry)
);
alter table public.visit_stats enable row level security;
revoke all on public.visit_stats from anon, authenticated;

create or replace function public.count_visit(
  p_step text, p_day date, p_kind text, p_platform text, p_entry text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Madrid')::date;
begin
  -- (offline ones get here days later; whatever isn't known, nothing)
  if p_step is null or p_step not in ('open', 'name', 'play', 'return')
     or p_kind is null or p_kind not in ('new', 'back')
     or (p_step in ('name', 'return') and p_kind <> 'new')
     or p_day is null or p_day > v_today or p_day < v_today - 90
     or p_platform is null or p_platform not in ('mobile', 'desktop', 'mobile-pwa', 'desktop-pwa')
     or p_entry is null or p_entry not in ('direct', 'room', 'clan', 'friend') then
    return;
  end if;
  insert into public.visit_stats as v (day, kind, platform, entry, opened, named, played, returned)
  values (p_day, p_kind, p_platform, p_entry,
          (p_step = 'open')::integer, (p_step = 'name')::integer,
          (p_step = 'play')::integer, (p_step = 'return')::integer)
  on conflict (day, kind, platform, entry) do update
    set opened = v.opened + excluded.opened, named = v.named + excluded.named,
        played = v.played + excluded.played, returned = v.returned + excluded.returned
    where v.opened < 1000000 and v.played < 1000000;
end;
$$;
revoke all on function public.count_visit(text, date, text, text, text) from public;
grant execute on function public.count_visit(text, date, text, text, text) to anon, authenticated;

create or replace function public.admin_visits(p_days integer default 60)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return coalesce((
    select jsonb_agg(to_jsonb(v) order by v.day)
    from public.visit_stats v
    where v.day > (now() at time zone 'Europe/Madrid')::date - least(greatest(coalesce(p_days, 60), 1), 800)
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_visits(integer) from public, anon;
grant execute on function public.admin_visits(integer) to authenticated;

commit;
