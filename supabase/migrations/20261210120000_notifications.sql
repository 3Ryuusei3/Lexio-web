-- =============================================================================
-- Avisos, invitaciones a salas y presencia
-- =============================================================================
-- Presencia (solo cuentas): la app avisa cada ~45 s de si está en línea o en
-- una partida (heartbeat). Pasados 90 s sin aviso, la cuenta está
-- desconectada ("HACE 2 H" sale de seen_at).
--
-- Avisos (notifications): solicitud de amistad, solicitud aceptada e
-- invitación a una sala. Los de amistad los crean triggers sobre friendships.
-- Cada aviso nuevo manda un broadcast sin contenido al topic user:<uuid>
-- (evento 'notify'); la app vuelve a pedir sus avisos con get_notifications().
--
--   heartbeat(p_status, p_mode, p_room)   'online' | 'playing'
--   get_notifications()                   los últimos 50 (30 días)
--   mark_notifications_read()             todos leídos
--   dismiss_notification(p_id)            borrar uno
--   get_invite_targets(p_code)            amigos y clanes para invitar
--   invite_to_room(p_code, p_users, p_clans)
--   get_friends()                         ahora con la presencia de cada amigo
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Presencia
-- -----------------------------------------------------------------------------
create table if not exists public.presence (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  status     text not null default 'online' check (status in ('online', 'playing')),
  game_mode  text,
  room_code  text,
  seen_at    timestamptz not null default now()
);
alter table public.presence enable row level security;
revoke all on public.presence from anon, authenticated;

create or replace function public.heartbeat(p_status text, p_mode text, p_room text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null
     or not exists (select 1 from public.profiles where id = auth.uid()) then
    return;
  end if;
  insert into public.presence(user_id, status, game_mode, room_code, seen_at)
  values (
    auth.uid(),
    case when p_status = 'playing' then 'playing' else 'online' end,
    left(p_mode, 20),
    left(p_room, 12),
    now()
  )
  on conflict (user_id) do update
    set status = excluded.status,
        game_mode = excluded.game_mode,
        room_code = excluded.room_code,
        seen_at = excluded.seen_at;
end;
$$;

-- {state: online | playing | offline, mode, seen_at}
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
       'seen_at', p.seen_at
     )
     from public.presence p where p.user_id = p_user),
    jsonb_build_object('state', 'offline', 'mode', null, 'seen_at', null)
  );
$$;

create or replace function public.is_playing(p_user uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.presence
    where user_id = p_user and status = 'playing'
      and seen_at >= now() - interval '90 seconds'
  );
$$;

-- -----------------------------------------------------------------------------
-- Avisos
-- -----------------------------------------------------------------------------
create table if not exists public.notifications (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kind        text not null check (kind in ('friend_request', 'friend_accepted', 'room_invite')),
  actor_id    uuid references public.profiles(id) on delete cascade,
  room_code   text,
  game_mode   text,
  clan_id     uuid references public.clans(id) on delete set null,
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);
create index if not exists notifications_user_idx
  on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;

-- Ping to the user's devices (no content: they ask for their notices)
create or replace function public.notify_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object('at', now()), 'notify', 'user:' || p_user::text, false
  );
exception when others then
  null;
end;
$$;

-- Friend requests become notices (and go away with them)
create or replace function public.friendships_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    insert into public.notifications(user_id, kind, actor_id)
    values (new.addressee, 'friend_request', new.requester);
    perform public.notify_user(new.addressee);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    delete from public.notifications
      where user_id = new.addressee and kind = 'friend_request' and actor_id = new.requester;
    insert into public.notifications(user_id, kind, actor_id)
    values (new.requester, 'friend_accepted', new.addressee);
    perform public.notify_user(new.requester);
    perform public.notify_user(new.addressee);
  elsif tg_op = 'DELETE' and old.status = 'pending' then
    delete from public.notifications
      where user_id = old.addressee and kind = 'friend_request' and actor_id = old.requester;
    perform public.notify_user(old.addressee);
  end if;
  return null;
end;
$$;

drop trigger if exists friendships_notify on public.friendships;
create trigger friendships_notify
  after insert or update or delete on public.friendships
  for each row execute function public.friendships_notify();

