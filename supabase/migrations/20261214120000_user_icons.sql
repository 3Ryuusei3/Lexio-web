-- =============================================================================
-- Icono de usuario y colores pastel
-- =============================================================================
-- Las cuentas pueden elegir un icono: los mismos dibujos y colores que los
-- clanes, pero en una ficha cuadrada (el clan es un círculo). Sin icono, la
-- ficha sigue mostrando la inicial del nombre.
--
-- Seis colores pastel nuevos para todos (clanes y jugadores).
--
--   1. clans.color: admite los pasteles.
--   2. profiles.icon / profiles.icon_color (lectura pública, como el resto
--      del perfil).
--   3. set_profile_icon(p_icon, p_color): cambia el icono de tu cuenta
--      (p_icon null = volver a la inicial).
--   4. rt_room_players: también el id de cuenta de cada jugador (para su
--      icono en la lista de la sala).
-- =============================================================================

begin;

-- 1. Colores ------------------------------------------------------------------
alter table public.clans drop constraint if exists clans_color_check;
alter table public.clans add constraint clans_color_check
  check (color in ('yellow', 'cyan', 'pink', 'green', 'orange', 'lilac',
                   'vanilla', 'mint', 'sky', 'strawberry', 'peach', 'lavender'));

-- 2. Icono del perfil ---------------------------------------------------------
alter table public.profiles add column if not exists icon text;
alter table public.profiles add column if not exists icon_color text not null default 'yellow';

alter table public.profiles drop constraint if exists profiles_icon_check;
alter table public.profiles add constraint profiles_icon_check
  check (icon is null or icon ~ '^[a-zA-Z]{2,20}$');
alter table public.profiles drop constraint if exists profiles_icon_color_check;
alter table public.profiles add constraint profiles_icon_color_check
  check (icon_color in ('yellow', 'cyan', 'pink', 'green', 'orange', 'lilac',
                        'vanilla', 'mint', 'sky', 'strawberry', 'peach', 'lavender'));

-- 3. Cambiar el icono ---------------------------------------------------------
-- Errores: no_profile, emblem_invalid, color_invalid
create or replace function public.set_profile_icon(p_icon text, p_color text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'no_profile';
  end if;
  if p_icon is not null and p_icon !~ '^[a-zA-Z]{2,20}$' then
    raise exception 'emblem_invalid';
  end if;
  if coalesce(p_color, '') not in ('yellow', 'cyan', 'pink', 'green', 'orange', 'lilac',
                                   'vanilla', 'mint', 'sky', 'strawberry', 'peach', 'lavender') then
    raise exception 'color_invalid';
  end if;

  update public.profiles set icon = p_icon, icon_color = p_color where id = v_uid;

  return (
    select json_build_object('id', p.id, 'name', p.name, 'created_at', p.created_at,
                             'name_changed_at', p.name_changed_at,
                             'icon', p.icon, 'icon_color', p.icon_color)
    from public.profiles p where p.id = v_uid
  );
end;
$$;

revoke execute on function public.set_profile_icon(text, text) from public, anon;
grant execute on function public.set_profile_icon(text, text) to authenticated;

-- 4. Jugadores de la sala: su cuenta ------------------------------------------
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
  where p.room_id = p_room_id;
$$;

commit;
