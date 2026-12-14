-- Solo games put aside to be played later (src/utils/savedGame.ts): one per
-- mode (CLÁSICO = 'infinite', INFINITO = 'arcade', BABEL = 'babel').
-- An account's are its own on any browser; a guest's belong to its device
-- (device id), and become the account's when it signs in there.
-- Saved only between rounds, by the client; `data` is the game's state.
-- Written and read only through the RPCs below.
begin;

create table if not exists public.saved_games (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  device_id text,
  mode text not null check (mode in ('infinite', 'arcade', 'babel')),
  data jsonb not null,
  saved_at timestamptz not null default now(),
  check (user_id is not null or coalesce(device_id, '') <> '')
);

-- One per mode: per account, or per device for guests
create unique index if not exists saved_games_user_mode_idx
  on public.saved_games (user_id, mode) where user_id is not null;
create unique index if not exists saved_games_device_mode_idx
  on public.saved_games (device_id, mode) where user_id is null;
create index if not exists saved_games_saved_at_idx
  on public.saved_games (saved_at);

-- RLS on and no policies: nobody reads or writes the table directly
alter table public.saved_games enable row level security;

-- The player's saved games. Signed in: the guest games of this device go to
-- the account first (modes the account has none of)
create or replace function public.list_saved_games(p_device_id text default null)
returns table (mode text, data jsonb, saved_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_device text := left(coalesce(p_device_id, ''), 64);
begin
  if v_uid is not null then
    if v_device <> '' then
      update public.saved_games g
         set user_id = v_uid
       where g.user_id is null
         and g.device_id = v_device
         and not exists (
           select 1 from public.saved_games a
            where a.user_id = v_uid and a.mode = g.mode
         );
    end if;
    return query
      select g.mode, g.data, g.saved_at from public.saved_games g
       where g.user_id = v_uid
       order by g.saved_at desc;
  elsif v_device <> '' then
    return query
      select g.mode, g.data, g.saved_at from public.saved_games g
       where g.user_id is null and g.device_id = v_device
       order by g.saved_at desc;
  end if;
end;
$$;

-- Saves a game. Never over another of the same mode: false if there is one
-- (saved from another browser meanwhile)
create or replace function public.save_game(
  p_mode text,
  p_data jsonb,
  p_device_id text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_device text := left(coalesce(p_device_id, ''), 64);
  v_id bigint;
begin
  if p_mode not in ('infinite', 'arcade', 'babel') then
    raise exception 'invalid mode';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'invalid data';
  end if;
  if octet_length(p_data::text) > 512 * 1024 then
    raise exception 'saved game too large';
  end if;
  if v_uid is null and v_device = '' then
    raise exception 'no player';
  end if;

  if v_uid is not null then
    insert into public.saved_games (user_id, device_id, mode, data)
    values (v_uid, nullif(v_device, ''), p_mode, p_data)
    on conflict (user_id, mode) where user_id is not null do nothing
    returning id into v_id;
  else
    insert into public.saved_games (user_id, device_id, mode, data)
    values (null, v_device, p_mode, p_data)
    on conflict (device_id, mode) where user_id is null do nothing
    returning id into v_id;
  end if;

  -- Games left for half a year are forgotten
  delete from public.saved_games where saved_at < now() - interval '180 days';

  return v_id is not null;
end;
$$;

-- Takes a saved game off (to go on with it, give it up or drop it) and
-- returns it; null if it's no longer there (e.g. taken in another browser).
-- Only one browser can take it.
create or replace function public.take_saved_game(
  p_mode text,
  p_device_id text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_device text := left(coalesce(p_device_id, ''), 64);
  v_data jsonb;
begin
  if v_uid is not null then
    delete from public.saved_games g
     where g.user_id = v_uid and g.mode = p_mode
    returning g.data into v_data;
  elsif v_device <> '' then
    delete from public.saved_games g
     where g.user_id is null and g.device_id = v_device and g.mode = p_mode
    returning g.data into v_data;
  end if;
  return v_data;
end;
$$;

revoke all on function public.list_saved_games(text) from public;
revoke all on function public.save_game(text, jsonb, text) from public;
revoke all on function public.take_saved_game(text, text) from public;
grant execute on function public.list_saved_games(text) to anon, authenticated;
grant execute on function public.save_game(text, jsonb, text) to anon, authenticated;
grant execute on function public.take_saved_game(text, text) to anon, authenticated;

commit;
