-- Daily challenge, rebuilt: everyone plays exactly the same board, in
-- Spanish and in English.
--
--   daily_boards              one board per day and language, whole (letters,
--                             marked tiles, every shuffle, golden word,
--                             hints). No public read: only today's, by RPC.
--                             Its rows are NOT here (the repository is
--                             public): npm run daily:boards makes them.
--   get_daily_board           today's
--   insert_daily_board_score  saves a game; only each player's first one of
--                             a challenge ranks (rooms.daily_first)
--   get_daily_result          the player's own ranked game, if they played
--   get_daily_board_ranking   by challenge and language
--
-- The old challenge (daily_challenges and its functions) stays for older
-- apps; its games have daily_first null and the two never share a ranking.

-- ── 1. Tables ───────────────────────────────────────────────

create table if not exists public.daily_boards (
  language         text not null check (language in ('es', 'en')),
  challenge_number integer not null check (challenge_number > 0),
  difficulty       text not null check (difficulty in ('easy', 'medium', 'hard')),
  time_seconds     integer not null check (time_seconds between 30 and 300),
  board            jsonb not null check (jsonb_typeof(board) = 'object'),
  primary key (language, challenge_number)
);
alter table public.daily_boards enable row level security;
revoke all on table public.daily_boards from public, anon, authenticated;

-- true: this player's first game of the challenge (it ranks) · false: a
-- later one (practice) · null: not a game of daily_boards
alter table public.rooms add column if not exists daily_first boolean;

-- ── 2. Today's challenge ────────────────────────────────────

-- #1 was on 30 January 2026; a new one at 0:00 UTC, the same moment for
-- everyone (as get_daily_challenge)
create or replace function public.daily_number()
returns integer
language sql
stable
set search_path = ''
as $$
  select ((now() at time zone 'UTC')::date - date '2026-01-30') + 1;
$$;

