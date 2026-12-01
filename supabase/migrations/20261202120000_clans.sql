-- =============================================================================
-- Clanes
-- =============================================================================
-- Un clan es un grupo con nombre único (mismo espacio que los jugadores, tabla
-- `names` con kind = 'clan'), emblema y color. Crear un clan y ser miembro
-- exige cuenta; jugar en una sala de clan, no (invitados también).
--
-- La sala es de un clan cuando su nombre de grupo es el de un clan del
-- anfitrión: el servidor lo reconoce y guarda rooms.clan_id (no cambia
-- ninguna firma: la app vieja sigue igual).
--
-- Cambios ADITIVOS:
--   1. Tablas clans, clan_members, clan_invites (código secreto, sin lectura
--      pública); columnas clan_id en rooms y run_scores.
--   2. RPC: create_clan, get_my_clans, get_clan_by_code, join_clan,
--      join_clan_from_room, leave_clan, kick_clan_member, regen_clan_code,
--      update_clan.
--   3. assert_name_usable: el nombre de un clan vale para sus miembros.
--   4. create_room_with_host / insert_run_score: clan_id desde el nombre.
--   5. rt_room_state: datos del clan de la sala (nombre, emblema, color).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Tablas
-- -----------------------------------------------------------------------------
create table if not exists public.clans (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  name_key   text not null unique,
  emblem     text not null default 'shield',
  color      text not null default 'yellow'
             check (color in ('yellow', 'cyan', 'pink', 'green', 'orange', 'lilac')),
  owner_id   uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.clan_members (
  clan_id   uuid not null references public.clans(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  role      text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (clan_id, user_id)
);
create index if not exists clan_members_user_idx on public.clan_members(user_id);

-- Invite code: only members see it (no public read)
create table if not exists public.clan_invites (
  clan_id uuid primary key references public.clans(id) on delete cascade,
  code    text not null unique check (code ~ '^[A-Z0-9]{6}$')
);

alter table public.rooms
  add column if not exists clan_id uuid references public.clans(id) on delete set null;
alter table public.run_scores
  add column if not exists clan_id uuid references public.clans(id) on delete set null;
create index if not exists rooms_clan_id_idx on public.rooms(clan_id) where clan_id is not null;
create index if not exists run_scores_clan_id_idx on public.run_scores(clan_id) where clan_id is not null;

alter table public.clans enable row level security;
alter table public.clan_members enable row level security;
alter table public.clan_invites enable row level security;

drop policy if exists "public read clans" on public.clans;
create policy "public read clans" on public.clans
  for select to anon, authenticated using (true);
drop policy if exists "public read clan_members" on public.clan_members;
create policy "public read clan_members" on public.clan_members
  for select to anon, authenticated using (true);
-- clan_invites: no policies -> nobody reads it directly

grant select on public.clans, public.clan_members to anon, authenticated;

-- A deleted clan frees its name
create or replace function public.clans_free_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.names where key = old.name_key and owner_id = old.id;
  return old;
end;
$$;

drop trigger if exists clans_free_name on public.clans;
create trigger clans_free_name
  after delete on public.clans
  for each row execute function public.clans_free_name();

-- The owner leaves (or deletes the account): the oldest member takes over;
-- nobody left: the clan is deleted
create or replace function public.clan_members_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next uuid;
begin
  if old.role <> 'owner' then
    return old;
  end if;
  if not exists (select 1 from public.clans where id = old.clan_id) then
    return old;
  end if;
  select m.user_id into v_next
  from public.clan_members m
  where m.clan_id = old.clan_id
  order by m.joined_at asc
  limit 1;
  if v_next is null then
    delete from public.clans where id = old.clan_id;
  else
    update public.clan_members set role = 'owner'
      where clan_id = old.clan_id and user_id = v_next;
    update public.clans set owner_id = v_next where id = old.clan_id;
  end if;
  return old;
end;
$$;

drop trigger if exists clan_members_after_delete on public.clan_members;
create trigger clan_members_after_delete
  after delete on public.clan_members
  for each row execute function public.clan_members_after_delete();

-- -----------------------------------------------------------------------------
-- 2. Funciones
-- -----------------------------------------------------------------------------
create or replace function public.random_clan_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
  from generate_series(1, 6);
$$;

create or replace function public.is_clan_member(p_clan_id uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.clan_members m
    where m.clan_id = p_clan_id and m.user_id = p_user
  );
$$;

-- Clan as JSON; with the invite code when the caller is a member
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

-- Errors: not_authenticated, no_profile, name_invalid, name_reserved,
-- name_taken, clan_limit, emblem_invalid
create or replace function public.create_clan(p_name text, p_emblem text, p_color text)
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

  insert into public.clans(id, name, name_key, emblem, color, owner_id, created_by)
  values (v_id, v_name, v_key, p_emblem, coalesce(p_color, 'yellow'), v_uid, v_uid);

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

create or replace function public.get_my_clans()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(public.clan_json(m.clan_id) order by m.joined_at), '[]'::jsonb)
  from public.clan_members m
  where m.user_id = auth.uid();
$$;

-- Preview before joining (name, emblem, members)
create or replace function public.get_clan_by_code(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.clan_json(i.clan_id)
  from public.clan_invites i
  where i.code = upper(btrim(p_code));
$$;

create or replace function public.add_clan_member(p_clan_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'no_profile';
  end if;
  if not public.is_clan_member(p_clan_id, v_uid) then
    if (select count(*) from public.clan_members where clan_id = p_clan_id) >= 50 then
      raise exception 'clan_full';
    end if;
    insert into public.clan_members(clan_id, user_id, role)
    values (p_clan_id, v_uid, 'member')
    on conflict do nothing;
  end if;
  return public.clan_json(p_clan_id);
end;
$$;

-- Errors: clan_not_found, clan_full, not_authenticated, no_profile
create or replace function public.join_clan(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clan uuid;
begin
  select i.clan_id into v_clan from public.clan_invites i
  where i.code = upper(btrim(p_code));
  if v_clan is null then
    raise exception 'clan_not_found';
  end if;
  return public.add_clan_member(v_clan);
end;
$$;

-- Played in a clan's room (as an account): joining needs no code
create or replace function public.join_clan_from_room(p_room_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clan uuid;
begin
  select r.clan_id into v_clan
  from public.rooms r
  where r.code = p_room_code
    and r.clan_id is not null
    and exists (
      select 1 from public.room_players p
      where p.room_id = r.id and p.user_id = auth.uid()
    );
  if v_clan is null then
    raise exception 'clan_not_found';
  end if;
  return public.add_clan_member(v_clan);
end;
$$;

create or replace function public.leave_clan(p_clan_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.clan_members
  where clan_id = p_clan_id and user_id = auth.uid();
$$;

create or replace function public.kick_clan_member(p_clan_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.clans where id = p_clan_id and owner_id = auth.uid()) then
    raise exception 'not_owner';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'not_owner';
  end if;
  delete from public.clan_members where clan_id = p_clan_id and user_id = p_user_id;
  return public.clan_json(p_clan_id);
end;
$$;

create or replace function public.regen_clan_code(p_clan_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if not exists (select 1 from public.clans where id = p_clan_id and owner_id = auth.uid()) then
    raise exception 'not_owner';
  end if;
  loop
    v_code := public.random_clan_code();
    begin
      update public.clan_invites set code = v_code where clan_id = p_clan_id;
      exit;
    exception when unique_violation then
    end;
  end loop;
  return public.clan_json(p_clan_id);
end;
$$;

create or replace function public.update_clan(p_clan_id uuid, p_emblem text, p_color text)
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
  update public.clans set emblem = p_emblem, color = p_color where id = p_clan_id;
  return public.clan_json(p_clan_id);
end;
$$;

-- The clan whose name this is, if the caller belongs to it
create or replace function public.member_clan_by_name(p_name text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from public.clans c
  where c.name_key = public.name_key(p_name)
    and public.is_clan_member(c.id, auth.uid());
$$;

-- -----------------------------------------------------------------------------
-- 3. Nombre de grupo: libre, el propio o el de un clan del que se es miembro
-- -----------------------------------------------------------------------------
create or replace function public.assert_name_usable(p_name text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.names n
    where n.key = public.name_key(p_name)
      and n.owner_id is distinct from auth.uid()
      and not (n.kind = 'clan' and public.is_clan_member(n.owner_id, auth.uid()))
  ) then
    raise exception 'name_taken';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Salas y partidas de grupo con clan
-- -----------------------------------------------------------------------------
create or replace function public.create_room_with_host(
  p_code text, p_host_name text, p_difficulty text, p_room_name text,
  p_game_mode text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room_id bigint;
  v_host_player_id bigint;
  v record;
  v_room_name text;
  v_clan uuid;
  v_mode text := coalesce(nullif(btrim(p_game_mode), ''), 'infinite');
begin
  if v_mode not in ('infinite', 'babel', 'relampago') then
    raise exception 'Unknown game mode';
  end if;

  select * into v from public.player_identity(p_host_name);
  v_room_name := coalesce(nullif(btrim(p_room_name), ''), v.o_name);
  -- Group name: free, the host's own, or one of the host's clans
  perform public.assert_name_usable(v_room_name);
  if nullif(btrim(p_room_name), '') is not null then
    v_clan := public.member_clan_by_name(v_room_name);
    if v_clan is not null then
      select c.name into v_room_name from public.clans c where c.id = v_clan;
    end if;
  end if;

  insert into public.rooms(code, state, players, name, difficulty, game_mode, clan_id)
  values (p_code, 'room', 'multi', v_room_name, p_difficulty, v_mode, v_clan)
  returning id into v_room_id;

  insert into public.room_players(room_id, name, role, score, user_id)
  values (v_room_id, v.o_name, 'host', 0, v.o_user)
  returning id into v_host_player_id;

  return json_build_object(
    'room_id', v_room_id,
    'code', p_code,
    'state', 'room',
    'players', 'multi',
    'host_player_id', v_host_player_id,
    'host_name', v.o_name,
    'name', v_room_name,
    'difficulty', p_difficulty,
    'game_mode', v_mode,
    'clan_id', v_clan
  );
exception
  when unique_violation then
    raise exception 'Room code already exists';
end;
$$;

create or replace function public.insert_run_score(
  p_mode text, p_difficulty text, p_language text, p_name text,
  p_score integer, p_level integer, p_won boolean, p_duration_ms integer,
  p_details jsonb, p_players text, p_device_id text
)
returns public.run_scores
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.run_scores%rowtype;
  v_name text;
  v_user uuid;
  v_clan uuid;
  v_players text := coalesce(p_players, 'single');
begin
  if v_players = 'multi' then
    -- Group name (room): free, the caller's own or one of its clans
    perform public.assert_name_usable(p_name);
    v_name := btrim(p_name);
    v_user := null;
    v_clan := public.member_clan_by_name(p_name);
    if v_clan is not null then
      select c.name into v_name from public.clans c where c.id = v_clan;
    end if;
  else
    select o_name, o_user into v_name, v_user from public.player_identity(p_name);
  end if;

  insert into public.run_scores
    (mode, difficulty, language, name, score, level, won, duration_ms, details,
     players, user_id, device_id, clan_id)
  values
    (p_mode, p_difficulty, coalesce(p_language, 'es'), v_name, p_score,
     p_level, coalesce(p_won, false), p_duration_ms, p_details, v_players,
     v_user, nullif(btrim(p_device_id), ''), v_clan)
  returning * into r;
  return r;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Estado de la sala: su clan
-- -----------------------------------------------------------------------------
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
                                  'emblem', c.emblem, 'color', c.color)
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

-- -----------------------------------------------------------------------------
-- Permisos
-- -----------------------------------------------------------------------------
revoke execute on function public.clans_free_name() from public, anon, authenticated;
revoke execute on function public.clan_members_after_delete() from public, anon, authenticated;
revoke execute on function public.random_clan_code() from public, anon, authenticated;
revoke execute on function public.add_clan_member(uuid) from public, anon, authenticated;

grant execute on function public.is_clan_member(uuid, uuid) to anon, authenticated;
grant execute on function public.clan_json(uuid) to anon, authenticated;
grant execute on function public.get_clan_by_code(text) to anon, authenticated;
grant execute on function public.member_clan_by_name(text) to anon, authenticated;

revoke execute on function public.create_clan(text, text, text) from public, anon;
grant execute on function public.create_clan(text, text, text) to authenticated;
revoke execute on function public.get_my_clans() from public, anon;
grant execute on function public.get_my_clans() to authenticated;
revoke execute on function public.join_clan(text) from public, anon;
grant execute on function public.join_clan(text) to authenticated;
revoke execute on function public.join_clan_from_room(text) from public, anon;
grant execute on function public.join_clan_from_room(text) to authenticated;
revoke execute on function public.leave_clan(uuid) from public, anon;
grant execute on function public.leave_clan(uuid) to authenticated;
revoke execute on function public.kick_clan_member(uuid, uuid) from public, anon;
grant execute on function public.kick_clan_member(uuid, uuid) to authenticated;
revoke execute on function public.regen_clan_code(uuid) from public, anon;
grant execute on function public.regen_clan_code(uuid) to authenticated;
revoke execute on function public.update_clan(uuid, text, text) from public, anon;
grant execute on function public.update_clan(uuid, text, text) to authenticated;

commit;
