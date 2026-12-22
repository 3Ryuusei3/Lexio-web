-- =============================================================================
-- Clanes: cambiar el nombre
-- =============================================================================
-- El jefe puede cambiar el nombre del clan, con las reglas del nombre de un
-- jugador (claim_profile_name): una vez cada 30 días, salvo si solo cambian
-- los símbolos (LOS-PEPES -> LOSPEPES).
--
--   1. clans.name_changed_at y clans.old_key (la clave del nombre anterior).
--   2. edit_clan: nombre, emblema y colores a la vez, o nada. update_clan
--      sigue igual para las apps en caché.
--   3. member_clan_by_name: el nombre anterior sigue llevando al clan para
--      sus miembros mientras nadie lo coja (una partida empezada, o guardada
--      sin conexión, antes del cambio).
-- =============================================================================

begin;

-- 1. Columnas -----------------------------------------------------------------
alter table public.clans add column if not exists name_changed_at timestamptz;
alter table public.clans add column if not exists old_key text;

-- 2. Editar -------------------------------------------------------------------
-- Errors: not_owner, name_invalid, name_reserved, name_taken, name_cooldown,
-- emblem_invalid.
create or replace function public.edit_clan(
  p_clan_id uuid, p_name text, p_emblem text, p_color text, p_ink text default 'ink'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clan public.clans%rowtype;
  v_name text := btrim(p_name);
  v_key text := public.name_key(p_name);
begin
  select * into v_clan from public.clans
    where id = p_clan_id and owner_id = auth.uid()
    for update;
  if not found then
    raise exception 'not_owner';
  end if;
  if coalesce(p_emblem, '') !~ '^[a-zA-Z]{2,20}$' then
    raise exception 'emblem_invalid';
  end if;

  if v_name is distinct from v_clan.name then
    if not coalesce(public.is_valid_name(v_name), false) then
      raise exception 'name_invalid';
    end if;
    if exists (select 1 from public.reserved_names r where r.key = v_key) then
      raise exception 'name_reserved';
    end if;

    if v_key = v_clan.name_key then
      -- Same name, other symbols: no wait
      update public.names set display = v_name where key = v_key;
      update public.clans set name = v_name where id = p_clan_id;
    else
      if v_clan.name_changed_at > now() - interval '30 days' then
        raise exception 'name_cooldown';
      end if;
      insert into public.names(key, display, kind, owner_id)
      values (v_key, v_name, 'clan', p_clan_id);
      delete from public.names where key = v_clan.name_key and owner_id = p_clan_id;
      update public.clans
         set name = v_name, name_key = v_key, old_key = v_clan.name_key,
             name_changed_at = now()
       where id = p_clan_id;
    end if;

    -- The clan's games follow its name, in the rankings and the history
    update public.rooms set name = v_name where clan_id = p_clan_id;
    update public.run_scores set name = v_name where clan_id = p_clan_id;
    update public.games set name = v_name where clan_id = p_clan_id;
  end if;

  update public.clans
     set emblem = p_emblem, color = p_color, ink = coalesce(p_ink, 'ink')
   where id = p_clan_id;

  return public.clan_json(p_clan_id);
exception
  when unique_violation then
    raise exception 'name_taken';
end;
$$;

revoke execute on function public.edit_clan(uuid, text, text, text, text) from public, anon;
grant execute on function public.edit_clan(uuid, text, text, text, text) to authenticated;

-- 3. El clan de un nombre, también el anterior ----------------------------------
create or replace function public.member_clan_by_name(p_name text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from public.clans c
  where public.is_clan_member(c.id, auth.uid())
    and (
      c.name_key = public.name_key(p_name)
      or (
        c.old_key = public.name_key(p_name)
        and not exists (select 1 from public.names n where n.key = public.name_key(p_name))
      )
    )
  -- (two clans that had the name: the last one)
  order by (c.name_key = public.name_key(p_name)) desc, c.name_changed_at desc nulls last
  limit 1;
$$;

commit;

notify pgrst, 'reload schema';
