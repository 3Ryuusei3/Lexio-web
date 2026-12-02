-- =============================================================================
-- Clanes: color del dibujo y fondo crema
-- =============================================================================
-- Como el icono de los jugadores: el dibujo del emblema puede ir en
-- cualquier color (clans.ink; 'ink' = el oscuro de siempre) y el fondo
-- también en crema.
--
--   1. clans.ink y crema en clans.color.
--   2. create_clan / update_clan con p_ink (opcional; sustituyen a las de
--      tres parámetros).
--   3. Donde sale el emblema de un clan, también su ink: clan_json,
--      rt_room_state, get_notifications, get_invite_targets.
-- =============================================================================

begin;

-- 1. Columnas -----------------------------------------------------------------
alter table public.clans add column if not exists ink text not null default 'ink';
alter table public.clans drop constraint if exists clans_ink_check;
alter table public.clans add constraint clans_ink_check
  check (ink in ('ink', 'cream', 'yellow', 'cyan', 'pink', 'green', 'orange', 'lilac',
                 'vanilla', 'mint', 'sky', 'strawberry', 'peach', 'lavender'));
alter table public.clans drop constraint if exists clans_color_check;
alter table public.clans add constraint clans_color_check
  check (color in ('cream', 'yellow', 'cyan', 'pink', 'green', 'orange', 'lilac',
                   'vanilla', 'mint', 'sky', 'strawberry', 'peach', 'lavender'));

-- 2. Crear / cambiar ------------------------------------------------------------
drop function if exists public.create_clan(text, text, text);
drop function if exists public.update_clan(uuid, text, text);

create or replace function public.create_clan(
  p_name text, p_emblem text, p_color text, p_ink text default 'ink'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(p_name);
  v_key text := public.name_key(p_name);
  v_id uuid;
  v_code text;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'no_profile';
  end if;
  if not public.is_valid_name(v_name) then
    raise exception 'name_invalid';
  end if;
  if exists (select 1 from public.reserved_names r where r.key = v_key) then
    raise exception 'name_reserved';
  end if;
  if (select count(*) from public.clans where created_by = v_uid) >= 10 then
    raise exception 'clan_limit';
  end if;
  if coalesce(p_emblem, '') !~ '^[a-zA-Z]{2,20}$' then
    raise exception 'emblem_invalid';
  end if;

  v_id := gen_random_uuid();
  insert into public.names(key, display, kind, owner_id)
  values (v_key, v_name, 'clan', v_id);

  insert into public.clans(id, name, name_key, emblem, color, ink, owner_id, created_by)
  values (v_id, v_name, v_key, p_emblem, coalesce(p_color, 'yellow'), coalesce(p_ink, 'ink'),
          v_uid, v_uid);

  insert into public.clan_members(clan_id, user_id, role)
  values (v_id, v_uid, 'owner');

  loop
    v_code := public.random_clan_code();
    begin
      insert into public.clan_invites(clan_id, code) values (v_id, v_code);
      exit;
    exception when unique_violation then
      -- another clan has this code: try another one
    end;
  end loop;

  return public.clan_json(v_id);
exception
  when unique_violation then
    raise exception 'name_taken';
end;
$$;

create or replace function public.update_clan(
  p_clan_id uuid, p_emblem text, p_color text, p_ink text default 'ink'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.clans where id = p_clan_id and owner_id = auth.uid()) then
    raise exception 'not_owner';
  end if;
  if coalesce(p_emblem, '') !~ '^[a-zA-Z]{2,20}$' then
    raise exception 'emblem_invalid';
  end if;
  update public.clans
     set emblem = p_emblem, color = p_color, ink = coalesce(p_ink, 'ink')
   where id = p_clan_id;
  return public.clan_json(p_clan_id);
end;
$$;

revoke execute on function public.create_clan(text, text, text, text) from public, anon;
grant execute on function public.create_clan(text, text, text, text) to authenticated;
revoke execute on function public.update_clan(uuid, text, text, text) from public, anon;
grant execute on function public.update_clan(uuid, text, text, text) to authenticated;

-- 3. El ink donde sale el emblema ---------------------------------------------
create or replace function public.clan_json(p_clan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'emblem', c.emblem,
    'color', c.color,
    'ink', c.ink,
    'owner_id', c.owner_id,
    'created_at', c.created_at,
    'is_member', public.is_clan_member(c.id, auth.uid()),
    'is_owner', c.owner_id = auth.uid(),
    'code', case when public.is_clan_member(c.id, auth.uid())
                 then (select i.code from public.clan_invites i where i.clan_id = c.id) end,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', m.user_id,
               'name', p.name,
               'role', m.role,
               'joined_at', m.joined_at)
             order by (m.role = 'owner') desc, m.joined_at asc)
      from public.clan_members m
      join public.profiles p on p.id = m.user_id
      where m.clan_id = c.id
    ), '[]'::jsonb)
  )
  from public.clans c
  where c.id = p_clan_id;
$$;

create or replace function public.rt_room_state(p_room_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'room', jsonb_build_object(
      'id', r.id,
      'code', r.code,
      'name', r.name,
      'state', r.state,
      'current_word', r.current_word,
      'difficulty', r.difficulty,
      'language', r.language,
      'new_room_code', r.new_room_code,
      'game_mode', r.game_mode,
      'clan', (
        select jsonb_build_object('id', c.id, 'name', c.name,
                                  'emblem', c.emblem, 'color', c.color, 'ink', c.ink)
        from public.clans c where c.id = r.clan_id
      )
    ),
    'round', (
      select jsonb_build_object(
        'id', rd.id,
        'current_word', rd.current_word,
        'started_at', rd.started_at,
        'duration_seconds', rd.duration_seconds
      )
      from public.rounds rd
      where rd.room_id = r.id
      order by rd.id desc
      limit 1
    ),
    'server_time', clock_timestamp()
  )
  from public.rooms r
  where r.id = p_room_id;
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
        'players', case when n.kind = 'room_invite' then (
          select count(*) from public.room_players rp
          join public.rooms r on r.id = rp.room_id
          where r.code = n.room_code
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

commit;