create or replace function public.get_daily_board(p_language text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lang text := case when p_language = 'en' then 'en' else 'es' end;
  v_number integer := public.daily_number();
  v_count integer;
  v public.daily_boards%rowtype;
begin
  select * into v from public.daily_boards b
  where b.language = v_lang and b.challenge_number = v_number;
  if not found then
    -- No more boards made: an old one comes back, as today's
    select count(*) into v_count from public.daily_boards b
    where b.language = v_lang and b.challenge_number < v_number;
    if v_count = 0 then
      return null;
    end if;
    insert into public.daily_boards (language, challenge_number, difficulty, time_seconds, board)
    select b.language, v_number, b.difficulty, b.time_seconds, b.board
    from public.daily_boards b
    where b.language = v_lang and b.challenge_number < v_number
    order by b.challenge_number
    offset v_number % v_count
    limit 1
    on conflict do nothing;
    select * into v from public.daily_boards b
    where b.language = v_lang and b.challenge_number = v_number;
  end if;
  return jsonb_build_object(
    'challenge_number', v.challenge_number, 'language', v.language,
    'difficulty', v.difficulty, 'time_seconds', v.time_seconds, 'board', v.board
  );
end;
$$;

-- ── 3. Scores ───────────────────────────────────────────────

-- Place of a daily game: among those of its kind (first games of
-- daily_boards, or the old challenge's). A practice game has none.
create or replace function public.stats_daily_rank(p_room public.rooms)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_room.daily_first is false then null else 1 + count(*)::integer end
  from public.rooms r
  where r.difficulty = 'daily'
    and r.challenge_number = p_room.challenge_number
    and r.language = p_room.language
    and r.daily_first is not distinct from p_room.daily_first
    and (
      r.score > p_room.score
      or (r.score = p_room.score and coalesce(r.rounds, 0) < coalesce(p_room.rounds, 0))
      or (r.score = p_room.score and coalesce(r.rounds, 0) = coalesce(p_room.rounds, 0)
          and r.created_at < p_room.created_at)
    );
$$;

-- A player's ranked game of a challenge: a clan's, an account's, or a
-- guest's on that device with that name. No API access
create or replace function public.daily_ranked_game(
  p_clan uuid, p_user uuid, p_device text, p_name text,
  p_challenge_number integer, p_language text
)
returns setof public.rooms
language sql
stable
security definer
set search_path = ''
as $$
  select x.* from public.rooms x
  where x.difficulty = 'daily' and x.daily_first
    and x.challenge_number = p_challenge_number and x.language = p_language
    and case
          when p_clan is not null then x.clan_id = p_clan
          when p_user is not null then x.user_id = p_user
          else x.clan_id is null and x.user_id is null
               and x.device_id is not distinct from p_device and x.name = p_name
        end
  order by x.created_at, x.id
  limit 1;
$$;

-- p_time_elapsed: seconds until the last word found (it breaks the ties).
-- Returns {first, place, players}: does it rank, where, among how many
create or replace function public.insert_daily_board_score(
  p_name text, p_score integer, p_challenge_number integer, p_language text,
  p_time_elapsed integer, p_perfects integer, p_created_at timestamptz,
  p_device_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lang text := case when p_language = 'en' then 'en' else 'es' end;
  v_device text := nullif(left(btrim(p_device_id), 64), '');
  v record;
  v_first boolean;
  r public.rooms%rowtype;
begin
  if p_challenge_number > public.daily_number() or not exists (
    select 1 from public.daily_boards b
    where b.language = v_lang and b.challenge_number = p_challenge_number
  ) then
    raise exception 'invalid challenge';
  end if;
  select * into v from public.solo_identity(p_name);
  -- (two at once from the same player: one after the other)
  perform pg_advisory_xact_lock(hashtextextended(
    concat_ws(':', 'daily', v_lang, p_challenge_number,
              coalesce(v.o_clan::text, v.o_user::text, v_device || '/' || v.o_name, v.o_name)), 0));
  v_first := not exists (
    select 1 from public.daily_ranked_game(
      v.o_clan, v.o_user, v_device, v.o_name, p_challenge_number, v_lang)
  );
  insert into public.rooms (
    name, score, level, difficulty, language, created_at, rounds, perfects,
    state, players, challenge_number, user_id, device_id, clan_id, daily_first
  )
  values (
    v.o_name, greatest(coalesce(p_score, 0), 0), 1, 'daily', v_lang,
    least(coalesce(p_created_at, now()), now()), greatest(coalesce(p_time_elapsed, 0), 0),
    least(greatest(coalesce(p_perfects, 0), 0), 1), 'lost', 'single',
    p_challenge_number, v.o_user, v_device, v.o_clan, v_first
  )
  returning * into r;
  return jsonb_build_object(
    'first', v_first,
    'place', public.stats_daily_rank(r),
    'players', (select count(*) from public.rooms x
                where x.difficulty = 'daily' and x.daily_first
                  and x.challenge_number = p_challenge_number and x.language = v_lang)
  );
end;
$$;

-- Has this player played it? Their ranked game: {score, place, players};
-- null if not (or if the name can't be theirs)
create or replace function public.get_daily_result(
  p_name text, p_challenge_number integer, p_language text, p_device_id text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_lang text := case when p_language = 'en' then 'en' else 'es' end;
  v record;
  r public.rooms%rowtype;
begin
  begin
    select * into v from public.solo_identity(p_name);
  exception when others then
    return null;
  end;
  select * into r from public.daily_ranked_game(
    v.o_clan, v.o_user, nullif(left(btrim(p_device_id), 64), ''), v.o_name,
    p_challenge_number, v_lang);
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'score', r.score,
    'place', public.stats_daily_rank(r),
    'players', (select count(*) from public.rooms x
                where x.difficulty = 'daily' and x.daily_first
                  and x.challenge_number = p_challenge_number and x.language = v_lang)
  );
end;
$$;

create or replace function public.get_daily_board_ranking(p_challenge_number integer, p_language text)
returns table(
  name text,
  score numeric,
  time_elapsed numeric,
  created_at timestamptz,
  user_id uuid,
  clan_id uuid
)
language sql
stable
set search_path = ''
as $$
  select r.name, r.score, r.rounds, r.created_at, r.user_id, r.clan_id
  from public.rooms r
  where r.difficulty = 'daily'
    and r.daily_first
    and r.challenge_number = p_challenge_number
    and r.language = case when p_language = 'en' then 'en' else 'es' end
    -- (a guest's game that passed to an account which had played too: the
    -- first of the two)
    and not exists (
      select 1 from public.rooms o
      where r.user_id is not null and o.user_id = r.user_id
        and o.difficulty = 'daily' and o.daily_first
        and o.challenge_number = r.challenge_number and o.language = r.language
        and (o.created_at, o.id) < (r.created_at, r.id)
    )
  order by r.score desc, r.rounds asc, r.created_at asc
  limit 50;
$$;

-- Older apps' ranking: only their own games
create or replace function public.get_daily_challenge_ranking_v2(p_challenge_number integer)
returns table(
  name text,
  score numeric,
  time_elapsed numeric,
  created_at timestamptz,
  is_first_attempt boolean,
  user_id uuid,
  clan_id uuid
)
language sql
stable
set search_path = ''
as $$
  select
    r.name,
    r.score,
    r.rounds as time_elapsed,
    r.created_at,
    (r.created_at = (
      select min(r2.created_at)
      from public.rooms r2
      where r2.name = r.name
        and r2.challenge_number = p_challenge_number
        and r2.daily_first is null
        and date(r2.created_at) = current_date
    )) as is_first_attempt,
    r.user_id,
    r.clan_id
  from public.rooms r
  where r.difficulty = 'daily'
    and r.daily_first is null
    and r.challenge_number = p_challenge_number
    and date(r.created_at) = current_date
  order by r.score desc, r.rounds asc, r.created_at asc
  limit 50;
$$;

-- ── 4. History: difficulty and word of the new challenges ───

create or replace function public.games_from_rooms()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_daily boolean := new.difficulty = 'daily';
  v_diff text := new.difficulty;
begin
  -- Never in the way of a score: any error here is only a warning
  begin
    if v_daily and new.daily_first is not null then
      select b.difficulty into v_diff from public.daily_boards b
      where b.challenge_number = new.challenge_number and b.language = new.language;
    elsif v_daily then
      select d.difficulty into v_diff from public.daily_challenges d
      where d.challenge_number = new.challenge_number;
    end if;
    perform public.link_score_game(
      'rooms', new.id, case when v_daily then 'daily' else 'infinite' end, v_diff,
      coalesce(new.language, 'es'), new.name, new.user_id, new.device_id, new.clan_id,
      coalesce(new.score, 0)::integer, coalesce(new.level, 0)::integer,
      -- (daily: `rounds` is the time taken)
      case when v_daily then 1 else coalesce(new.rounds, 0)::integer end,
      coalesce(new.perfects, 0)::integer, false,
      case when v_daily then (coalesce(new.rounds, 0) * 1000)::integer end,
      new.challenge_number, coalesce(new.player_count, 1), null, new.created_at
    );
  exception when others then
    raise warning 'games_from_rooms: %', sqlerrm;
  end;
  return null;
end;
$$;

create or replace function public.get_my_games(
  p_mode text, p_before timestamptz, p_limit integer, p_preview boolean
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select g.id, null::smallint as seat
    from public.games g
    where g.user_id = auth.uid()
    union all
    select gp.game_id, gp.seat
    from public.game_players gp
    where gp.user_id = auth.uid()
  ),
  picked as (
    select g.*, m.seat
    from (select id, min(seat) as seat from mine group by id) m
    join public.games g on g.id = m.id
    where auth.uid() is not null
      and (p_mode is null or g.mode = p_mode)
      and (p_before is null or g.started_at < p_before)
      and not (g.state <> 'finished' and g.rounds = 0 and g.score = 0)
    order by g.started_at desc
    limit least(greatest(coalesce(p_limit, 30), 1), 100)
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id', p.id, 'mode', p.mode, 'difficulty', p.difficulty, 'language', p.language,
    'state', p.state, 'players', p.players, 'name', p.name, 'room', p.room_code,
    'score', p.score, 'level', p.level, 'rounds', p.rounds, 'perfects', p.perfects,
    'won', p.won, 'duration_ms', p.duration_ms, 'challenge', p.challenge_number,
    'started_at', p.started_at, 'clan_id', p.clan_id,
    'my_score', gp.score, 'my_place', gp.place,
    'preview', case when p_preview then nullif(jsonb_strip_nulls(jsonb_build_object(
      'podium', podium.list,
      'word', case when p.mode = 'daily'
                   then coalesce(p.data->'rounds'->0->>'w', db.board->>'word', dc.word) end,
      'found', words.found,
      'total', words.total
    )), '{}'::jsonb) end
  )) order by p.started_at desc), '[]'::jsonb)
  from picked p
  left join public.game_players gp on gp.game_id = p.id and gp.seat = p.seat
  -- The daily challenge's word (older games kept no rounds)
  left join public.daily_challenges dc
    on p_preview and p.mode = 'daily' and dc.challenge_number = p.challenge_number
  left join public.daily_boards db
    on p_preview and p.mode = 'daily' and db.challenge_number = p.challenge_number
   and db.language = p.language
  -- Rooms: the first three
  left join lateral (
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'n', x.name, 's', x.score,
             'me', case when x.user_id = auth.uid() then true end))
           order by x.place nulls last, x.score desc) as list
    from (
      select * from public.game_players x
      where x.game_id = p.id and not (x.host and x.score = 0)
      order by x.place nulls last, x.score desc
      limit 3
    ) x
    where p_preview and p.players > 1
  ) podium on true
  -- Words: found / to find (solo rounds)
  left join lateral (
    select
      (select sum(jsonb_array_length(r->'f'))::integer
       from jsonb_array_elements(coalesce(p.data->'rounds', '[]'::jsonb)) r
       where jsonb_typeof(r->'f') = 'array') as found,
      (select sum((r->>'n')::integer)::integer
       from jsonb_array_elements(coalesce(p.data->'rounds', '[]'::jsonb)) r
       where r->>'n' ~ '^\d+$') as total
    where p_preview and p.mode <> 'fiesta' and jsonb_typeof(p.data->'rounds') = 'array'
  ) words on true;
