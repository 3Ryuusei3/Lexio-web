-- FIESTA ended before its last game without keeping it («AL PODIO SIN
-- GUARDAR»): nothing of it goes into the history.
--
--   rooms.discarded   the room's game isn't to be kept
--   discard_fiesta    marks it, and what the party had sent on the way goes.
--                     Same checks as save_fiesta_progress (the room's code,
--                     only while the party is on)
--   archive_room      the one in 20270111120000_sprint_mode, but a discarded
--                     room leaves no game (it made one with 0 points)
--
-- Additive: older apps never call it, and nothing changes for their rooms.
begin;

alter table public.rooms add column if not exists discarded boolean not null default false;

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
  return true;
end;
$$;
revoke all on function public.discard_fiesta(text) from public;
grant execute on function public.discard_fiesta(text) to anon, authenticated;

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
