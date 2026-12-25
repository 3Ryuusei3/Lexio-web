-- =============================================================================
-- Games left halfway close on their own; going back to a room
-- =============================================================================
-- Before: a solo game left in its first round (nothing saved to go on with)
-- stayed EN CURSO for 2 days, and a room whose host had gone stayed open (and
-- could be joined) as long. And leaving a room lost the player's points.
--
--   games.closed_at         closed on its own, not by the player: its score,
--                           if it comes later, still finds it
--   games_close_previous    trigger: a new solo game closes the earlier ones of
--                           that device that can't be gone on with
--   close_left_games        the same, when the device goes into a room
--   run_maintenance         also those still for 3 hours; also from log_session
--                           (one saved, by hand or on its own, NEVER closes by
--                           itself: only the player ends it)
--   rooms.state 'closed'    the host left (close_room) or nothing happened in
--                           it for 6 hours: no longer joinable, archived
--   room_players.left_at    out of the room but remembered: step_out_room
--                           (apps before this one still delete the row with
--                           leave_room, and so does the host taking one out)
--   rejoin_room             back to that row: same id, points and words
--   restart_round           the host is back and the round's time had run out
--   room_runs               the host's side of a room (the run, the party…),
--                           kept while it plays with an account: it can go on
--                           from another browser (save_room_run,
--                           get_my_hosted_room). Goes when the room ends
--
-- Additive: new columns, functions and trigger; the rest keep their signature.
-- =============================================================================

begin;

alter table public.games add column if not exists closed_at timestamptz;
alter table public.room_players add column if not exists left_at timestamptz;

-- -----------------------------------------------------------------------------
-- 1. Solo games
-- -----------------------------------------------------------------------------
-- It can be gone on with (SEGUIR): only the player closes it. A save made
-- before its row got here (offline) doesn't know its id: the one of its mode
create or replace function public.game_is_saved(p_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.games g
    join public.saved_games s
      on s.data->'history'->>'gameId' = g.id::text
      or (s.data->'history'->>'gameId' is null and s.mode = g.mode
          and (s.user_id = g.user_id or s.device_id = g.device_id))
    where g.id = p_id
  );
$$;
revoke all on function public.game_is_saved(bigint) from public, anon, authenticated;

-- (another tab still playing one of them opens it again with its next round)
create or replace function public.close_device_games(p_device_id text, p_before timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.games g set state = 'abandoned', closed_at = now()
  where g.state = 'playing' and g.room_code is null
    and g.device_id = p_device_id and g.started_at < p_before
    and not public.game_is_saved(g.id);
$$;
revoke all on function public.close_device_games(text, timestamptz) from public, anon, authenticated;

create or replace function public.games_close_previous()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Never in the way of the new game
  begin
    perform public.close_device_games(new.device_id, new.started_at);
  exception when others then
    raise warning 'games_close_previous: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.games_close_previous() from public, anon, authenticated;

drop trigger if exists games_close_previous on public.games;
create trigger games_close_previous
  after insert on public.games
  for each row
  when (new.state = 'playing' and new.device_id is not null)
  execute function public.games_close_previous();

create or replace function public.close_left_games(p_device_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(btrim(p_device_id), '') = '' then
    return;
  end if;
  perform public.close_device_games(left(btrim(p_device_id), 64), now());
end;
$$;
revoke all on function public.close_left_games(text) from public;
grant execute on function public.close_left_games(text) to anon, authenticated;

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
      -- (one closed on its own, not by the player, can still get its score)
      and (g.state <> 'abandoned' or g.closed_at >= g.updated_at)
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

-- -----------------------------------------------------------------------------
-- 2. Rooms
-- -----------------------------------------------------------------------------
-- What only the host's device knows of the game (no public reading)
create table if not exists public.room_runs (
  room_id    bigint primary key references public.rooms (id) on delete cascade,
  data       jsonb,
  updated_at timestamptz not null default now()
);
alter table public.room_runs enable row level security;
revoke all on public.room_runs from anon, authenticated;

-- Closes and archives one: its rounds go to the history (as not finished
-- unless it had ended); one that never started goes altogether
create or replace function public.close_and_archive_room(p_room_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.rounds where room_id = p_room_id)
     and exists (select 1 from public.rooms where id = p_room_id and state in ('room', 'closed')) then
    delete from public.room_words where room_id = p_room_id;
    delete from public.room_players where room_id = p_room_id;
    delete from public.rooms where id = p_room_id;
    return;
  end if;
  update public.rooms set state = 'closed' where id = p_room_id and state not in ('lost', 'closed');
  delete from public.room_runs where room_id = p_room_id;
  -- Came in and left without doing anything: not one of its players
  delete from public.room_players p
  where p.room_id = p_room_id and p.left_at is not null and coalesce(p.score, 0) = 0
    and not exists (select 1 from public.room_words w where w.player_id = p.id);
  perform public.archive_room(p_room_id);
end;
$$;
revoke all on function public.close_and_archive_room(bigint) from public, anon, authenticated;

-- The last time something happened in a room
create or replace function public.room_last_activity(p_room_id bigint)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    (select coalesce(r.updated_at, r.created_at) from public.rooms r where r.id = p_room_id),
    (select max(greatest(o.created_at, o.finished_at)) from public.rounds o where o.room_id = p_room_id),
    (select max(p.created_at) from public.room_players p where p.room_id = p_room_id),
    (select max(w.created_at) from public.room_words w where w.room_id = p_room_id),
    (select x.updated_at from public.room_runs x where x.room_id = p_room_id)
  );
$$;
revoke all on function public.room_last_activity(bigint) from public, anon, authenticated;

-- Rooms over for half an hour, closed by their host (the phones have had time
-- to find out), or with nothing going on for 6 hours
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
        or r.state = 'closed'
        or public.room_last_activity(r.id) < now() - interval '6 hours')
    order by r.id
    limit p_limit
  loop
    -- (one that can't be archived doesn't hold the others back)
    begin
      perform public.close_and_archive_room(v_id);
      v_n := v_n + 1;
    exception when others then
      raise warning 'archive_rooms(%): %', v_id, sqlerrm;
    end;
  end loop;
  return v_n;
