-- FIESTA keeps how it went, also when it's left halfway; every room keeps how
-- it went as a room; and the admin page can ask for exactly the games behind a
-- number.
--   fiesta_progress       the party as far as it has got, sent by the main
--                         screen after each game (no public reading)
--   store_fiesta          a party into the history: its game and its players
--   save_fiesta_result    same call and answer; it goes through store_fiesta,
--                         so it also keeps the time, the games and the app
--   save_fiesta_progress  new
--   close_and_archive_room  a party with no podium goes to the history with
--                         what it had (abandoned, without places). Every room:
--                         its game gets games.data.room and, if it had none,
--                         its time; one that never started leaves a line in
--                         rooms_unstarted
--   rooms_unstarted       rooms nobody got to start: no names, no code
--   admin_rooms           new: both, for the admin page
--   admin_game_info       same call; its games also say if they're `still`
--   admin_games           new variant with a filter
--   admin_fiesta          new: the parties, for the admin page's numbers
begin;

create table if not exists public.fiesta_progress (
  room_id    bigint primary key references public.rooms (id) on delete cascade,
  scores     jsonb not null,
  data       jsonb,
  updated_at timestamptz not null default now()
);
alter table public.fiesta_progress enable row level security;
revoke all on public.fiesta_progress from anon, authenticated;

