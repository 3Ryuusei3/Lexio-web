-- FIESTA: party mode for rooms with a main screen.
--
-- Additive: create_room_with_host (same signature as in 20261202120000_clans)
-- now also accepts the game mode 'fiesta'. Nothing else changes: the party
-- runs over the room's broadcast channel and saves nothing yet.

begin;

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
  if v_mode not in ('infinite', 'babel', 'relampago', 'fiesta') then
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

commit;
