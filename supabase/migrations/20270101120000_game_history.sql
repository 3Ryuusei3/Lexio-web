-- =============================================================================
-- Game history (every finished or left game, every mode) and a smaller database
-- =============================================================================
-- Additive: new tables and functions; the old RPCs keep their signatures and
-- the rankings keep reading `rooms` / `run_scores` as before.
--
--   games          one row per game (solo: the player; room: the group)
--   game_players   one row per player of a room game (seat = order of entry)
--
-- How rows get there:
--   * solo, new app: start_game when the game starts, update_game after each
--     round (its words, compact) and at the end (finished / abandoned)
--   * any score saved (insert_score_with_next_id, insert_daily_challenge_score,
--     insert_run_score, old apps too): a trigger links it to the player's game
--     in progress, or creates the game when there is none
--   * rooms: once over (or left for 2 days) run_maintenance archives them: the
--     words of each round go into games.data and room_words / rounds rows are
--     deleted (they were 90 % of the database)
--   * FIESTA: save_fiesta_result at the podium
--
-- games.data (jsonb, the only part that grows):
--   rounds   [{ w: board word, f: [words found], n: words to find }]   solo
--            [{ w, t: seconds, p: { "<seat>": [words found] } }]       room
--   current  { w, f }   the round being played (sent when the page hides)
--   fiesta   { list, count, games: [{ g, t, p }] }
-- When the database passes SIZE_LIMIT, run_maintenance drops `rounds` of the
-- oldest games (the summary stays): the database can't fill up by itself.
-- Guests have no history screen, but their games are kept (device_id); they
-- join the account created on that device (claim_device_scores).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------
create table if not exists public.games (
  id               bigint generated always as identity primary key,
  mode             text not null
                   check (mode in ('infinite', 'daily', 'arcade', 'babel', 'fiesta', 'relampago')),
  difficulty       text,
  language         text not null default 'es',
  state            text not null default 'playing'
                   check (state in ('playing', 'finished', 'abandoned')),
  players          smallint not null default 1,
  name             text,
  user_id          uuid references auth.users(id) on delete set null,
  device_id        text,
  clan_id          uuid references public.clans(id) on delete set null,
  room_code        text,
  score            integer not null default 0,
  level            integer not null default 0,
  rounds           smallint not null default 0,
  perfects         smallint not null default 0,
  won              boolean not null default false,
  duration_ms      integer,
  challenge_number integer,
  data             jsonb,
  -- The ranking row it went to ('rooms' / 'run_scores')
  source           text check (source in ('rooms', 'run_scores')),
  source_id        bigint,
  -- App version (Vercel commit) and where it was played:
  -- mobile / desktop, with -pwa when installed
  build            text,
  platform         text,
  started_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create unique index if not exists games_source_idx
  on public.games (source, source_id) where source_id is not null;
create index if not exists games_user_idx
  on public.games (user_id, started_at desc) where user_id is not null;
create index if not exists games_device_idx
  on public.games (device_id, started_at desc) where device_id is not null;
create index if not exists games_room_idx
  on public.games (room_code) where room_code is not null;
create index if not exists games_playing_idx
  on public.games (updated_at) where state = 'playing';

create table if not exists public.game_players (
  game_id  bigint not null references public.games(id) on delete cascade,
  seat     smallint not null,
  user_id  uuid references auth.users(id) on delete set null,
  name     text,
  score    integer not null default 0,
  -- 1 = first of the room (ties share it)
  place    smallint,
  host     boolean not null default false,
  primary key (game_id, seat)
);
create index if not exists game_players_user_idx
  on public.game_players (user_id) where user_id is not null;

-- Last run of the periodic jobs
create table if not exists public.maintenance_runs (
  job    text primary key,
  ran_at timestamptz not null
);

-- No public read: the history is only read through its RPCs
alter table public.games enable row level security;
alter table public.game_players enable row level security;
alter table public.maintenance_runs enable row level security;

-- -----------------------------------------------------------------------------
-- 2. Smaller database
-- -----------------------------------------------------------------------------
-- room_words: (room_id, round_id, word) is already unique, so these two only
-- took space (2.2 MB of its 4 MB of indexes). The old submit_word (3
-- arguments, very old apps) used the first one: same function, new arbiter.
create or replace function public.submit_word(p_code text, p_player_id bigint, p_word text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room record;
  v_round record;
  v_row record;
begin
  select id, code, state from public.rooms where code = p_code into v_room;
  if not found then
    raise exception 'Room not found';
  end if;
  if v_room.state <> 'game' then
    raise exception 'Room not in game';
  end if;

  select id, room_id from public.rounds
  where room_id = v_room.id
  order by id desc
  limit 1
  into v_round;
  if not found then
    raise exception 'No active round';
  end if;

  insert into public.room_words(room_id, round_id, player_id, word, status)
  values (v_room.id, v_round.id, p_player_id, lower(p_word), 'pending')
  on conflict (room_id, round_id, word) do nothing
  returning id, room_id, round_id, player_id, word, status
  into v_row;

  return json_build_object(
    'id', v_row.id,
    'room_id', v_room.id,
    'round_id', v_round.id,
    'player_id', p_player_id,
    'word', p_word,
    'status', coalesce(v_row.status, 'pending')
  );
end;
$$;

drop index if exists public.room_words_unique_player_round_word;
drop index if exists public.room_words_unique_round_correct;

-- requests: two indexes were there twice
drop index if exists public.idx_requests_state;
drop index if exists public.idx_requests_created_at;

-- -----------------------------------------------------------------------------
-- 3. Helpers
-- -----------------------------------------------------------------------------
-- The caller is the game's player: its account, or its device
create or replace function public.game_is_mine(g public.games, p_device_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (auth.uid() is not null and g.user_id = auth.uid())
      or (coalesce(btrim(p_device_id), '') <> '' and g.device_id = btrim(p_device_id));
$$;

-- Rounds sent by the app, checked and trimmed: an array of objects, at most
-- 50 at a time, 300 words a round, 64 KB in all (else nothing is kept)
create or replace function public.game_clean_rounds(p_rounds jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when p_rounds is null or jsonb_typeof(p_rounds) <> 'array' then '[]'::jsonb
    when jsonb_array_length(p_rounds) > 50 or octet_length(p_rounds::text) > 65536 then '[]'::jsonb
    else coalesce((
      select jsonb_agg(r order by i)
      from jsonb_array_elements(p_rounds) with ordinality as e(r, i)
      where jsonb_typeof(r) = 'object'
        and (r->'f' is null or (jsonb_typeof(r->'f') = 'array' and jsonb_array_length(r->'f') <= 300))
    ), '[]'::jsonb)
  end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Solo games: start, rounds, end
-- -----------------------------------------------------------------------------
-- A game its score already made, not yet with rounds (an offline game whose
-- score got there first, or one that started offline): the one that ended
-- after this run started. Its rounds go there instead of a second game.
create or replace function public.game_scored_since(
  p_mode text, p_difficulty text, p_language text, p_device_id text,
  p_challenge integer, p_since timestamptz, p_until timestamptz default null
)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select g.id
  from public.games g
  where g.source is not null and g.data is null and g.room_code is null
    and g.mode = p_mode
    and g.difficulty is not distinct from p_difficulty
    and g.language = p_language
    and (g.challenge_number is not distinct from p_challenge or p_mode <> 'daily')
    -- (this device's: a game of the account on another device isn't this one)
    and case when coalesce(btrim(p_device_id), '') <> ''
             then g.device_id = btrim(p_device_id)
             else auth.uid() is not null and g.user_id = auth.uid() end
    and g.started_at >= p_since - interval '1 minute'
    and g.started_at <= coalesce(p_until, now())
  order by g.started_at asc
  limit 1;
$$;

create or replace function public.start_game(
  p_mode text, p_difficulty text, p_language text, p_name text, p_device_id text,
  p_challenge_number integer default null,
  p_rounds jsonb default null,
  p_score integer default 0, p_level integer default 0,
  p_round_count integer default 0, p_perfects integer default 0,
  p_build text default null, p_platform text default null,
  p_started_at timestamptz default null, p_duration_ms integer default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_id bigint;
  v_rounds jsonb := public.game_clean_rounds(p_rounds);
  v_lang text := coalesce(nullif(left(p_language, 8), ''), 'es');
  v_diff text := left(p_difficulty, 16);
  -- (an offline game sent later keeps its date; nothing odd)
  v_start timestamptz := case
    when p_started_at between now() - interval '30 days' and now() + interval '5 minutes'
    then least(p_started_at, now()) else now() end;
begin
  if p_mode not in ('infinite', 'daily', 'arcade', 'babel', 'relampago') then
    raise exception 'invalid mode';
  end if;
  if auth.uid() is null and coalesce(btrim(p_device_id), '') = '' then
    raise exception 'no player';
  end if;

  -- Sent late (offline): maybe its score already made the game
  if jsonb_array_length(v_rounds) > 0 or v_start < now() - interval '1 minute' then
    v_id := public.game_scored_since(p_mode, v_diff, v_lang, p_device_id, p_challenge_number, v_start,
      -- (scored while this game was being played: from its start to its end)
      case when p_duration_ms > 0 then v_start + make_interval(secs => p_duration_ms / 1000.0) + interval '10 minutes' end);
    if v_id is not null then
      update public.games set
        data = case when jsonb_array_length(v_rounds) > 0 then jsonb_build_object('rounds', v_rounds) end,
        started_at = v_start,
        build = coalesce(build, left(p_build, 40)),
        platform = coalesce(platform, left(p_platform, 20)),
        user_id = coalesce(user_id, auth.uid()),
        updated_at = now()
      where id = v_id;
      perform public.run_maintenance();
      return v_id;
    end if;
  end if;

  select * into v from public.solo_identity(p_name);
  insert into public.games (
    mode, difficulty, language, name, user_id, device_id, clan_id,
    challenge_number, score, level, rounds, perfects, data, build, platform,
    started_at, updated_at
  )
  values (
    p_mode, v_diff, v_lang,
    v.o_name, auth.uid(), nullif(left(btrim(p_device_id), 64), ''), v.o_clan,
    p_challenge_number, greatest(coalesce(p_score, 0), 0), greatest(coalesce(p_level, 0), 0),
    least(greatest(coalesce(p_round_count, 0), 0), 32767),
    least(greatest(coalesce(p_perfects, 0), 0), 32767),
    case when jsonb_array_length(v_rounds) > 0 then jsonb_build_object('rounds', v_rounds) end,
    left(p_build, 40), left(p_platform, 20), v_start, now()
  )
  returning id into v_id;

  perform public.run_maintenance();
  return v_id;
end;
$$;

-- Rounds played, the round being played and the totals; p_state ends it
-- ('finished' / 'abandoned'). A game left and picked up again (saved game)
-- is 'playing' again. Totals don't change once a score is linked (the
-- ranking's are the good ones).
create or replace function public.update_game(
  p_id bigint, p_device_id text,
  p_rounds jsonb default null, p_current jsonb default null,
  p_score integer default null, p_level integer default null,
  p_round_count integer default null, p_perfects integer default null,
  p_duration_ms integer default null, p_won boolean default null,
  p_state text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.games%rowtype;
  v_rounds jsonb := public.game_clean_rounds(p_rounds);
  v_data jsonb;
  v_state text := coalesce(p_state, 'playing');
begin
  if v_state not in ('playing', 'finished', 'abandoned') then
    raise exception 'invalid state';
  end if;
  select * into g from public.games where id = p_id for update;
  -- (room games are archived from the room, never sent by an app)
  if not found or g.room_code is not null or not public.game_is_mine(g, p_device_id) then
    return false;
  end if;
  -- A finished game stays finished
  if g.state = 'finished' then
    v_state := 'finished';
  end if;

  v_data := coalesce(g.data, '{}'::jsonb);
  if jsonb_array_length(v_rounds) > 0
     and jsonb_array_length(coalesce(v_data->'rounds', '[]'::jsonb)) < 1000 then
    v_data := jsonb_set(v_data, '{rounds}', coalesce(v_data->'rounds', '[]'::jsonb) || v_rounds);
  end if;
  if p_current is not null and jsonb_typeof(p_current) = 'object'
     and octet_length(p_current::text) <= 16384 and v_state = 'playing' then
    v_data := jsonb_set(v_data, '{current}', p_current);
  else
    v_data := v_data - 'current';
  end if;

  update public.games set
    data = nullif(v_data, '{}'::jsonb),
    state = v_state,
    score = case when g.source is null and p_score is not null then greatest(p_score, 0) else score end,
    level = case when g.source is null and p_level is not null then greatest(p_level, 0) else level end,
    rounds = case when g.source is null and p_round_count is not null
                  then least(greatest(p_round_count, 0), 32767) else rounds end,
    perfects = case when g.source is null and p_perfects is not null
                    then least(greatest(p_perfects, 0), 32767) else perfects end,
    duration_ms = case when g.source is null and p_duration_ms is not null
                       then greatest(p_duration_ms, 0) else duration_ms end,
    won = case when g.source is null and p_won is not null then p_won else won end,
    -- a guest that signed in during the game: the game is the account's
    user_id = coalesce(user_id, auth.uid()),
    updated_at = now()
  where id = p_id;

  perform public.run_maintenance();
  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Scores → games (trigger, also for old apps)
-- -----------------------------------------------------------------------------
-- The player's game it belongs to: without a score, of that mode, difficulty
-- and language, of its account or device, touched in the last 2 days, the
-- last one started before the score was played.
-- None: the game is created (an old app, or one that started offline).
create or replace function public.link_score_game(
  p_source text, p_source_id bigint, p_mode text, p_difficulty text,
  p_language text, p_name text, p_user uuid, p_device text, p_clan uuid,
  p_score integer, p_level integer, p_rounds integer, p_perfects integer,
  p_won boolean, p_duration_ms integer, p_challenge integer, p_players integer,
  p_room_code text, p_played_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  if p_players <= 1 and (p_user is not null or p_device is not null) then
    select g.id into v_id
    from public.games g
    where g.source is null
      and g.room_code is null
      and g.mode = p_mode
      and g.state <> 'abandoned'
      and g.difficulty is not distinct from p_difficulty
      and g.language = p_language
      and (g.challenge_number is not distinct from p_challenge or p_mode <> 'daily')
      and g.updated_at > now() - interval '2 days'
      -- (the one that started just before it was played: two games played
      -- offline, sent together, each get their own score)
      and g.started_at <= coalesce(p_played_at, now()) + interval '1 minute'
      and ((p_user is not null and g.user_id = p_user)
        or (p_device is not null and g.device_id = p_device))
    order by g.started_at desc
    limit 1
    for update;
  end if;

  if v_id is not null then
    update public.games set
      source = p_source, source_id = p_source_id, state = 'finished',
      name = p_name, clan_id = p_clan, score = p_score, level = p_level,
      rounds = least(coalesce(p_rounds, rounds), 32767),
      perfects = least(coalesce(p_perfects, perfects), 32767),
      won = coalesce(p_won, false), duration_ms = coalesce(p_duration_ms, duration_ms),
      challenge_number = p_challenge, data = case when data is null then null else data - 'current' end,
      updated_at = now()
    where id = v_id;
  else
    insert into public.games (
      mode, difficulty, language, state, players, name, user_id, device_id,
      clan_id, room_code, score, level, rounds, perfects, won, duration_ms,
      challenge_number, source, source_id, started_at, updated_at
    )
    values (
      p_mode, p_difficulty, p_language, 'finished', greatest(coalesce(p_players, 1), 1),
      p_name, p_user, p_device, p_clan, p_room_code, p_score, p_level,
      least(coalesce(p_rounds, 0), 32767), least(coalesce(p_perfects, 0), 32767),
      coalesce(p_won, false), p_duration_ms, p_challenge, p_source, p_source_id,
      coalesce(p_played_at, now()), coalesce(p_played_at, now())
    )
    on conflict (source, source_id) where source_id is not null do nothing;
  end if;
end;
$$;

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
    if v_daily then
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

drop trigger if exists games_from_rooms on public.rooms;
create trigger games_from_rooms
  after insert on public.rooms
  for each row
  when (new.code is null and new.state = 'lost')
  execute function public.games_from_rooms();

create or replace function public.games_from_run_scores()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_played timestamptz;
begin
  begin
    begin
      v_played := (new.details->>'playedAt')::timestamptz;
    exception when others then
      v_played := null;
    end;
    perform public.link_score_game(
      'run_scores', new.id, new.mode, new.difficulty, new.language, new.name,
      new.user_id, new.device_id, new.clan_id, new.score, new.level,
      coalesce(case when new.details->>'rounds' ~ '^\d+$' then (new.details->>'rounds')::integer end,
               jsonb_array_length(case when jsonb_typeof(new.details->'floors') = 'array'
                                       then new.details->'floors' end)),
      case when new.details->>'perfects' ~ '^\d+$' then (new.details->>'perfects')::integer end,
      new.won, new.duration_ms, null,
      case when new.players = 'multi'
           then greatest(coalesce(jsonb_array_length(
                  case when jsonb_typeof(new.details->'players') = 'array'
                       then new.details->'players' end), 1), 1)
           else 1 end,
      case when new.players = 'multi' then new.details->>'room' end,
      coalesce(v_played, new.created_at)
    );
  exception when others then
    raise warning 'games_from_run_scores: %', sqlerrm;
  end;
  return null;
end;
$$;

drop trigger if exists games_from_run_scores on public.run_scores;
create trigger games_from_run_scores
  after insert on public.run_scores
  for each row
  execute function public.games_from_run_scores();

-- -----------------------------------------------------------------------------
-- 6. Rooms → games (archive), then their words go
-- -----------------------------------------------------------------------------
create or replace function public.archive_room(p_room_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rooms%rowtype;
  v_mode text;
  v_rounds jsonb;
  v_round_count integer;
  v_players integer;
  v_game bigint;
  v_fiesta boolean;
begin
  select * into r from public.rooms where id = p_room_id for update;
  if not found or r.code is null or r.archived_at is not null then
    return;
  end if;
  v_mode := coalesce(r.game_mode, 'infinite');
  if v_mode not in ('infinite', 'arcade', 'babel', 'fiesta', 'relampago') then
    v_mode := 'infinite';
  end if;

  select count(*) into v_round_count from public.rounds where room_id = r.id;

  -- Never started: nothing to keep
  if r.state = 'room' and v_round_count = 0 then
    delete from public.room_words where room_id = r.id;
    delete from public.room_players where room_id = r.id;
    delete from public.rooms where id = r.id;
    return;
  end if;

  -- Each round: board word, seconds and each seat's words
  with seats as (
    select p.id, (row_number() over (order by p.id) - 1)::integer as seat
    from public.room_players p where p.room_id = r.id
  )
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'w', o.current_word,
           't', o.duration_seconds,
           'p', (select jsonb_object_agg(x.seat::text, x.words)
                 from (select s.seat, jsonb_agg(w.word order by w.id) as words
                       from public.room_words w
                       join seats s on s.id = w.player_id
                       where w.round_id = o.id and w.status = 'correct'
                       group by s.seat) x)
         )) order by o.id)
    into v_rounds
  from public.rounds o
  where o.room_id = r.id;

  select count(*) into v_players
  from public.room_players p
  where p.room_id = r.id and (p.role is distinct from 'host' or coalesce(p.score, 0) > 0);

  -- BABEL / INFINITO rooms: the game came with its score (run_scores);
  -- FIESTA: with save_fiesta_result
  select g.id into v_game
  from public.games g
  where g.room_code = r.code and g.started_at >= r.created_at - interval '1 minute'
  order by g.id desc
  limit 1;
  v_fiesta := v_mode = 'fiesta' and v_game is not null;

  if v_game is null then
    if v_round_count > 0 or r.state = 'lost' then
      insert into public.games (
        mode, difficulty, language, state, players, name, user_id, clan_id,
        room_code, score, level, rounds, perfects, data, source, source_id,
        started_at, updated_at
      )
      values (
        v_mode, r.difficulty, coalesce(r.language, 'es'),
        case when r.state = 'lost' then 'finished' else 'abandoned' end,
        greatest(v_players, 1), r.name, null, r.clan_id, r.code,
        coalesce(r.score, 0)::integer, coalesce(r.level, 0)::integer,
        least(greatest(coalesce(r.rounds, 0)::integer, v_round_count), 32767),
        least(coalesce(r.perfects, 0)::integer, 32767),
        case when v_rounds is not null then jsonb_build_object('rounds', v_rounds) end,
        'rooms', r.id, r.created_at, coalesce(r.updated_at, r.created_at)
      )
      on conflict (source, source_id) where source_id is not null do nothing
      returning id into v_game;
    end if;
  elsif v_rounds is not null then
    update public.games
    set data = coalesce(data, '{}'::jsonb) || jsonb_build_object('rounds', v_rounds),
        players = greatest(players, v_players)
    where id = v_game;
  end if;

  -- Players (FIESTA's came with its result)
  if v_game is not null and not v_fiesta then
    insert into public.game_players (game_id, seat, user_id, name, score, place, host)
    select v_game, s.seat, s.user_id, s.name, s.score,
           case when s.counts then (rank() over (partition by s.counts order by s.score desc))::smallint end,
           s.role = 'host'
    from (
      select p.user_id, p.name, coalesce(p.score, 0)::integer as score, p.role,
             (row_number() over (order by p.id) - 1)::smallint as seat,
             (p.role is distinct from 'host' or coalesce(p.score, 0) > 0) as counts
      from public.room_players p
      where p.room_id = r.id
    ) s
    on conflict (game_id, seat) do nothing;
  end if;

  delete from public.room_words where room_id = r.id;
  delete from public.rounds where room_id = r.id;
  update public.rooms set archived_at = now() where id = r.id;
end;
$$;

-- Rooms over for half an hour, or left for 2 days
create or replace function public.archive_rooms(p_limit integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_n integer := 0;
begin
  for v_id in
    select r.id from public.rooms r
    where r.code is not null
      and r.archived_at is null
      and ((r.state = 'lost' and coalesce(r.updated_at, r.created_at) < now() - interval '30 minutes')
        or coalesce(r.updated_at, r.created_at) < now() - interval '2 days')
    order by r.id
    limit p_limit
  loop
    perform public.archive_room(v_id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. FIESTA: the podium
-- -----------------------------------------------------------------------------
-- p_scores: [{ id: room player id, score }]; p_data: { list, count, games }
create or replace function public.save_fiesta_result(p_code text, p_scores jsonb, p_data jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rooms%rowtype;
  v_game bigint;
begin
  -- (locked: two calls at once save one result). Same trust as the other
  -- room RPCs (the room's code); only while the party is on, only the
  -- room's players, points within reason
  select * into r from public.rooms where code = p_code for update;
  if not found or coalesce(r.game_mode, '') <> 'fiesta' or r.archived_at is not null
     or r.state <> 'game' then
    return false;
  end if;
  if p_scores is null or jsonb_typeof(p_scores) <> 'array' or jsonb_array_length(p_scores) > 100 then
    return false;
  end if;
  if exists (select 1 from public.games g where g.room_code = r.code and g.started_at >= r.created_at) then
    return false;
  end if;

  insert into public.games (
    mode, difficulty, language, state, players, name, clan_id, room_code,
    score, data, started_at
  )
  values (
    'fiesta', null, coalesce(r.language, 'es'), 'finished',
    greatest(jsonb_array_length(p_scores), 1), r.name, r.clan_id, r.code,
    coalesce((select sum(least(greatest(coalesce((e->>'score')::integer, 0), 0), 1000000))
              from jsonb_array_elements(p_scores) e), 0),
    case when p_data is not null and jsonb_typeof(p_data) = 'object'
              and octet_length(p_data::text) <= 32768
         then jsonb_build_object('fiesta', p_data) end,
    r.created_at
  )
  returning id into v_game;

  insert into public.game_players (game_id, seat, user_id, name, score, place)
  select v_game, (row_number() over (order by p.id) - 1)::smallint, p.user_id, p.name,
         s.score, (rank() over (order by s.score desc))::smallint
  from (
    select (e->>'id')::bigint as id, least(greatest(coalesce((e->>'score')::integer, 0), 0), 1000000) as score
    from jsonb_array_elements(p_scores) e
  ) s
  join public.room_players p on p.id = s.id and p.room_id = r.id
  on conflict (game_id, seat) do nothing;

  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. Housekeeping (at most once an hour, from the game RPCs)
-- -----------------------------------------------------------------------------
-- SIZE_LIMIT: past 350 MB (the free plan has 500), the oldest games lose
-- their words. To change it: a migration that replaces this function.
create or replace function public.run_maintenance()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not pg_try_advisory_xact_lock(hashtext('lexio:maintenance')) then
    return;
  end if;
  update public.maintenance_runs set ran_at = now()
  where job = 'history' and ran_at < now() - interval '1 hour';
  if not found then
    insert into public.maintenance_runs (job, ran_at) values ('history', now())
    on conflict (job) do nothing;
    if not found then
      return;
    end if;
  end if;

  begin
    perform public.archive_rooms(25);

    -- Games no one went on with
    update public.games set state = 'abandoned'
    where state = 'playing' and updated_at < now() - interval '2 days';

    if pg_database_size(current_database()) > 350 * 1024 * 1024 then
      update public.games set data = nullif(data - 'rounds' - 'current', '{}'::jsonb)
      where id in (
        select id from public.games
        where data ? 'rounds' and state <> 'playing'
        order by id
        limit 2000
      );
    end if;
  exception when others then
    raise warning 'run_maintenance: %', sqlerrm;
  end;
end;
$$;

-- -----------------------------------------------------------------------------
-- 9. Reading the history (accounts)
-- -----------------------------------------------------------------------------
-- Newest first, p_limit at a time (p_before: started_at of the last one
-- read). Games started and left without a round aren't listed.
create or replace function public.get_my_games(
  p_mode text default null, p_before timestamptz default null, p_limit integer default 30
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
    'my_score', gp.score, 'my_place', gp.place
  )) order by p.started_at desc), '[]'::jsonb)
  from picked p
  left join public.game_players gp on gp.game_id = p.id and gp.seat = p.seat;
$$;

-- One game whole: rounds and words, the room's players, BABEL's details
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
    'seats', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                'seat', gp.seat, 'name', gp.name, 'score', gp.score, 'place', gp.place,
                'host', case when gp.host then true end,
                'me', case when gp.user_id = auth.uid() then true end))
              order by gp.place nulls last, gp.seat)
              from public.game_players gp where gp.game_id = g.id)
  ));
end;
$$;

-- -----------------------------------------------------------------------------
-- 10. Autosave (solo): the saved game is written over at every lobby
-- -----------------------------------------------------------------------------
-- Only over a saved game of the same run (data.runId) or none: a game saved
-- from another browser isn't lost.
create or replace function public.autosave_game(
  p_mode text, p_data jsonb, p_run text, p_device_id text default null
)
returns boolean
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
  if p_data is null or jsonb_typeof(p_data) <> 'object' or coalesce(p_run, '') = ''
     or p_data->>'runId' is distinct from p_run then
    raise exception 'invalid data';
  end if;
  if octet_length(p_data::text) > 512 * 1024 then
    raise exception 'saved game too large';
  end if;
  if v_uid is null and v_device = '' then
    raise exception 'no player';
  end if;

  if v_uid is not null then
    insert into public.saved_games as s (user_id, device_id, mode, data)
    values (v_uid, nullif(v_device, ''), p_mode, p_data)
    on conflict (user_id, mode) where user_id is not null
    do update set data = excluded.data, saved_at = now()
      where s.data->>'runId' = p_run
    returning id into v_id;
  else
    insert into public.saved_games as s (user_id, device_id, mode, data)
    values (null, v_device, p_mode, p_data)
    on conflict (device_id, mode) where user_id is null
    do update set data = excluded.data, saved_at = now()
      where s.data->>'runId' = p_run
    returning id into v_id;
  end if;
  return v_id is not null;
end;
$$;

-- The run's saved game goes (it ended, or was left)
create or replace function public.drop_saved_game(
  p_mode text, p_run text, p_device_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_device text := left(coalesce(p_device_id, ''), 64);
begin
  if coalesce(p_run, '') = '' then
    return;
  end if;
  if v_uid is not null then
    delete from public.saved_games g
    where g.user_id = v_uid and g.mode = p_mode and g.data->>'runId' = p_run;
  end if;
  if v_device <> '' then
    delete from public.saved_games g
    where g.user_id is null and g.device_id = v_device and g.mode = p_mode
      and g.data->>'runId' = p_run;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 11. Guest games join the account (same signature, games too)
-- -----------------------------------------------------------------------------
create or replace function public.claim_device_scores(p_device_id text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_prof public.profiles%rowtype;
  v_rooms integer;
  v_runs integer;
begin
  if v_uid is null or coalesce(btrim(p_device_id), '') = '' then
    return 0;
  end if;
  select * into v_prof from public.profiles where id = v_uid;
  if not found then
    return 0;
  end if;

  update public.rooms
    set user_id = v_uid, name = v_prof.name
    where device_id = p_device_id and user_id is null and players = 'single'
      and public.name_key(name) = v_prof.name_key;
  get diagnostics v_rooms = row_count;

  update public.run_scores
    set user_id = v_uid, name = v_prof.name
    where device_id = p_device_id and user_id is null and players = 'single'
      and public.name_key(name) = v_prof.name_key;
  get diagnostics v_runs = row_count;

  update public.games
    set user_id = v_uid,
        name = case when clan_id is null then v_prof.name else name end
    where device_id = p_device_id and user_id is null and room_code is null
      and public.name_key(name) = v_prof.name_key;

  return v_rooms + v_runs;
end;
$$;

-- -----------------------------------------------------------------------------
-- 12. Permissions
-- -----------------------------------------------------------------------------
revoke all on function public.game_is_mine(public.games, text) from public, anon, authenticated;
revoke all on function public.game_clean_rounds(jsonb) from public, anon, authenticated;
revoke all on function public.game_scored_since(text, text, text, text, integer, timestamptz, timestamptz)
  from public, anon, authenticated;
revoke all on function public.link_score_game(text, bigint, text, text, text, text, uuid, text, uuid,
  integer, integer, integer, integer, boolean, integer, integer, integer, text, timestamptz)
  from public, anon, authenticated;
revoke all on function public.games_from_rooms() from public, anon, authenticated;
revoke all on function public.games_from_run_scores() from public, anon, authenticated;
revoke all on function public.archive_room(bigint) from public, anon, authenticated;
revoke all on function public.archive_rooms(integer) from public, anon, authenticated;
revoke all on function public.run_maintenance() from public, anon, authenticated;

grant execute on function public.start_game(text, text, text, text, text, integer, jsonb,
  integer, integer, integer, integer, text, text, timestamptz, integer) to anon, authenticated;
grant execute on function public.update_game(bigint, text, jsonb, jsonb, integer, integer,
  integer, integer, integer, boolean, text) to anon, authenticated;
grant execute on function public.save_fiesta_result(text, jsonb, jsonb) to anon, authenticated;
grant execute on function public.get_my_games(text, timestamptz, integer) to authenticated;
grant execute on function public.get_my_game(bigint) to authenticated;
grant execute on function public.autosave_game(text, jsonb, text, text) to anon, authenticated;
grant execute on function public.drop_saved_game(text, text, text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 13. What was already there
-- -----------------------------------------------------------------------------
-- Solo scores (CLÁSICO and daily) and run scores, oldest first
insert into public.games (
  mode, difficulty, language, state, players, name, user_id, device_id, clan_id,
  score, level, rounds, perfects, duration_ms, challenge_number, source, source_id,
  started_at, updated_at
)
select
  case when r.difficulty = 'daily' then 'daily' else 'infinite' end,
  case when r.difficulty = 'daily' then d.difficulty else r.difficulty end,
  coalesce(r.language, 'es'), 'finished', coalesce(r.player_count, 1), r.name,
  r.user_id, r.device_id, r.clan_id,
  coalesce(r.score, 0)::integer, coalesce(r.level, 0)::integer,
  case when r.difficulty = 'daily' then 1 else least(coalesce(r.rounds, 0), 32767)::integer end,
  least(coalesce(r.perfects, 0), 32767)::integer,
  case when r.difficulty = 'daily' then (coalesce(r.rounds, 0) * 1000)::integer end,
  r.challenge_number, 'rooms', r.id, r.created_at, r.created_at
from public.rooms r
left join public.daily_challenges d on d.challenge_number = r.challenge_number
where r.code is null and r.state = 'lost'
order by r.id
on conflict (source, source_id) where source_id is not null do nothing;

insert into public.games (
  mode, difficulty, language, state, players, name, user_id, device_id, clan_id,
  room_code, score, level, rounds, perfects, won, duration_ms, source, source_id,
  started_at, updated_at
)
select
  s.mode, s.difficulty, s.language, 'finished',
  case when s.players = 'multi' and jsonb_typeof(s.details->'players') = 'array'
       then greatest(jsonb_array_length(s.details->'players'), 1) else 1 end,
  s.name, s.user_id, s.device_id, s.clan_id,
  case when s.players = 'multi' then s.details->>'room' end,
  s.score, s.level,
  least(coalesce(case when s.details->>'rounds' ~ '^\d+$' then (s.details->>'rounds')::integer end,
                 case when jsonb_typeof(s.details->'floors') = 'array'
                      then jsonb_array_length(s.details->'floors') end, 0), 32767),
  least(coalesce(case when s.details->>'perfects' ~ '^\d+$' then (s.details->>'perfects')::integer end, 0), 32767),
  s.won, s.duration_ms, 'run_scores', s.id,
  coalesce(case when s.details->>'playedAt' ~ '^\d{4}-' then (s.details->>'playedAt')::timestamptz end,
           s.created_at),
  s.created_at
from public.run_scores s
order by s.id
on conflict (source, source_id) where source_id is not null do nothing;

-- Rooms already over: archived now (their words go into the history)
do $$
begin
  while public.archive_rooms(200) > 0 loop
    null;
  end loop;
end;
$$;

insert into public.maintenance_runs (job, ran_at) values ('history', now())
on conflict (job) do update set ran_at = excluded.ran_at;

commit;
