-- FIESTA keeps what was put in in each of its games (each round's board, what
-- each player wrote or tapped, when and why it wasn't good: see
-- modes/fiesta/detail.ts), to see what works in each game and what doesn't.
-- And the admins' visits aren't counted.
--   fiesta_games         a row per game played (no public reading, no names:
--                        the players go by their id in the room). Kept a year
--   save_fiesta_game     new: the main screen sends each game once it's over
--   discard_fiesta       same call; a party that isn't kept loses these too
--   admin_fiesta_rounds  new: the games, for the admin page's numbers
--   admin_fiesta_party   new: the ones of one party
--   count_visit          same call; nothing if it's an admin's account
-- Additive: older apps never call the new ones.
begin;

create table if not exists public.fiesta_games (
  room_id    bigint not null references public.rooms (id) on delete cascade,
  -- Its place in the party, from 0
  n          smallint not null,
  game       text not null,
  language   text not null default 'es',
  data       jsonb not null,
  created_at timestamptz not null default now(),
  primary key (room_id, n)
);
create index if not exists fiesta_games_at_idx on public.fiesta_games (created_at desc);
alter table public.fiesta_games enable row level security;
revoke all on public.fiesta_games from anon, authenticated;

create or replace function public.save_fiesta_game(p_code text, p_n integer, p_game text, p_data jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rooms%rowtype;
begin
  if p_n is null or p_n not between 0 and 99
     or p_game is null or p_game !~ '^[A-Za-z]{2,20}$'
     or p_data is null or jsonb_typeof(p_data) <> 'object'
     or jsonb_typeof(p_data->'r') is distinct from 'array'
     or octet_length(p_data::text) > 40960 then
    return false;
  end if;
  -- Same trust as the other room RPCs (the room's code). (`lost`: the last
  -- game may get here after the podium.) Locked, so it can't slip in while
  -- the party is being discarded
  select * into r from public.rooms where code = p_code for update;
  if not found or coalesce(r.game_mode, '') <> 'fiesta' or r.archived_at is not null
     or r.discarded or r.state not in ('game', 'lost') then
    return false;
  end if;
  insert into public.fiesta_games (room_id, n, game, language, data)
  values (r.id, p_n, p_game, coalesce(r.language, 'es'), p_data)
  on conflict (room_id, n) do nothing;
  -- (kept a year)
  delete from public.fiesta_games where created_at < now() - interval '1 year';
  return true;
end;
$$;
revoke all on function public.save_fiesta_game(text, integer, text, jsonb) from public;
grant execute on function public.save_fiesta_game(text, integer, text, jsonb) to anon, authenticated;

-- (as in 20270122120000_fiesta_discard, plus its games)
create or replace function public.discard_fiesta(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rooms%rowtype;
begin
  select * into r from public.rooms where code = p_code for update;
  if not found or coalesce(r.game_mode, '') <> 'fiesta' or r.archived_at is not null
     or r.state <> 'game' then
    return false;
  end if;
  update public.rooms set discarded = true where id = r.id;
  delete from public.fiesta_progress where room_id = r.id;
  delete from public.fiesta_games where room_id = r.id;
  return true;
end;
$$;

-- What was put in, newest first (p_language null: every language). `party`:
-- the party's game in the history (none while it goes on)
create or replace function public.admin_fiesta_rounds(
  p_language text default null, p_days integer default 90, p_limit integer default 1000
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return (
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'room', x.room_id, 'n', x.n, 'g', x.game, 'at', x.created_at, 'language', x.language, 'data', x.data,
      'party', (select g.id from public.games g
                where g.room_code = r.code and g.mode = 'fiesta' and g.started_at = r.created_at limit 1)
    )) order by x.created_at desc), '[]'::jsonb)
    from (
      select * from public.fiesta_games y
      where (p_language is null or y.language = p_language)
        and y.created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 90), 1), 3650))
      order by y.created_at desc
      limit least(greatest(coalesce(p_limit, 1000), 1), 3000)
    ) x
    join public.rooms r on r.id = x.room_id
  );
end;
$$;
revoke all on function public.admin_fiesta_rounds(text, integer, integer) from public, anon;
grant execute on function public.admin_fiesta_rounds(text, integer, integer) to authenticated;

create or replace function public.admin_fiesta_party(p_game bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object('n', x.n, 'g', x.game, 'data', x.data) order by x.n), '[]'::jsonb)
    from public.games g
    join public.rooms r on r.code = g.room_code and r.created_at = g.started_at
    join public.fiesta_games x on x.room_id = r.id
    where g.id = p_game and g.mode = 'fiesta'
  );
end;
$$;
revoke all on function public.admin_fiesta_party(bigint) from public, anon;
grant execute on function public.admin_fiesta_party(bigint) to authenticated;

-- (as in 20270119120000_visits, but an admin's own visits aren't the
-- game's: whoever is signed in as one adds nothing. Still nothing kept of who)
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
  if public.is_admin() then
    return;
  end if;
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

commit;
