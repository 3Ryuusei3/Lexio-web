-- =============================================================================
-- Volver a una sala con cuenta: el jugador que entra con una cuenta que ya
-- tiene su fila en la sala (se le cerró la app, cambió de móvil…) recupera
-- esa fila (su id, sus puntos) en vez de entrar como otro jugador repetido.
-- Sin cuenta todo sigue igual (un nombre no basta para saber quién es).
--
-- Aditiva: reemplaza join_room_as_player(text, text, text[], boolean) con
-- la misma firma; las demás variantes no cambian.
-- =============================================================================

begin;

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
    update public.room_players set name = v.o_name where id = v_player_id;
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

revoke execute on function public.join_room_as_player(text, text, text[], boolean) from public;
grant execute on function public.join_room_as_player(text, text, text[], boolean)
  to anon, authenticated;

commit;