-- An invite's room can still be joined (waiting, playing or between rounds)
create or replace function public.room_open(p_code text, p_since timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_since >= now() - interval '3 hours' and exists (
    select 1 from public.rooms
    where code = p_code and players = 'multi'
      and state in ('room', 'loading', 'game', 'lobby')
  );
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
          jsonb_build_object('id', c.id, 'name', c.name, 'emblem', c.emblem, 'color', c.color)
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

create or replace function public.mark_notifications_read()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null;
$$;

create or replace function public.dismiss_notification(p_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.notifications where id = p_id and user_id = auth.uid();
$$;

-- -----------------------------------------------------------------------------
-- Invitar a una sala
-- -----------------------------------------------------------------------------
-- The caller's room: an open multi room the caller (an account) is in
create or replace function public.my_open_room(p_code text)
returns bigint
language sql
stable
set search_path = ''
as $$
  select r.id from public.rooms r
  where r.code = p_code and r.players = 'multi'
    and r.state in ('room', 'loading', 'game', 'lobby')
    and exists (
      select 1 from public.room_players rp
      where rp.room_id = r.id and rp.user_id = auth.uid()
    );
$$;

-- Friends (with their presence) and clans (with who could come) to invite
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

-- Sends the invites; returns how many went and who couldn't get one
create or replace function public.invite_to_room(p_code text, p_users uuid[], p_clans uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_room bigint := public.my_open_room(p_code);
  v_mode text;
  v_sent int := 0;
  v_busy text[] := '{}';
  r record;
begin
  if v_me is null or v_room is null then
    raise exception 'room_not_open';
  end if;
  select game_mode into v_mode from public.rooms where id = v_room;

  for r in
    with targets as (
      -- your friends among the ones picked
      select p.id as uid, null::uuid as clan
      from unnest(coalesce(p_users, '{}')) u(id)
      join public.profiles p on p.id = u.id
      where exists (
        select 1 from public.friendships f
        where f.status = 'accepted'
          and ((f.requester = v_me and f.addressee = p.id)
            or (f.addressee = v_me and f.requester = p.id))
      )
      union all
      -- the members of your clans among the ones picked
      select m.user_id, m.clan_id
      from unnest(coalesce(p_clans, '{}')) k(id)
      join public.clan_members mine on mine.clan_id = k.id and mine.user_id = v_me
      join public.clan_members m on m.clan_id = k.id
    )
    select distinct on (t.uid) t.uid, t.clan, pr.name
    from targets t
    join public.profiles pr on pr.id = t.uid
    where t.uid <> v_me
      and not exists (
        select 1 from public.room_players rp where rp.room_id = v_room and rp.user_id = t.uid
      )
    order by t.uid, t.clan nulls first
    limit 100
  loop
    if public.is_playing(r.uid) then
      v_busy := v_busy || r.name;
      continue;
    end if;
    -- One invite per room and person (sent again: back to the top, unread)
    delete from public.notifications
      where user_id = r.uid and kind = 'room_invite' and room_code = p_code;
    insert into public.notifications(user_id, kind, actor_id, room_code, game_mode, clan_id)
    values (r.uid, 'room_invite', v_me, p_code, v_mode, r.clan);
    perform public.notify_user(r.uid);
    v_sent := v_sent + 1;
  end loop;

  return jsonb_build_object('sent', v_sent, 'busy', to_jsonb(v_busy));
end;
$$;

-- -----------------------------------------------------------------------------
-- get_friends(): each friend with their presence
-- -----------------------------------------------------------------------------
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
    select public.friend_json(f, auth.uid())
      || case when f.status = 'accepted' then jsonb_build_object(
           'presence', public.presence_json(
             case when f.requester = auth.uid() then f.addressee else f.requester end))
         else '{}'::jsonb end as j
    from public.friendships f
    where auth.uid() is not null
      and (f.requester = auth.uid() or f.addressee = auth.uid())
  ) x
  where j is not null;
$$;

-- -----------------------------------------------------------------------------
-- Permisos
-- -----------------------------------------------------------------------------
revoke execute on function public.presence_json(uuid) from public, anon, authenticated;
revoke execute on function public.is_playing(uuid) from public, anon, authenticated;
revoke execute on function public.notify_user(uuid) from public, anon, authenticated;
revoke execute on function public.friendships_notify() from public, anon, authenticated;
revoke execute on function public.room_open(text, timestamptz) from public, anon, authenticated;
revoke execute on function public.my_open_room(text) from public, anon, authenticated;

revoke execute on function public.heartbeat(text, text, text) from public, anon;
revoke execute on function public.get_notifications() from public, anon;
revoke execute on function public.mark_notifications_read() from public, anon;
revoke execute on function public.dismiss_notification(bigint) from public, anon;
revoke execute on function public.get_invite_targets(text) from public, anon;
revoke execute on function public.invite_to_room(text, uuid[], uuid[]) from public, anon;
grant execute on function public.heartbeat(text, text, text) to authenticated;
grant execute on function public.get_notifications() to authenticated;
grant execute on function public.mark_notifications_read() to authenticated;
grant execute on function public.dismiss_notification(bigint) to authenticated;
grant execute on function public.get_invite_targets(text) to authenticated;
grant execute on function public.invite_to_room(text, uuid[], uuid[]) to authenticated;

commit;