-- What is taken from the main screen: the podium's scores and the party's
-- data, within reason
create or replace function public.fiesta_scores_ok(p_scores jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_scores is not null and jsonb_typeof(p_scores) = 'array' and jsonb_array_length(p_scores) <= 100;
$$;
revoke all on function public.fiesta_scores_ok(jsonb) from public, anon, authenticated;

create or replace function public.fiesta_data_or_null(p_data jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when p_data is not null and jsonb_typeof(p_data) = 'object'
                and octet_length(p_data::text) <= 32768 then p_data end;
$$;
revoke all on function public.fiesta_data_or_null(jsonb) from public, anon, authenticated;

create or replace function public.store_fiesta(p_room_id bigint, p_scores jsonb, p_data jsonb, p_state text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rooms%rowtype;
  v_data jsonb := public.fiesta_data_or_null(p_data);
  v_game bigint;
begin
  select * into r from public.rooms where id = p_room_id;
  insert into public.games (
    mode, difficulty, language, state, players, name, clan_id, room_code,
    score, rounds, duration_ms, build, platform, data, started_at
  )
  values (
    'fiesta', null, coalesce(r.language, 'es'), p_state,
    greatest(jsonb_array_length(p_scores), 1), r.name, r.clan_id, r.code,
    coalesce((select sum(least(greatest(coalesce((e->>'score')::integer, 0), 0), 1000000))
              from jsonb_array_elements(p_scores) e), 0),
    case when jsonb_typeof(v_data->'games') = 'array' then least(jsonb_array_length(v_data->'games'), 100) else 0 end,
    -- (up to a day: a party can wait a while on a screen)
    case when v_data->>'ms' ~ '^\d{1,8}$' and (v_data->>'ms')::integer between 1 and 86400000
         then (v_data->>'ms')::integer end,
    left(v_data->>'build', 40),
    case when v_data->>'platform' in ('mobile', 'desktop', 'mobile-pwa', 'desktop-pwa') then v_data->>'platform' end,
    case when v_data is not null then jsonb_build_object('fiesta', v_data - 'build' - 'platform') end,
    r.created_at
  )
  returning id into v_game;

  insert into public.game_players (game_id, seat, user_id, name, score, place)
  select v_game, (row_number() over (order by p.id) - 1)::smallint, p.user_id, p.name, s.score,
         -- (left halfway: nobody won it)
         case when p_state = 'finished' then (rank() over (order by s.score desc))::smallint end
  from (
    select (e->>'id')::bigint as id, least(greatest(coalesce((e->>'score')::integer, 0), 0), 1000000) as score
    from jsonb_array_elements(p_scores) e
  ) s
  join public.room_players p on p.id = s.id and p.room_id = r.id
  on conflict (game_id, seat) do nothing;
  return v_game;
end;
$$;
revoke all on function public.store_fiesta(bigint, jsonb, jsonb, text) from public, anon, authenticated;

create or replace function public.save_fiesta_result(p_code text, p_scores jsonb, p_data jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rooms%rowtype;
begin
  -- (locked: two calls at once save one result). Same trust as the other
  -- room RPCs (the room's code); only while the party is on, only the
  -- room's players, points within reason
  select * into r from public.rooms where code = p_code for update;
  if not found or coalesce(r.game_mode, '') <> 'fiesta' or r.archived_at is not null
     or r.state <> 'game' then
    return false;
  end if;
  if not public.fiesta_scores_ok(p_scores) then
    return false;
  end if;
  if exists (select 1 from public.games g where g.room_code = r.code and g.started_at >= r.created_at) then
    return false;
  end if;
  perform public.store_fiesta(r.id, p_scores, p_data, 'finished');
  delete from public.fiesta_progress where room_id = r.id;
  return true;
end;
$$;

-- As far as the party has got. Same checks as its result
create or replace function public.save_fiesta_progress(p_code text, p_scores jsonb, p_data jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rooms%rowtype;
begin
  select * into r from public.rooms where code = p_code;
  if not found or coalesce(r.game_mode, '') <> 'fiesta' or r.archived_at is not null
     or r.state <> 'game' or not public.fiesta_scores_ok(p_scores) then
    return false;
  end if;
  insert into public.fiesta_progress as x (room_id, scores, data, updated_at)
  values (r.id, p_scores, public.fiesta_data_or_null(p_data), now())
  on conflict (room_id) do update
    set scores = excluded.scores, data = excluded.data, updated_at = now();
  return true;
end;
$$;
revoke all on function public.save_fiesta_progress(text, jsonb, jsonb) from public;
grant execute on function public.save_fiesta_progress(text, jsonb, jsonb) to anon, authenticated;

-- Rooms made and never started: when, what for, how many had come in
create table if not exists public.rooms_unstarted (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null,
  mode       text not null,
  language   text not null default 'es',
  -- (besides the host)
  guests     smallint not null default 0,
  waited_ms  bigint not null default 0,
  -- 'host': closed it; 'idle': left there
  how        text not null
);
create index if not exists rooms_unstarted_at_idx on public.rooms_unstarted (created_at desc);
alter table public.rooms_unstarted enable row level security;
revoke all on public.rooms_unstarted from anon, authenticated;

-- How a room went, before its rows go (null: it never started):
--   wait    ms from making it to its first round
--   play    ms from its first round to the last thing that happened in it
--   guests  players besides the host    late  came in with the game started
--   left    were out of it at the end
--   end     'finished' / 'host' (closed it) / 'idle' (nobody went on)
--   at      not finished: 'game' (in a round) / 'loading' / 'lobby'. Not in
--           FIESTA and SPRINT, whose only round is a dummy
create or replace function public.room_facts(p_room_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'wait', greatest(0, round(extract(epoch from (o.first_at - r.created_at)) * 1000))::bigint,
    'play', nullif(greatest(0, round(extract(epoch from (greatest(
              o.last_at, (select max(w.created_at) from public.room_words w where w.room_id = r.id)
            ) - o.first_at)) * 1000))::bigint, 0),
    'guests', p.guests, 'late', p.late, 'left', p.gone,
    'end', case r.state when 'lost' then 'finished' when 'closed' then 'host' else 'idle' end,
    'at', case when r.state = 'lost' or r.game_mode in ('fiesta', 'sprint') then null
               when z.finished_at is not null then 'lobby'
               when z.started_at is null then 'loading'
               else 'game' end
  ))
  from public.rooms r
  join lateral (
    select min(x.created_at) as first_at, max(greatest(x.created_at, x.finished_at)) as last_at
    from public.rounds x where x.room_id = r.id
  ) o on o.first_at is not null
  join lateral (
    select x.started_at, x.finished_at from public.rounds x where x.room_id = r.id order by x.id desc limit 1
  ) z on true
  cross join lateral (
    select count(*) as guests,
           -- (some seconds: someone who came in as it was starting)
           count(*) filter (where x.created_at > o.first_at + interval '10 seconds') as late,
           count(*) filter (where x.left_at is not null) as gone
    from public.room_players x
    where x.room_id = r.id and x.role is distinct from 'host'
  ) p
  where r.id = p_room_id;
$$;
revoke all on function public.room_facts(bigint) from public, anon, authenticated;

-- (same as in 20270117120000_close_left_games, plus the parties and how the
-- room went)
create or replace function public.close_and_archive_room(p_room_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state text;
  v_facts jsonb;
  x public.fiesta_progress%rowtype;
begin
  if not exists (select 1 from public.rounds where room_id = p_room_id)
     and exists (select 1 from public.rooms where id = p_room_id and state in ('room', 'closed')) then
    begin
      insert into public.rooms_unstarted (created_at, mode, language, guests, waited_ms, how)
      select r.created_at, coalesce(r.game_mode, 'infinite'), coalesce(r.language, 'es'),
             (select count(*) from public.room_players p where p.room_id = r.id and p.role is distinct from 'host'),
             greatest(0, extract(epoch from (public.room_last_activity(r.id) - r.created_at)) * 1000)::bigint,
             case when r.state = 'closed' then 'host' else 'idle' end
      from public.rooms r where r.id = p_room_id;
    exception when others then
      raise warning 'rooms_unstarted(%): %', p_room_id, sqlerrm;
    end;
    delete from public.room_words where room_id = p_room_id;
    delete from public.room_players where room_id = p_room_id;
    delete from public.rooms where id = p_room_id;
    return;
  end if;
  select state into v_state from public.rooms where id = p_room_id;
  begin
    v_facts := public.room_facts(p_room_id);
  exception when others then
    raise warning 'room_facts(%): %', p_room_id, sqlerrm;
  end;
  update public.rooms set state = 'closed' where id = p_room_id and state not in ('lost', 'closed');
  delete from public.room_runs where room_id = p_room_id;
  -- A FIESTA whose podium didn't get here: what it had (before the players
  -- who left go: theirs are only in it). Whatever is wrong with it, the room
  -- is archived all the same
  delete from public.fiesta_progress where room_id = p_room_id returning * into x;
  if x.room_id is not null and not exists (
    select 1 from public.games g join public.rooms r on r.id = p_room_id
    where g.room_code = r.code and g.started_at >= r.created_at
  ) then
    begin
      perform public.store_fiesta(p_room_id, x.scores, x.data,
                                  case when v_state = 'lost' then 'finished' else 'abandoned' end);
    exception when others then
      raise warning 'fiesta_progress(%): %', p_room_id, sqlerrm;
    end;
  end if;
  -- Came in and left without doing anything: not one of its players
  delete from public.room_players p
  where p.room_id = p_room_id and p.left_at is not null and coalesce(p.score, 0) = 0
    and not exists (select 1 from public.room_words w where w.player_id = p.id);
  perform public.archive_room(p_room_id);
  if v_facts is not null then
    update public.games g
    set data = coalesce(g.data, '{}'::jsonb) || jsonb_build_object('room', v_facts - 'play'),
        -- (up to a day, as everywhere)
        duration_ms = coalesce(g.duration_ms, least((v_facts->>'play')::bigint, 86400000)::integer)
    where g.id = (
      select y.id from public.games y join public.rooms r on r.id = p_room_id
      where y.room_code = r.code and y.started_at >= r.created_at - interval '1 minute'
      order by y.id desc limit 1
    );
  end if;
end;
$$;
revoke all on function public.close_and_archive_room(bigint) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Admin
-- -----------------------------------------------------------------------------
-- The games behind a number. p_filter, all optional: state, difficulty,
-- language, players ('single' / 'multi'), seats (how many played), who ('account' / 'guest' / 'room'),
-- platform, build (its first letters), level, days (the last ones, by the
-- calendar), last (the last ones, to this very hour), day,
-- hour, weekday (1 = Monday; Spanish time), name (part of it, or the room's
-- code), has (what games.data contains)
create or replace function public.admin_games(
  p_filter jsonb, p_user uuid default null, p_device text default null, p_mode text default null,
  p_before timestamptz default null, p_limit integer default 100
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  f jsonb := coalesce(p_filter, '{}'::jsonb);
  v_name text := nullif(trim(f->>'name'), '');
begin
  perform public.assert_admin();
  return (
    with picked as (
      select g.*,
             (select gp.seat from public.game_players gp
              where gp.game_id = g.id and p_user is not null and gp.user_id = p_user
              limit 1) as my_seat
      from public.games g
      where (p_user is null or g.user_id = p_user or g.id in (
               select gp.game_id from public.game_players gp where gp.user_id = p_user))
        and (p_device is null or (g.device_id = p_device and g.user_id is null))
        and (p_mode is null or g.mode = p_mode)
        and (p_before is null or g.started_at < p_before)
        and (f->>'state' is null or g.state = f->>'state')
        and (f->>'difficulty' is null or coalesce(g.difficulty, '') = f->>'difficulty')
        and (f->>'language' is null or g.language = f->>'language')
        and (f->>'players' is null
             or (f->>'players' = 'multi') = (g.players > 1 or g.room_code is not null))
        and (f->>'seats' is null or g.players = (f->>'seats')::integer)
        and (f->>'who' is null or f->>'who' = case when g.user_id is not null then 'account'
                                                   when g.device_id is not null then 'guest' else 'room' end)
        and (f->>'platform' is null or coalesce(g.platform, '?') = f->>'platform')
        and (f->>'build' is null or coalesce(left(g.build, 7), '?') = f->>'build')
        and (f->>'level' is null or g.level = (f->>'level')::integer)
        and (f->>'days' is null or g.started_at >=
               ((now() at time zone 'Europe/Madrid')::date - (f->>'days')::integer + 1)::timestamp at time zone 'Europe/Madrid')
        and (f->>'last' is null or g.started_at >= now() - make_interval(days => (f->>'last')::integer))
        and (f->>'day' is null or (g.started_at at time zone 'Europe/Madrid')::date = (f->>'day')::date)
        and (f->>'hour' is null
             or extract(hour from g.started_at at time zone 'Europe/Madrid') = (f->>'hour')::integer)
        and (f->>'weekday' is null
             or extract(isodow from g.started_at at time zone 'Europe/Madrid') = (f->>'weekday')::integer)
        and (f->'has' is null or g.data @> (f->'has'))
        and (v_name is null or g.name ilike '%' || v_name || '%' or g.room_code = upper(v_name)
             or exists (select 1 from public.game_players gp
                        where gp.game_id = g.id and gp.name ilike '%' || v_name || '%'))
      order by g.started_at desc
      limit least(greatest(coalesce(p_limit, 100), 1), 100)
    )
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', p.id, 'mode', p.mode, 'difficulty', p.difficulty, 'language', p.language,
      'state', p.state, 'players', p.players, 'name', p.name, 'room', p.room_code,
      'score', p.score, 'level', p.level, 'rounds', p.rounds, 'perfects', p.perfects,
      'won', p.won, 'duration_ms', p.duration_ms, 'challenge', p.challenge_number,
      'started_at', p.started_at, 'user_id', p.user_id, 'device_id', p.device_id,
      'platform', p.platform,
      'removed', case when coalesce(p.data ? 'removed', false) then true end,
      'my_score', gp.score, 'my_place', gp.place
    )) order by p.started_at desc), '[]'::jsonb)
    from picked p
    left join public.game_players gp on gp.game_id = p.id and gp.seat = p.my_seat
  );
end;
$$;
revoke all on function public.admin_games(jsonb, uuid, text, text, timestamptz, integer) from public, anon;
grant execute on function public.admin_games(jsonb, uuid, text, text, timestamptz, integer) to authenticated;

-- FIESTA's parties, newest first (p_language null: every language)
create or replace function public.admin_fiesta(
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
      'id', g.id, 'at', g.started_at, 'language', g.language, 'state', g.state,
      'players', g.players, 'name', g.name, 'room', g.room_code, 'ms', g.duration_ms,
      'fiesta', g.data->'fiesta',
      'seats', (select jsonb_agg(jsonb_build_object('n', gp.name, 's', gp.score) order by gp.score desc, gp.seat)
                from public.game_players gp where gp.game_id = g.id)
    )) order by g.started_at desc), '[]'::jsonb)
    from (
      select * from public.games x
      where x.mode = 'fiesta' and (p_language is null or x.language = p_language)
        and x.started_at > now() - make_interval(days => least(greatest(coalesce(p_days, 90), 1), 3650))
      order by x.started_at desc
      limit least(greatest(coalesce(p_limit, 1000), 1), 3000)
    ) g
  );
