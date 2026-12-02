-- =============================================================================
-- Amigos
-- =============================================================================
-- Solo entre cuentas (profiles). Una fila por pareja:
--   requester -> addressee, status 'pending' (solicitud) o 'accepted' (amigos).
-- Sin acceso directo a la tabla: todo pasa por las funciones.
--
--   request_friend(p_name)          envía una solicitud por nombre; si el otro
--                                   ya te la había enviado, quedáis como amigos
--   respond_friend(p_user, p_accept) aceptar / rechazar una solicitud recibida
--   remove_friend(p_user)           quitar amigo, cancelar o rechazar
--   get_friends()                   lista: friend | incoming | outgoing
-- =============================================================================

begin;

create table if not exists public.friendships (
  requester    uuid not null references public.profiles(id) on delete cascade,
  addressee    uuid not null references public.profiles(id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  primary key (requester, addressee),
  check (requester <> addressee)
);

-- One row per pair, whichever way round
create unique index if not exists friendships_pair_idx
  on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index if not exists friendships_addressee_idx on public.friendships (addressee);

alter table public.friendships enable row level security;
revoke all on public.friendships from anon, authenticated;

-- One row of get_friends() for the caller's view of a pair
create or replace function public.friend_json(f public.friendships, p_me uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'user_id', p.id,
    'name', p.name,
    'status', case
      when f.status = 'accepted' then 'friend'
      when f.requester = p_me then 'outgoing'
      else 'incoming'
    end,
    'since', coalesce(f.accepted_at, f.created_at)
  )
  from public.profiles p
  where p.id = case when f.requester = p_me then f.addressee else f.requester end;
$$;

revoke execute on function public.friend_json(public.friendships, uuid) from public, anon, authenticated;

create or replace function public.request_friend(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_other uuid;
  v_row public.friendships%rowtype;
begin
  if v_me is null then
    raise exception 'not_authenticated';
  end if;
  if not exists (select 1 from public.profiles where id = v_me) then
    raise exception 'no_profile';
  end if;

  select id into v_other from public.profiles where name_key = public.name_key(p_name);
  if v_other is null then
    raise exception 'friend_not_found';
  end if;
  if v_other = v_me then
    raise exception 'friend_self';
  end if;

  select * into v_row from public.friendships
    where (requester = v_me and addressee = v_other)
       or (requester = v_other and addressee = v_me);

  if found then
    -- They had asked first: now you're friends
    if v_row.status = 'pending' and v_row.requester = v_other then
      update public.friendships set status = 'accepted', accepted_at = now()
        where requester = v_other and addressee = v_me
        returning * into v_row;
    end if;
    return public.friend_json(v_row, v_me);
  end if;

  if (select count(*) from public.friendships
        where (requester = v_me or addressee = v_me) and status = 'accepted') >= 200 then
    raise exception 'friend_limit';
  end if;
  if (select count(*) from public.friendships
        where requester = v_me and status = 'pending') >= 50 then
    raise exception 'friend_limit';
  end if;

  insert into public.friendships(requester, addressee) values (v_me, v_other)
    returning * into v_row;
  return public.friend_json(v_row, v_me);
end;
$$;

create or replace function public.respond_friend(p_user uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_row public.friendships%rowtype;
begin
  if v_me is null then
    raise exception 'not_authenticated';
  end if;
  if p_accept then
    update public.friendships set status = 'accepted', accepted_at = now()
      where requester = p_user and addressee = v_me and status = 'pending'
      returning * into v_row;
    if not found then
      raise exception 'friend_not_found';
    end if;
    return public.friend_json(v_row, v_me);
  end if;
  delete from public.friendships
    where requester = p_user and addressee = v_me and status = 'pending';
  return null;
end;
$$;

create or replace function public.remove_friend(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  delete from public.friendships
    where (requester = auth.uid() and addressee = p_user)
       or (requester = p_user and addressee = auth.uid());
end;
$$;

create or replace function public.get_friends()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(j order by
      case j->>'status' when 'incoming' then 0 when 'friend' then 1 else 2 end,
      j->>'name'), '[]'::jsonb)
  from (
    select public.friend_json(f, auth.uid()) as j
    from public.friendships f
    where auth.uid() is not null
      and (f.requester = auth.uid() or f.addressee = auth.uid())
  ) x
  where j is not null;
$$;

revoke execute on function public.request_friend(text) from public, anon;
revoke execute on function public.respond_friend(uuid, boolean) from public, anon;
revoke execute on function public.remove_friend(uuid) from public, anon;
revoke execute on function public.get_friends() from public, anon;
grant execute on function public.request_friend(text) to authenticated;
grant execute on function public.respond_friend(uuid, boolean) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.get_friends() to authenticated;

commit;
