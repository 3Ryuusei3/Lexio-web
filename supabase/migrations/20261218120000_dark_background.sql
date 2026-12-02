-- =============================================================================
-- Fondo negro para clanes e iconos de jugador
-- =============================================================================
-- El oscuro de siempre ('ink') también como color de fondo, en los clanes y
-- en los iconos de los jugadores.
-- =============================================================================

begin;

alter table public.clans drop constraint if exists clans_color_check;
alter table public.clans add constraint clans_color_check
  check (color in ('ink', 'cream', 'yellow', 'cyan', 'pink', 'green', 'orange', 'lilac',
                   'vanilla', 'mint', 'sky', 'strawberry', 'peach', 'lavender'));

alter table public.profiles drop constraint if exists profiles_icon_color_check;
alter table public.profiles add constraint profiles_icon_color_check
  check (icon_color in ('ink', 'cream', 'yellow', 'cyan', 'pink', 'green', 'orange', 'lilac',
                        'vanilla', 'mint', 'sky', 'strawberry', 'peach', 'lavender'));

-- Errores: no_profile, emblem_invalid, color_invalid
create or replace function public.set_profile_icon(p_icon text, p_color text, p_ink text default 'ink')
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
  if coalesce(p_color, '') not in ('ink', 'cream', 'yellow', 'cyan', 'pink', 'green', 'orange',
                                   'lilac', 'vanilla', 'mint', 'sky', 'strawberry', 'peach',
                                   'lavender')
     or coalesce(p_ink, '') not in ('ink', 'cream', 'yellow', 'cyan', 'pink', 'green', 'orange',
                                    'lilac', 'vanilla', 'mint', 'sky', 'strawberry', 'peach',
                                    'lavender') then
    raise exception 'color_invalid';
  end if;

  update public.profiles
     set icon = p_icon, icon_color = p_color, icon_ink = p_ink
   where id = v_uid;

  return (
    select json_build_object('id', p.id, 'name', p.name, 'created_at', p.created_at,
                             'name_changed_at', p.name_changed_at,
                             'icon', p.icon, 'icon_color', p.icon_color, 'icon_ink', p.icon_ink)
    from public.profiles p where p.id = v_uid
  );
end;
$$;

revoke execute on function public.set_profile_icon(text, text, text) from public, anon;
grant execute on function public.set_profile_icon(text, text, text) to authenticated;

commit;