end;
$$;
revoke all on function public.admin_fiesta(text, integer, integer) from public, anon;
grant execute on function public.admin_fiesta(text, integer, integer) to authenticated;

-- Rooms: the ones played (their games) and the ones that never started
create or replace function public.admin_rooms(
  p_language text default null, p_days integer default 90, p_limit integer default 3000
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 90), 1), 3650));
  v_limit integer := least(greatest(coalesce(p_limit, 3000), 1), 10000);
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'played', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'id', g.id, 'mode', g.mode, 'state', g.state, 'players', g.players,
               'ms', g.duration_ms, 'room', g.data->'room')) order by g.started_at desc)
      from (
        select * from public.games x
        where x.room_code is not null and x.started_at > v_since
          and (p_language is null or x.language = p_language)
        order by x.started_at desc
        limit v_limit
      ) g
    ), '[]'::jsonb),
    'unstarted', coalesce((
      select jsonb_agg(jsonb_build_object('mode', u.mode, 'guests', u.guests, 'ms', u.waited_ms, 'how', u.how)
                       order by u.created_at desc)
      from (
        select * from public.rooms_unstarted x
        where x.created_at > v_since and (p_language is null or x.language = p_language)
        order by x.created_at desc
        limit v_limit
      ) u
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_rooms(text, integer, integer) from public, anon;
grant execute on function public.admin_rooms(text, integer, integer) to authenticated;

-- (as in 20270110120000_admin_game_info; new: `still`, nothing has moved in it
-- for hours: the page was closed and it's waiting to be gone on with)
create or replace function public.admin_game_info(
  p_language text default 'es', p_days integer default 90, p_limit integer default 3000
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 90), 1), 3650));
  v_limit integer := least(greatest(coalesce(p_limit, 3000), 1), 10000);
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'babel', coalesce((
      select jsonb_agg(x.row)
      from (
        (select jsonb_build_object(
                  'ended', 'finished', 'diff', s.difficulty, 'players', s.players,
                  'won', s.won, 'level', s.level, 'score', s.score, 'ms', s.duration_ms,
                  'boss', s.details->'boss', 'cards', s.details->'cards',
                  'log', s.details->'log', 'floors', s.details->'floors'
                ) as row, s.created_at as at
         from public.run_scores s
         where s.mode = 'babel' and s.language = coalesce(p_language, 'es') and s.created_at > v_since
         order by s.created_at desc
         limit v_limit)
        union all
        (select jsonb_build_object(
                  'ended', 'abandoned', 'diff', g.difficulty, 'players', 'single',
                  'won', false, 'level', (g.data->'info'->'babel'->>'floor')::integer, 'score', g.score,
                  'ms', g.duration_ms, 'boss', g.data->'info'->'babel'->'boss',
                  'cards', g.data->'info'->'babel'->'cards', 'log', g.data->'info'->'babel'->'log',
                  'floors', g.data->'info'->'babel'->'floors', 'exit', g.data->'info'->'exit'
                ) as row, g.started_at as at
         from public.games g
         where g.mode = 'babel' and g.state = 'abandoned' and g.room_code is null
           and g.language = coalesce(p_language, 'es') and g.started_at > v_since
           and g.data->'info' ? 'babel'
         order by g.started_at desc
         limit v_limit)
      ) x
    ), '[]'::jsonb),
    'games', coalesce((
      select jsonb_agg(y.row)
      from (
        select jsonb_build_object(
                 'mode', g.mode, 'diff', g.difficulty, 'state', g.state, 'level', g.level,
                 'rounds', g.rounds, 'ms', g.duration_ms,
                 'info', (g.data->'info') - 'babel',
                 'still', g.updated_at < now() - interval '3 hours'
               ) as row
        from public.games g
        where g.room_code is null and g.language = coalesce(p_language, 'es')
          and g.started_at > v_since and g.data ? 'info'
        order by g.started_at desc
        limit v_limit
      ) y
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_game_info(text, integer, integer) from public, anon;
grant execute on function public.admin_game_info(text, integer, integer) to authenticated;

commit;
