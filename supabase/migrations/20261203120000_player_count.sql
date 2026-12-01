-- =============================================================================
-- Cuántos jugaron cada partida en grupo (se ve en el ranking)
--
--   1. rooms.player_count: lo pone el anfitrión justo antes de acabar la
--      partida de grupo del infinito (null en las partidas de antes y en las
--      de una sola persona).
--   2. RPC set_room_player_count(p_code, p_count): solo para salas de grupo
--      que aún no han terminado (después ya no se puede cambiar).
--
-- BABEL no necesita nada: run_scores.details.players ya guarda los nombres.
-- Aditiva: la app vieja no la usa y sigue funcionando igual.
-- =============================================================================

begin;

alter table public.rooms
  add column if not exists player_count smallint
  check (player_count is null or player_count between 1 and 500);

create or replace function public.set_room_player_count(p_code text, p_count integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_count is null or p_count < 1 or p_count > 500 then
    raise exception 'invalid player count';
  end if;
  update public.rooms
     set player_count = p_count
   where code = p_code
     and players = 'multi'
     and state <> 'lost';
end;
$$;

revoke execute on function public.set_room_player_count(text, integer) from public;
grant execute on function public.set_room_player_count(text, integer) to anon, authenticated;

commit;
