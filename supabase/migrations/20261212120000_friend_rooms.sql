-- =============================================================================
-- Unirse a la sala de un amigo
-- =============================================================================
-- presence_json() añade 'room': el código de la sala multijugador en la que
-- está el amigo, si se puede entrar (esperando, jugando o entre rondas).
-- Solo lo ven sus amigos (get_friends, get_invite_targets).
-- =============================================================================

begin;

create or replace function public.presence_json(p_user uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object(
       'state', case
         when p.seen_at < now() - interval '90 seconds' then 'offline'
         else p.status
       end,
       'mode', p.game_mode,
       'seen_at', p.seen_at,
       'room', case
         when p.status = 'playing'
          and p.seen_at >= now() - interval '90 seconds'
          and p.room_code is not null
          and exists (
            select 1 from public.rooms r
            where r.code = p.room_code and r.players = 'multi'
              and r.state in ('room', 'loading', 'game', 'lobby')
          )
         then p.room_code
       end
     )
     from public.presence p where p.user_id = p_user),
    jsonb_build_object('state', 'offline', 'mode', null, 'seen_at', null, 'room', null)
  );
$$;

revoke execute on function public.presence_json(uuid) from public, anon, authenticated;

commit;
