-- =============================================================================
-- Pasar el clan a otro miembro
-- =============================================================================
-- transfer_clan(p_clan_id, p_user_id): el jefe (owner) da el clan a otro
-- miembro, que pasa a ser el jefe; él se queda como miembro. Devuelve el clan
-- (clan_json), como kick_clan_member.
-- =============================================================================

begin;

create or replace function public.transfer_clan(p_clan_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.clans where id = p_clan_id and owner_id = auth.uid()) then
    raise exception 'not_owner';
  end if;
  if p_user_id = auth.uid() or not exists (
    select 1 from public.clan_members where clan_id = p_clan_id and user_id = p_user_id
  ) then
    raise exception 'clan_not_found';
  end if;
  update public.clan_members set role = 'member'
    where clan_id = p_clan_id and user_id = auth.uid();
  update public.clan_members set role = 'owner'
    where clan_id = p_clan_id and user_id = p_user_id;
  update public.clans set owner_id = p_user_id where id = p_clan_id;
  return public.clan_json(p_clan_id);
end;
$$;

revoke execute on function public.transfer_clan(uuid, uuid) from public, anon;
grant execute on function public.transfer_clan(uuid, uuid) to authenticated;

commit;
