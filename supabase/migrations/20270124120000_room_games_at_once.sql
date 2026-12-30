-- A room's game is in the history of everyone who played it as soon as it ends.
-- Until now its players and words only got there when the room was archived
-- (30 minutes after, and at most once an hour), so it was missing from their
-- history while the admin panel already listed it. Archiving goes on as before:
-- it empties the room later, when no screen needs it any more.
-- FIESTA and SPRINT already did it with their own result.
-- Additive: no signature changes, only two bodies (archive_room,
-- close_and_archive_room).
begin;

-- Each round of a room: board word, seconds, each seat's words and their
-- times (seat = order of entry)
create or replace function public.room_rounds_json(p_room_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with seats as (
    select p.id, (row_number() over (order by p.id) - 1)::integer as seat
    from public.room_players p where p.room_id = p_room_id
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
  where o.room_id = p_room_id;
$$;
revoke all on function public.room_rounds_json(bigint) from public, anon, authenticated;

-- The finished game of a room, with its players and words. INFINITO and
-- BABEL: the game comes with its score (run_scores), sent at the same time as
-- the room is closed; whichever gets here second does it (the room's lock
-- makes them wait for each other). CLASICO: the game is made here
create or replace function public.record_room_game(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rooms%rowtype;
  v_mode text;
  v_game bigint;
  v_rounds jsonb;
  v_players integer;
begin
  select * into r from public.rooms where code = p_code order by id desc limit 1 for update;
  if not found or r.state <> 'lost' or r.archived_at is not null or r.discarded then
    return;
  end if;
  v_mode := coalesce(r.game_mode, 'infinite');
  if v_mode not in ('infinite', 'arcade', 'babel') then
    return;
  end if;

  select g.id into v_game
  from public.games g
  where g.room_code = r.code and g.started_at >= r.created_at - interval '1 minute'
  order by g.id desc
  limit 1;
  if v_game is null and v_mode <> 'infinite' then
    return;
  end if;
  if exists (select 1 from public.game_players p where p.game_id = v_game) then
    return;
  end if;

  v_rounds := public.room_rounds_json(r.id);
  select count(*) into v_players
  from public.room_players p
  where p.room_id = r.id and (p.role is distinct from 'host' or coalesce(p.score, 0) > 0);

  if v_game is null then
    insert into public.games (
      mode, difficulty, language, state, players, name, user_id, clan_id,
      room_code, score, level, rounds, perfects, data, source, source_id,
      started_at, updated_at
    )
    values (
      v_mode, r.difficulty, coalesce(r.language, 'es'), 'finished',
      greatest(v_players, 1), r.name, null, r.clan_id, r.code,
      coalesce(r.score, 0)::integer, coalesce(r.level, 0)::integer,
      least(greatest(coalesce(r.rounds, 0)::integer, coalesce(jsonb_array_length(v_rounds), 0)), 32767),
      least(coalesce(r.perfects, 0)::integer, 32767),
      case when v_rounds is not null then jsonb_build_object('rounds', v_rounds) end,
      'rooms', r.id, r.created_at, coalesce(r.updated_at, r.created_at)
    )
    on conflict (source, source_id) where source_id is not null do nothing
    returning id into v_game;
    if v_game is null then
      return;
    end if;
  elsif v_rounds is not null then
    update public.games
    set data = coalesce(data, '{}'::jsonb) || jsonb_build_object('rounds', v_rounds),
        players = greatest(players, v_players)
    where id = v_game;
  end if;

  -- (seats counted with everyone, like the words; someone who came in and
  -- left without doing anything keeps the number but isn't a player)
  insert into public.game_players (game_id, seat, user_id, name, score, place, host)
  select v_game, s.seat, s.user_id, s.name, s.score,
         case when s.counts then (rank() over (partition by s.counts order by s.score desc))::smallint end,
         s.role = 'host'
  from (
    select x.*, (x.role is distinct from 'host' or x.score > 0) as counts
    from (
      select p.id, p.user_id, p.name, coalesce(p.score, 0)::integer as score, p.role, p.left_at,
             (row_number() over (order by p.id) - 1)::smallint as seat
      from public.room_players p
      where p.room_id = r.id
    ) x
    where x.left_at is null or x.score > 0
       or exists (select 1 from public.room_words w where w.player_id = x.id)
  ) s
  on conflict (game_id, seat) do nothing;
end;
$$;
revoke all on function public.record_room_game(text) from public, anon, authenticated;

-- Never in the way of the end of a game: any error is only a warning, and the
-- room still gets there when it's archived
create or replace function public.record_room_game_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    if tg_table_name = 'rooms' then
      perform public.record_room_game(new.code);
    else
      perform public.record_room_game(new.details->>'room');
    end if;
  exception when others then
    raise warning 'record_room_game: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.record_room_game_trigger() from public, anon, authenticated;

drop trigger if exists room_game_recorded on public.rooms;
create trigger room_game_recorded
  after update of state on public.rooms
  for each row
  when (new.code is not null and new.state = 'lost' and old.state is distinct from new.state)
  execute function public.record_room_game_trigger();

-- (after games_from_run_scores, which makes the game: triggers go by name)
drop trigger if exists room_game_recorded on public.run_scores;
create trigger room_game_recorded
  after insert on public.run_scores
  for each row
  when (new.players = 'multi' and new.details->>'room' is not null)
  execute function public.record_room_game_trigger();

CREATE OR REPLACE FUNCTION public.archive_room(p_room_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.rooms%rowtype;
  v_mode text;
  v_rounds jsonb;
  v_round_count integer;
  v_players integer;
  v_game bigint;
  v_fiesta boolean;
  v_recorded boolean;
begin
  select * into r from public.rooms where id = p_room_id for update;
  if not found or r.code is null or r.archived_at is not null then
    return;
  end if;
  v_mode := coalesce(r.game_mode, 'infinite');
  if v_mode not in ('infinite', 'arcade', 'babel', 'fiesta', 'relampago', 'sprint') then
    v_mode := 'infinite';
  end if;

  -- (a FIESTA they chose not to keep: nothing of it in the history)
  if r.discarded then
    delete from public.room_words where room_id = r.id;
    delete from public.rounds where room_id = r.id;
    update public.rooms set archived_at = now() where id = r.id;
    return;
  end if;

  select count(*) into v_round_count from public.rounds where room_id = r.id;

  -- Never started: nothing to keep
  if r.state = 'room' and v_round_count = 0 then
    delete from public.room_words where room_id = r.id;
    delete from public.room_players where room_id = r.id;
    delete from public.rooms where id = r.id;
    return;
  end if;

  v_rounds := public.room_rounds_json(r.id);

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

  -- Already in the history since it ended (record_room_game): its players
  -- stay as they were; its rounds, again, with any word that came late
  v_recorded := v_mode in ('infinite', 'arcade', 'babel')
    and exists (select 1 from public.game_players p where p.game_id = v_game);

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
  if v_game is not null and not v_fiesta and not v_recorded then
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
$function$;

CREATE OR REPLACE FUNCTION public.close_and_archive_room(p_room_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- (not if the game is already in the history: its seats are numbered with
  -- them, see record_room_game)
  delete from public.room_players p
  where p.room_id = p_room_id and p.left_at is not null and coalesce(p.score, 0) = 0
    and not exists (
      select 1 from public.rooms r
      join public.games g on g.room_code = r.code and g.started_at >= r.created_at - interval '1 minute'
      join public.game_players gp on gp.game_id = g.id
      where r.id = p_room_id and r.game_mode in ('infinite', 'arcade', 'babel'))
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
$function$;

-- The ones that ended and were still waiting for it
do $$
declare
  v_code text;
begin
  for v_code in
    select code from public.rooms
    where code is not null and state = 'lost' and archived_at is null
  loop
    begin
      perform public.record_room_game(v_code);
    exception when others then
      raise warning 'record_room_game(%): %', v_code, sqlerrm;
    end;
  end loop;
end;
$$;

commit;