$$;

create or replace function public.get_my_game(p_id bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g public.games%rowtype;
  v_details jsonb;
begin
  select * into g from public.games where id = p_id;
  if not found or auth.uid() is null then
    return null;
  end if;
  if g.user_id is distinct from auth.uid() and not exists (
    select 1 from public.game_players gp where gp.game_id = g.id and gp.user_id = auth.uid()
  ) then
    return null;
  end if;
  if g.source = 'run_scores' then
    select s.details - 'log' into v_details from public.run_scores s where s.id = g.source_id;
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'id', g.id, 'mode', g.mode, 'difficulty', g.difficulty, 'language', g.language,
    'state', g.state, 'players', g.players, 'name', g.name, 'room', g.room_code,
    'score', g.score, 'level', g.level, 'rounds', g.rounds, 'perfects', g.perfects,
    'won', g.won, 'duration_ms', g.duration_ms, 'challenge', g.challenge_number,
    'started_at', g.started_at, 'clan_id', g.clan_id,
    'data', g.data, 'details', v_details,
    'word', case when g.mode = 'daily' then coalesce(g.data->'rounds'->0->>'w',
              (select db.board->>'word' from public.daily_boards db
               where db.challenge_number = g.challenge_number and db.language = g.language),
              (select dc.word from public.daily_challenges dc
               where dc.challenge_number = g.challenge_number)) end,
    'seats', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                'seat', gp.seat, 'name', gp.name, 'score', gp.score, 'place', gp.place,
                'host', case when gp.host then true end,
                'me', case when gp.user_id = auth.uid() then true end))
              order by gp.place nulls last, gp.seat)
              from public.game_players gp where gp.game_id = g.id)
  ));
end;
$$;

-- ── 5. Who can call them ────────────────────────────────────

revoke all on function public.get_daily_board(text) from public;
-- (Supabase gives new functions to anon and authenticated by default)
revoke all on function public.daily_ranked_game(uuid, uuid, text, text, integer, text) from public, anon, authenticated;
revoke all on function public.get_daily_result(text, integer, text, text) from public;
revoke all on function public.insert_daily_board_score(text, integer, integer, text, integer, integer, timestamptz, text) from public;
grant execute on function public.daily_number() to anon, authenticated;
grant execute on function public.get_daily_board(text) to anon, authenticated;
grant execute on function public.insert_daily_board_score(text, integer, integer, text, integer, integer, timestamptz, text) to anon, authenticated;
grant execute on function public.get_daily_result(text, integer, text, text) to anon, authenticated;
grant execute on function public.get_daily_board_ranking(integer, text) to anon, authenticated;
