-- SPRINT: a new game mode (id 'sprint'), alone and in rooms.
--
-- Additive, same signatures (only bodies and checks change):
--   1. run_scores and games accept the mode 'sprint' (its ranking is read
--      with get_run_top_scores_by_score, like INFINITO's).
--   2. create_room_with_host and start_game accept it.
--   3. New save_sprint_result: a room's end, the players, their points and
--      the levels played, with everyone's words.
--   4. archive_room: SPRINT's rounds and players come with
--      save_sprint_result (the database only has a dummy round). Without it
--      (the host left halfway) the game stays as abandoned, with no places.
-- (admin.word_rounds stays without it: a level ends before its board is
--  done, so the words not found say nothing.)

begin;

-- 1. Modes accepted
do $$
declare
  c record;
begin
  for c in
    select rel.relname, con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname in ('run_scores', 'games')
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%mode%'
      and pg_get_constraintdef(con.oid) ilike '%babel%'
  loop
    execute format('alter table public.%I drop constraint %I', c.relname, c.conname);
  end loop;
end;
$$;

alter table public.run_scores
  add constraint run_scores_mode_check
  check (mode in ('babel', 'relampago', 'arcade', 'sprint'));
alter table public.games
  add constraint games_mode_check
  check (mode in ('infinite', 'daily', 'arcade', 'babel', 'fiesta', 'relampago', 'sprint'));

-- 2. Rooms and games of the new mode
create or replace function public.create_room_with_host(
  p_code text, p_host_name text, p_difficulty text, p_room_name text,
  p_game_mode text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room_id bigint;
  v_host_player_id bigint;
  v record;
  v_room_name text;
  v_clan uuid;
  v_mode text := coalesce(nullif(btrim(p_game_mode), ''), 'infinite');
begin
  if v_mode not in ('infinite', 'arcade', 'babel', 'relampago', 'fiesta', 'sprint') then
    raise exception 'Unknown game mode';
  end if;

  select * into v from public.player_identity(p_host_name);
  v_room_name := coalesce(nullif(btrim(p_room_name), ''), v.o_name);
  -- Group name: free, the host's own, or one of the host's clans
  perform public.assert_name_usable(v_room_name);
  if nullif(btrim(p_room_name), '') is not null then
    v_clan := public.member_clan_by_name(v_room_name);
    if v_clan is not null then
      select c.name into v_room_name from public.clans c where c.id = v_clan;
    end if;
  end if;

  insert into public.rooms(code, state, players, name, difficulty, game_mode, clan_id)
  values (p_code, 'room', 'multi', v_room_name, p_difficulty, v_mode, v_clan)
  returning id into v_room_id;

  insert into public.room_players(room_id, name, role, score, user_id)
  values (v_room_id, v.o_name, 'host', 0, v.o_user)
  returning id into v_host_player_id;

  return json_build_object(
    'room_id', v_room_id,
    'code', p_code,
    'state', 'room',
    'players', 'multi',
    'host_player_id', v_host_player_id,
    'host_name', v.o_name,
    'name', v_room_name,
    'difficulty', p_difficulty,
    'game_mode', v_mode,
    'clan_id', v_clan
  );
exception
  when unique_violation then
    raise exception 'Room code already exists';
end;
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
  if p_mode not in ('infinite', 'daily', 'arcade', 'babel', 'relampago', 'sprint') then
    raise exception 'invalid mode';
  end if;
  if auth.uid() is null and coalesce(btrim(p_device_id), '') = '' then
    raise exception 'no player';
  end if;

  perform public.log_access(p_device_id);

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

-- 3. A room's end
-- By player id → by seat (whoever isn't one of the game's players goes)
create or replace function public.sprint_by_seat(p_by_id jsonb, p_seats jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_by_id) = 'object' then (
    select jsonb_object_agg(p_seats->>e.key, e.value)
    from jsonb_each(p_by_id) e
    where p_seats ? e.key
  ) end;
$$;
revoke all on function public.sprint_by_seat(jsonb, jsonb) from public, anon, authenticated;

-- p_kind: 'versus' (everyone's points and place; its game is made here) or
-- 'coop' (what each one gave: the game came with the group's score).
-- p_scores: [{ id: room player id, score, level }]
-- p_rounds: the levels played, by player id; kept by seat in
--   games.data.rounds, as the other rooms' (p = words, ts = their ms):
--   w board word, n words on it, g words asked for, x words tried that
--   weren't there; e / s = how long it took and its points (COOPERATIVO),
--   es / ps = the same for each seat (VERSUS: only who got there)
-- games.data.sprint: { kind, levels: { seat: level } } (stays when the
--   rounds of old games are dropped)
create or replace function public.save_sprint_result(
  p_code text, p_kind text, p_scores jsonb,
  p_rounds jsonb default null, p_duration_ms integer default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rooms%rowtype;
  v_game bigint;
  v_seats jsonb;
  v_levels jsonb;
  v_rounds jsonb;
  v_ms integer := case when p_duration_ms between 1 and 7200000 then p_duration_ms end;
begin
  -- (locked: two calls at once save one result). Same trust as the other
  -- room RPCs: the room's code, only while it's being played, only its
  -- players, points within reason
  select * into r from public.rooms where code = p_code for update;
  if not found or coalesce(r.game_mode, '') <> 'sprint' or r.archived_at is not null
     or r.state <> 'game' or p_kind is null or p_kind not in ('versus', 'coop') then
    return false;
  end if;
  if p_scores is null or jsonb_typeof(p_scores) <> 'array' or jsonb_array_length(p_scores) > 100 then
    return false;
  end if;

  select g.id into v_game
  from public.games g
  where g.room_code = r.code and g.started_at >= r.created_at - interval '1 minute'
  order by g.id desc
  limit 1;
  if v_game is not null and exists (select 1 from public.game_players p where p.game_id = v_game) then
    return false;
  end if;
  if p_kind = 'versus' and v_game is not null then
    return false;
  end if;
  if p_kind = 'coop' and v_game is null then
    return false;
  end if;

  if p_kind = 'versus' then
    insert into public.games (
      mode, difficulty, language, state, players, name, clan_id, room_code,
      score, level, duration_ms, started_at
    )
    select 'sprint', r.difficulty, coalesce(r.language, 'es'), 'finished',
      greatest(jsonb_array_length(p_scores), 1), r.name, r.clan_id, r.code,
      coalesce(max(least(greatest(coalesce((e->>'score')::integer, 0), 0), 1000000)), 0),
      coalesce(max(least(greatest(coalesce((e->>'level')::integer, 1), 1), 1000)), 1),
      v_ms,
      -- (when it was played, not when the room was made)
      greatest(r.created_at, now() - make_interval(secs => coalesce(v_ms, 0) / 1000.0))
    from jsonb_array_elements(p_scores) e
    returning id into v_game;
  end if;

  insert into public.game_players (game_id, seat, user_id, name, score, place, host)
  select v_game, (row_number() over (order by p.id) - 1)::smallint, p.user_id, p.name,
         s.score,
         case when p_kind = 'versus' then (rank() over (order by s.score desc))::smallint end,
         p.role = 'host'
  from (
    select (e->>'id')::bigint as id, least(greatest(coalesce((e->>'score')::integer, 0), 0), 1000000) as score
    from jsonb_array_elements(p_scores) e
  ) s
  join public.room_players p on p.id = s.id and p.room_id = r.id
  on conflict (game_id, seat) do nothing;

  -- How it went. Whatever is wrong with it, the result above stays
  begin
    select jsonb_object_agg(x.id::text, x.seat), jsonb_object_agg(x.seat::text, x.level)
      into v_seats, v_levels
    from (
      select p.id, row_number() over (order by p.id) - 1 as seat,
             least(greatest(coalesce((e->>'level')::integer, 1), 1), 1000) as level
      from jsonb_array_elements(p_scores) e
      join public.room_players p on p.id = (e->>'id')::bigint and p.room_id = r.id
    ) x;

    if jsonb_typeof(p_rounds) = 'array' and jsonb_array_length(p_rounds) <= 50
       and octet_length(p_rounds::text) <= 262144 then
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'w', left(o->>'w', 15),
               'n', case when jsonb_typeof(o->'n') = 'number' then o->'n' end,
               'g', case when jsonb_typeof(o->'g') = 'number' then o->'g' end,
               'e', case when jsonb_typeof(o->'e') = 'number' then o->'e' end,
               's', case when jsonb_typeof(o->'s') = 'number' then o->'s' end,
               'p', public.sprint_by_seat(o->'p', v_seats),
               'ts', public.sprint_by_seat(o->'ts', v_seats),
               'x', public.sprint_by_seat(o->'x', v_seats),
               'es', public.sprint_by_seat(o->'es', v_seats),
               'ps', public.sprint_by_seat(o->'ps', v_seats)
             )) order by i)
        into v_rounds
      from jsonb_array_elements(p_rounds) with ordinality as t(o, i)
      where jsonb_typeof(o) = 'object' and o->>'w' is not null;
    end if;

    update public.games g
    set data = coalesce(g.data, '{}'::jsonb)
          || jsonb_build_object('sprint', jsonb_strip_nulls(jsonb_build_object(
               'kind', p_kind,
               -- (COOPERATIVO: one level for all, the game's)
               'levels', case when p_kind = 'versus' then v_levels end)))
          || case when v_rounds is not null then jsonb_build_object('rounds', v_rounds) else '{}'::jsonb end,
        rounds = greatest(g.rounds, coalesce(jsonb_array_length(v_rounds), 0))
    where g.id = v_game;
  exception when others then
    raise warning 'save_sprint_result: %', sqlerrm;
  end;

  return true;
end;
$$;
grant execute on function public.save_sprint_result(text, text, jsonb, jsonb, integer) to anon, authenticated;

-- 4. Archiving its rooms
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
  if v_mode not in ('infinite', 'arcade', 'babel', 'fiesta', 'relampago', 'sprint') then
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

  -- Each round: board word, seconds, each seat's words and their times
  with seats as (
    select p.id, (row_number() over (order by p.id) - 1)::integer as seat
    from public.room_players p where p.room_id = r.id
  )
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'w', o.current_word,
           't', o.duration_seconds,
           'p', x.words,
           'ts', x.times,
           'e', case when o.finished_at is not null then
                  greatest(0, round(extract(epoch from (o.finished_at - coalesce(o.started_at, o.created_at))) * 1000))::bigint
                end
         )) order by o.id)
    into v_rounds
  from public.rounds o
  left join lateral (
    select jsonb_object_agg(y.seat::text, y.words) as words,
           jsonb_object_agg(y.seat::text, y.times) as times
    from (select s.seat,
                 jsonb_agg(w.word order by w.id) as words,
                 jsonb_agg(greatest(0, round(extract(epoch from
                   (w.created_at - coalesce(o.started_at, o.created_at))) * 1000))::bigint
                   order by w.id) as times
          from public.room_words w
          join seats s on s.id = w.player_id
          where w.round_id = o.id and w.status = 'correct'
          group by s.seat) y
  ) x on true
  where o.room_id = r.id;

  -- SPRINT: the room's round is a dummy (its boards go between the devices)
  if v_mode = 'sprint' then
    v_rounds := null;
  end if;

  select count(*) into v_players
  from public.room_players p
  where p.room_id = r.id and (p.role is distinct from 'host' or coalesce(p.score, 0) > 0);

  -- BABEL / INFINITO rooms: the game came with its score (run_scores);
  -- FIESTA: with save_fiesta_result; SPRINT: with save_sprint_result
  select g.id into v_game
  from public.games g
  where g.room_code = r.code and g.started_at >= r.created_at - interval '1 minute'
  order by g.id desc
  limit 1;
  v_fiesta := (v_mode = 'fiesta' and v_game is not null)
    or (v_mode = 'sprint' and exists (select 1 from public.game_players p where p.game_id = v_game));

  if v_game is null then
    if v_round_count > 0 or r.state = 'lost' then
      insert into public.games (
        mode, difficulty, language, state, players, name, user_id, clan_id,
        room_code, score, level, rounds, perfects, data, source, source_id,
        started_at, updated_at
      )
      values (
        v_mode, r.difficulty, coalesce(r.language, 'es'),
        case when r.state = 'lost' and v_mode <> 'sprint' then 'finished' else 'abandoned' end,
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

  -- Players (FIESTA's and SPRINT's came with their result)
  if v_game is not null and not v_fiesta then
    insert into public.game_players (game_id, seat, user_id, name, score, place, host)
    select v_game, s.seat, s.user_id, s.name, s.score,
           -- (SPRINT with no result: all at 0, nobody won)
           case when s.counts and v_mode <> 'sprint'
                then (rank() over (partition by s.counts order by s.score desc))::smallint end,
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
revoke all on function public.archive_room(bigint) from public, anon, authenticated;

commit;