end;
$$;

-- The host leaves: the room is over for everyone. Same trust as the other
-- room RPCs (the room's code and the player's id)
create or replace function public.close_room(p_code text, p_player_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room_id bigint;
begin
  select r.id into v_room_id
  from public.rooms r
  where r.code = p_code and r.state in ('room', 'loading', 'game', 'lobby')
    and exists (
      select 1 from public.room_players p
      where p.id = p_player_id and p.room_id = r.id and p.role = 'host'
    )
  for update;
  if v_room_id is null then
    return false;
  end if;
  update public.rooms set state = 'closed' where id = v_room_id;
  -- To the history now (one that never started waits for the housekeeping:
  -- its row says 'closed' to the phones still in it)
  if exists (select 1 from public.rounds where room_id = v_room_id) then
    begin
      perform public.close_and_archive_room(v_room_id);
    exception when others then
      raise warning 'close_room: %', sqlerrm;
    end;
  end if;
  return true;
end;
$$;
revoke all on function public.close_room(text, bigint) from public;
grant execute on function public.close_room(text, bigint) to anon, authenticated;

-- The host comes back to a round whose time ran out with nobody there to end
-- it: its countdown and its clock again, same board, the words found kept
-- (going on would be losing it)
create or replace function public.restart_round(p_code text, p_player_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room_id bigint;
  v_round record;
begin
  select r.id into v_room_id
  from public.rooms r
  where r.code = p_code and r.state = 'game'
    and exists (
      select 1 from public.room_players p
      where p.id = p_player_id and p.room_id = r.id and p.role = 'host'
    )
  for update;
  if v_room_id is null then
    return false;
  end if;
  select id, started_at, duration_seconds into v_round
  from public.rounds where room_id = v_room_id order by id desc limit 1;
  if v_round.started_at is null or v_round.duration_seconds is null
     or clock_timestamp() < v_round.started_at + make_interval(secs => v_round.duration_seconds) then
    return false;
  end if;
  update public.rounds set started_at = null where id = v_round.id;
  update public.rooms set state = 'loading' where id = v_room_id;
  return true;
end;
$$;
revoke all on function public.restart_round(text, bigint) from public;
grant execute on function public.restart_round(text, bigint) to anon, authenticated;

-- The host's device, while it plays (accounts): p_data null = still here,
-- nothing new. Only its own room, while it's open
create or replace function public.save_room_run(p_code text, p_data jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room_id bigint;
begin
  if auth.uid() is null
     or (p_data is not null and (jsonb_typeof(p_data) <> 'object'
                                 or octet_length(p_data::text) > 262144)) then
    return false;
  end if;
  select r.id into v_room_id
  from public.rooms r
  join public.room_players p on p.room_id = r.id and p.role = 'host' and p.user_id = auth.uid()
  where r.code = p_code and r.state in ('room', 'loading', 'game', 'lobby');
  if v_room_id is null then
    return false;
  end if;
  insert into public.room_runs as x (room_id, data, updated_at)
  values (v_room_id, p_data, now())
  on conflict (room_id) do update
    set data = coalesce(excluded.data, x.data), updated_at = now();
  return true;
end;
$$;
revoke all on function public.save_room_run(text, jsonb) from public, anon;
grant execute on function public.save_room_run(text, jsonb) to authenticated;

-- The account's own room, started and left without closing it: the last one
-- whose device has said nothing for a while (it isn't being played elsewhere)
create or replace function public.get_my_hosted_room()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'room_id', r.id, 'code', r.code, 'state', r.state, 'game_mode', r.game_mode,
    'player_id', p.id, 'player_name', p.name, 'data', x.data,
    'players', (select count(*) from public.room_players o
                where o.room_id = r.id and o.role = 'player' and o.left_at is null)
  )
  from public.room_runs x
  join public.rooms r on r.id = x.room_id
  join public.room_players p on p.room_id = r.id and p.role = 'host'
  where auth.uid() is not null and p.user_id = auth.uid()
    and r.state in ('loading', 'game', 'lobby')
    and x.data is not null
    and x.updated_at < now() - interval '150 seconds'
    and public.room_last_activity(r.id) > now() - interval '6 hours'
  order by x.updated_at desc
  limit 1;
$$;
revoke all on function public.get_my_hosted_room() from public, anon;
grant execute on function public.get_my_hosted_room() to authenticated;

-- A player leaves a game that has started: out of everyone's list, but its
-- row stays (points, words) in case they come back
create or replace function public.step_out_room(p_code text, p_player_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room record;
begin
  select id, state into v_room from public.rooms where code = p_code;
  if not found then
    return;
  end if;
  if v_room.state = 'room' then
    perform public.leave_room(p_code, p_player_id);
    return;
  end if;
  update public.room_players set left_at = now()
  where id = p_player_id and room_id = v_room.id and role = 'player' and left_at is null;
end;
$$;
revoke all on function public.step_out_room(text, bigint) from public;
grant execute on function public.step_out_room(text, bigint) to anon, authenticated;

-- Back to one's own row. 'player_gone': it isn't there any more (left while
-- waiting, taken out by the host, someone else's account): join as new
create or replace function public.rejoin_room(p_code text, p_player_id bigint)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room record;
  v_player record;
begin
  select id, code, state, players, game_mode into v_room
  from public.rooms where code = p_code;
  if not found then
    raise exception 'Room not found';
  end if;
  if v_room.state not in ('room', 'loading', 'game', 'lobby') then
    raise exception 'Room not joinable';
  end if;

  select id, name into v_player
  from public.room_players
  where id = p_player_id and room_id = v_room.id and role = 'player'
    and (user_id is null or user_id = auth.uid());
  if not found then
    raise exception 'player_gone';
  end if;
  update public.room_players set left_at = null
  where id = v_player.id and left_at is not null;

  return json_build_object(
    'room_id', v_room.id,
    'code', v_room.code,
    'state', v_room.state,
    'players', v_room.players,
    'player_id', v_player.id,
    'player_name', v_player.name,
    'game_mode', v_room.game_mode
  );
end;
$$;
revoke all on function public.rejoin_room(text, bigint) from public;
grant execute on function public.rejoin_room(text, bigint) to anon, authenticated;

create or replace function public.join_room_as_player(
  p_code text, p_player_name text, p_supported_modes text[], p_late boolean
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room record;
  v_player_id bigint;
  v record;
begin
  if not coalesce(p_late, false) then
    return public.join_room_as_player(p_code, p_player_name, p_supported_modes);
  end if;

  select id, code, state, players, game_mode
  into v_room
  from public.rooms
  where code = p_code;

  if not found then
    raise exception 'Room not found';
  end if;

  if not (v_room.game_mode = any(coalesce(p_supported_modes, array['infinite']))) then
    raise exception 'update_required';
  end if;

  -- Waiting, playing or between rounds; a finished game is closed
  if v_room.state not in ('room', 'loading', 'game', 'lobby') then
    raise exception 'Room not joinable';
  end if;

  select * into v from public.player_identity(p_player_name);

  -- The same account already in this room (as a player): back to its row
  if v.o_user is not null then
    select id into v_player_id
    from public.room_players
    where room_id = v_room.id and user_id = v.o_user and role = 'player'
    order by id
    limit 1;
  end if;

  if v_player_id is null then
    insert into public.room_players(room_id, name, role, score, user_id)
    values (v_room.id, v.o_name, 'player', 0, v.o_user)
    returning id into v_player_id;
  else
    -- (the account's name now: it may have changed since)
    update public.room_players set name = v.o_name, left_at = null where id = v_player_id;
  end if;

  return json_build_object(
    'room_id', v_room.id,
    'code', v_room.code,
    'state', v_room.state,
    'players', v_room.players,
    'player_id', v_player_id,
    'player_name', v.o_name,
    'game_mode', v_room.game_mode
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Whoever left isn't in the room (lists, invites)
-- -----------------------------------------------------------------------------
create or replace function public.rt_room_players(p_room_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'score', coalesce(p.score, 0),
        'last_round_score', coalesce(p.last_round_score, 0),
        'role', p.role,
        'verified', p.user_id is not null,
        'user_id', p.user_id
      )
      order by p.id
    ),
    '[]'::jsonb
  )
  from public.room_players p
  where p.room_id = p_room_id and p.left_at is null;
$$;

create or replace function public.my_open_room(p_code text)
returns bigint
language sql
stable
set search_path = ''
as $$
  select r.id from public.rooms r
  where r.code = p_code and r.players = 'multi'
    and r.state in ('room', 'loading', 'game', 'lobby')
    and exists (
      select 1 from public.room_players rp
      where rp.room_id = r.id and rp.user_id = auth.uid() and rp.left_at is null
    );
$$;

create or replace function public.get_notifications()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    return '[]'::jsonb;
  end if;
  delete from public.notifications
    where user_id = v_me and created_at < now() - interval '30 days';

  return coalesce((
    select jsonb_agg(j order by created_at desc)
    from (
      select n.created_at, jsonb_build_object(
        'id', n.id,
        'kind', n.kind,
        'actor_id', n.actor_id,
        'actor_name', a.name,
        'room_code', n.room_code,
        'game_mode', n.game_mode,
        'clan', case when c.id is null then null else
          jsonb_build_object('id', c.id, 'name', c.name, 'emblem', c.emblem, 'color', c.color,
                             'ink', c.ink)
        end,
        'created_at', n.created_at,
        'read', n.read_at is not null,
        'open', case when n.kind = 'room_invite'
          then public.room_open(n.room_code, n.created_at) else null end,
        -- The room's language (its words): the invite can say so
        'language', case when n.kind = 'room_invite' then (
          select r.language from public.rooms r
          where r.code = n.room_code
          order by r.id desc limit 1
        ) else null end,
        'players', case when n.kind = 'room_invite' then (
          select count(*) from public.room_players rp
          join public.rooms r on r.id = rp.room_id
          where r.code = n.room_code and rp.left_at is null
        ) else null end
      ) as j
      from public.notifications n
      left join public.profiles a on a.id = n.actor_id
      left join public.clans c on c.id = n.clan_id
      where n.user_id = v_me
      order by n.created_at desc
      limit 50
    ) x
  ), '[]'::jsonb);
end;
$$;

create or replace function public.get_invite_targets(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_room bigint := public.my_open_room(p_code);
begin
  if v_me is null or v_room is null then
    raise exception 'room_not_open';
  end if;

  return jsonb_build_object(
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', p.id,
        'name', p.name,
        'presence', public.presence_json(p.id),
        'in_room', exists (
          select 1 from public.room_players rp where rp.room_id = v_room and rp.user_id = p.id
            and rp.left_at is null
        )
      ) order by p.name)
      from public.friendships f
      join public.profiles p
        on p.id = case when f.requester = v_me then f.addressee else f.requester end
      where f.status = 'accepted' and (f.requester = v_me or f.addressee = v_me)
    ), '[]'::jsonb),
    'clans', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'emblem', c.emblem,
        'color', c.color,
        'ink', c.ink,
        -- members who'd get the invite: not you, not in the room, not playing
        'available', (
          select count(*) from public.clan_members m2
          where m2.clan_id = c.id and m2.user_id <> v_me
            and not public.is_playing(m2.user_id)
            and not exists (
              select 1 from public.room_players rp
              where rp.room_id = v_room and rp.user_id = m2.user_id
                and rp.left_at is null
            )
        ),
        'members', (select count(*) from public.clan_members m3 where m3.clan_id = c.id)
      ) order by c.name)
      from public.clans c
      join public.clan_members m on m.clan_id = c.id and m.user_id = v_me
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.invite_to_room(p_code text, p_users uuid[], p_clans uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_room bigint := public.my_open_room(p_code);
  v_mode text;
  v_sent int := 0;
  v_busy text[] := '{}';
  r record;
begin
  if v_me is null or v_room is null then
    raise exception 'room_not_open';
  end if;
  select game_mode into v_mode from public.rooms where id = v_room;

  for r in
    with targets as (
      -- your friends among the ones picked
      select p.id as uid, null::uuid as clan
      from unnest(coalesce(p_users, '{}')) u(id)
      join public.profiles p on p.id = u.id
      where exists (
        select 1 from public.friendships f
        where f.status = 'accepted'
          and ((f.requester = v_me and f.addressee = p.id)
            or (f.addressee = v_me and f.requester = p.id))
      )
      union all
      -- the members of your clans among the ones picked
      select m.user_id, m.clan_id
      from unnest(coalesce(p_clans, '{}')) k(id)
      join public.clan_members mine on mine.clan_id = k.id and mine.user_id = v_me
      join public.clan_members m on m.clan_id = k.id
    )
    select distinct on (t.uid) t.uid, t.clan, pr.name
    from targets t
    join public.profiles pr on pr.id = t.uid
    where t.uid <> v_me
      and not exists (
        select 1 from public.room_players rp where rp.room_id = v_room and rp.user_id = t.uid
          and rp.left_at is null
      )
    order by t.uid, t.clan nulls first
    limit 100
  loop
    if public.is_playing(r.uid) then
      v_busy := v_busy || r.name;
      continue;
    end if;
    -- One invite per room and person (sent again: back to the top, unread)
    delete from public.notifications
      where user_id = r.uid and kind = 'room_invite' and room_code = p_code;
    insert into public.notifications(user_id, kind, actor_id, room_code, game_mode, clan_id)
    values (r.uid, 'room_invite', v_me, p_code, v_mode, r.clan);
    perform public.notify_user(r.uid);
    v_sent := v_sent + 1;
  end loop;

  return jsonb_build_object('sent', v_sent, 'busy', to_jsonb(v_busy));
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Housekeeping (still at most once an hour)
-- -----------------------------------------------------------------------------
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

    -- Games nobody can go on with (no saved game) after 3 hours still. The
    -- saved ones stay open, however long: only the player ends them
    update public.games g set state = 'abandoned', closed_at = now()
    where g.state = 'playing'
      and g.updated_at < now() - interval '3 hours'
      and not public.game_is_saved(g.id);

    -- The last 3 days again (games end, rooms get archived late)
    -- (and the days of games that got here late: offline, sent days after)
    perform public.rollup_daily_stats(least(
      (now() at time zone 'Europe/Madrid')::date - 2,
      coalesce((select min((g.started_at at time zone 'Europe/Madrid')::date)
                from public.games g
                where g.updated_at > now() - interval '2 hours'),
               (now() at time zone 'Europe/Madrid')::date)));

    delete from public.access_log where day < (now() at time zone 'Europe/Madrid')::date - 90;

    -- SIZE_LIMIT: past 350 MB (the free plan has 500), the oldest games
    -- lose their words (their summary and daily_stats stay)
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

-- Also when the app opens (once a day per device): not only when a solo game
-- starts
create or replace function public.log_session(p_device_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.log_access(p_device_id);
  perform public.run_maintenance();
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. An account's saved games never expire (same function, only its cleanup)
-- -----------------------------------------------------------------------------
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

  -- A guest's left for half a year are forgotten (its browser may no longer
  -- exist); an account's never are
  delete from public.saved_games
   where user_id is null and saved_at < now() - interval '180 days';

  return v_id is not null;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. What was already left open
-- -----------------------------------------------------------------------------
update public.games g set state = 'abandoned', closed_at = now()
where g.state = 'playing' and g.updated_at < now() - interval '3 hours'
  and not public.game_is_saved(g.id);
-- Saved ones that were closed after 2 days (until now): open again
update public.games g set state = 'playing'
where g.state = 'abandoned'
  and exists (select 1 from public.saved_games s
              where s.data->'history'->>'gameId' = g.id::text);
select public.archive_rooms(100);

commit;
