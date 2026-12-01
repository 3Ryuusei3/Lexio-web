-- =============================================================================
-- Cuentas (Supabase Auth) y nombres únicos
-- =============================================================================
-- Jugadores con cuenta (usuario + contraseña o Google) tienen un nombre único
-- y reservado; los invitados siguen jugando como siempre (nombre guardado en el
-- dispositivo, sin sesión) pero NO pueden usar el nombre de una cuenta.
--
-- Cambios ADITIVOS (la app vieja en caché sigue funcionando):
--   1. Tablas `names` (espacio único de nombres: jugadores y, más adelante,
--      clanes), `reserved_names` y `profiles`.
--   2. Columnas opcionales `user_id` / `device_id` en rooms, run_scores y
--      room_players.
--   3. Funciones de nombres y cuenta: name_key, is_valid_name, name_status,
--      claim_profile_name, login_email_for, claim_device_scores,
--      delete_my_account.
--   4. Guardar partidas y entrar en salas: las funciones de siempre (mismas
--      firmas) usan ahora la identidad: con cuenta, el nombre sale del perfil y
--      se guarda user_id; sin cuenta, un nombre de cuenta da 'name_taken'.
--      Variantes nuevas con p_device_id para las puntuaciones.
--   5. Salas: rt_room_players dice si el jugador tiene cuenta (check).
--      Los rankings NO llevan check.
--   6. requests: fuera las políticas de lectura/edición para 'authenticated'
--      (ahora cualquier jugador con cuenta es 'authenticated').
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Nombres
-- -----------------------------------------------------------------------------

-- Key used to compare names: letters and digits only (accents removed), so
-- "PEPE", "PE-PE", "PEPE!" and "PÉPE" are the same name.
create or replace function public.name_key(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    translate(upper(coalesce(p, '')),
              'ÁÀÂÄÃÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÑÇ',
              'AAAAAEEEEIIIIOOOOOUUUUNC'),
    '[^A-Z0-9]', '', 'g');
$$;

-- Same rule as the app (utils/index.ts): 3-12 characters of A-Z, digits and
-- common symbols, with at least 3 letters/digits.
create or replace function public.is_valid_name(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p, '') ~ '^[A-Z0-9_.,!?*#@&+$%~()-]{3,12}$'
     and length(public.name_key(p)) >= 3;
$$;

create table if not exists public.names (
  key        text primary key check (key ~ '^[A-Z0-9]{3,12}$'),
  display    text not null,
  kind       text not null check (kind in ('player', 'clan')),
  owner_id   uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists names_owner_idx on public.names(owner_id);

create table if not exists public.reserved_names (
  key text primary key
);
insert into public.reserved_names(key) values
  ('LEXIO'), ('WOSES'), ('ADMIN'), ('ADMINISTRADOR'), ('ADMINISTRATOR'),
  ('MOD'), ('MODERADOR'), ('MODERATOR'), ('SOPORTE'), ('SUPPORT'),
  ('STAFF'), ('SISTEMA'), ('SYSTEM'), ('ROOT'), ('INVITADO'), ('GUEST'),
  ('ANONIMO'), ('ANONYMOUS'), ('JUGADOR'), ('PLAYER'), ('NULL'),
  ('UNDEFINED'), ('GOOGLE'), ('SUPABASE')
on conflict do nothing;

create table if not exists public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  name            text not null,
  name_key        text not null unique,
  created_at      timestamptz not null default now(),
  name_changed_at timestamptz
);

-- A deleted profile (also when its auth user is deleted) frees its name
create or replace function public.profiles_free_name()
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

drop trigger if exists profiles_free_name on public.profiles;
create trigger profiles_free_name
  after delete on public.profiles
  for each row execute function public.profiles_free_name();

alter table public.names enable row level security;
alter table public.reserved_names enable row level security;
alter table public.profiles enable row level security;

drop policy if exists "public read names" on public.names;
create policy "public read names" on public.names
  for select to anon, authenticated using (true);
drop policy if exists "public read reserved_names" on public.reserved_names;
create policy "public read reserved_names" on public.reserved_names
  for select to anon, authenticated using (true);
drop policy if exists "public read profiles" on public.profiles;
create policy "public read profiles" on public.profiles
  for select to anon, authenticated using (true);

-- -----------------------------------------------------------------------------
-- 2. Columnas nuevas (opcionales)
-- -----------------------------------------------------------------------------
alter table public.rooms
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists device_id text;
alter table public.run_scores
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists device_id text;
alter table public.room_players
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create index if not exists rooms_user_id_idx on public.rooms(user_id) where user_id is not null;
create index if not exists rooms_device_id_idx on public.rooms(device_id) where device_id is not null;
create index if not exists run_scores_user_id_idx on public.run_scores(user_id) where user_id is not null;
create index if not exists run_scores_device_id_idx on public.run_scores(device_id) where device_id is not null;

-- -----------------------------------------------------------------------------
-- 3. Identidad
-- -----------------------------------------------------------------------------

-- Who is playing: with an account, its profile name and id; without one, the
-- name sent (which must not belong to an account or clan).
create or replace function public.player_identity(
  p_name text,
  out o_name text,
  out o_user uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  select p.name, p.id into o_name, o_user
  from public.profiles p
  where p.id = auth.uid();
  if o_user is not null then
    return;
  end if;

  if exists (select 1 from public.names n where n.key = public.name_key(p_name)) then
    raise exception 'name_taken';
  end if;
  o_name := btrim(p_name);
  o_user := null;
end;
$$;

-- A group / room name: free, or the caller's own name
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
  ) then
    raise exception 'name_taken';
  end if;
end;
$$;

-- For the name field: invalid | reserved | taken | mine | free
create or replace function public.name_status(p_name text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_key text := public.name_key(p_name);
  v_owner uuid;
begin
  if not public.is_valid_name(p_name) then
    return 'invalid';
  end if;
  if exists (select 1 from public.reserved_names r where r.key = v_key) then
    return 'reserved';
  end if;
  select n.owner_id into v_owner from public.names n where n.key = v_key;
  if v_owner is null then
    return 'free';
  end if;
  if v_owner = auth.uid() then
    return 'mine';
  end if;
  return 'taken';
end;
$$;

-- Picks (first time) or changes (once every 30 days) the account's name.
-- Errors: not_authenticated, name_invalid, name_reserved, name_taken,
-- name_cooldown.
create or replace function public.claim_profile_name(p_name text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(p_name);
  v_key text := public.name_key(p_name);
  v_prof public.profiles%rowtype;
  v_has_profile boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if not public.is_valid_name(v_name) then
    raise exception 'name_invalid';
  end if;
  if exists (select 1 from public.reserved_names r where r.key = v_key) then
    raise exception 'name_reserved';
  end if;

  select * into v_prof from public.profiles where id = v_uid;
  v_has_profile := found;

  if v_has_profile and v_prof.name_key = v_key then
    -- Same name, other symbols ("PEPE" -> "PEPE!"): no cooldown
    update public.profiles set name = v_name where id = v_uid;
    update public.names set display = v_name where key = v_key;
  else
    if v_has_profile and v_prof.name_changed_at is not null
       and v_prof.name_changed_at > now() - interval '30 days' then
      raise exception 'name_cooldown';
    end if;

    insert into public.names(key, display, kind, owner_id)
    values (v_key, v_name, 'player', v_uid);

    if v_has_profile then
      delete from public.names where key = v_prof.name_key and owner_id = v_uid;
      update public.profiles
        set name = v_name, name_key = v_key, name_changed_at = now()
        where id = v_uid;
    else
      insert into public.profiles(id, name, name_key)
      values (v_uid, v_name, v_key);
    end if;
  end if;

  -- The account's games follow its name in the rankings
  update public.rooms set name = v_name where user_id = v_uid and players = 'single';
  update public.run_scores set name = v_name where user_id = v_uid and players = 'single';

  return (
    select json_build_object('id', p.id, 'name', p.name, 'created_at', p.created_at,
                             'name_changed_at', p.name_changed_at)
    from public.profiles p where p.id = v_uid
  );
exception
  when unique_violation then
    raise exception 'name_taken';
end;
$$;

-- Username + password accounts sign in with an internal address that is never
-- written to (no email is ever sent). Only that internal address is returned,
-- never a real one.
create or replace function public.login_email_for(p_name text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.email::text
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.name_key = public.name_key(p_name)
    and u.email like '%@usuarios.lexio.invalid'
  limit 1;
$$;

-- After creating an account on a device: its guest games there with the same
-- name become the account's. Returns how many.
create or replace function public.claim_device_scores(p_device_id text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_prof public.profiles%rowtype;
  v_rooms integer;
  v_runs integer;
begin
  if v_uid is null or coalesce(btrim(p_device_id), '') = '' then
    return 0;
  end if;
  select * into v_prof from public.profiles where id = v_uid;
  if not found then
    return 0;
  end if;

  update public.rooms
    set user_id = v_uid, name = v_prof.name
    where device_id = p_device_id and user_id is null and players = 'single'
      and public.name_key(name) = v_prof.name_key;
  get diagnostics v_rooms = row_count;

  update public.run_scores
    set user_id = v_uid, name = v_prof.name
    where device_id = p_device_id and user_id is null and players = 'single'
      and public.name_key(name) = v_prof.name_key;
  get diagnostics v_runs = row_count;

  return v_rooms + v_runs;
end;
$$;

-- Deletes the caller's account: frees the name; its games stay in the
-- rankings without the check mark (user_id -> null).
create or replace function public.delete_my_account()
returns void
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
  delete from public.names where owner_id = v_uid and kind = 'player';
  delete from auth.users where id = v_uid;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Guardar partidas (variantes nuevas con p_device_id; las viejas delegan)
-- -----------------------------------------------------------------------------

create or replace function public.insert_score_with_next_id(
  p_name text, p_score integer, p_level integer, p_difficulty text,
  p_language text, p_created_at timestamptz, p_rounds numeric,
  p_perfects numeric, p_device_id text
)
returns setof public.rooms
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rooms%rowtype;
  v record;
begin
  select * into v from public.player_identity(p_name);
  insert into public.rooms (
    name, score, level, difficulty, language, created_at, rounds, perfects,
    state, players, user_id, device_id
  )
  values (
    v.o_name, p_score, p_level, p_difficulty, p_language, p_created_at,
    p_rounds, p_perfects, 'lost', 'single', v.o_user, nullif(btrim(p_device_id), '')
  )
  returning * into r;
  return next r;
end;
$$;

create or replace function public.insert_score_with_next_id(
  p_name text, p_score integer, p_level integer, p_difficulty text,
  p_language text, p_created_at timestamptz, p_rounds numeric,
  p_perfects numeric
)
returns setof public.rooms
language sql
security definer
set search_path = ''
as $$
  select * from public.insert_score_with_next_id(
    p_name, p_score, p_level, p_difficulty, p_language, p_created_at,
    p_rounds, p_perfects, null::text);
$$;

create or replace function public.insert_daily_challenge_score(
  p_name text, p_score integer, p_challenge_number integer,
  p_time_elapsed integer, p_language text, p_created_at timestamptz,
  p_perfects numeric, p_device_id text
)
returns setof public.rooms
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rooms%rowtype;
  v record;
begin
  select * into v from public.player_identity(p_name);
  -- `rounds` keeps the elapsed time in the daily challenge
  insert into public.rooms (
    name, score, level, difficulty, language, created_at, rounds, perfects,
    state, players, challenge_number, user_id, device_id
  )
  values (
    v.o_name, p_score, 1, 'daily', p_language, p_created_at, p_time_elapsed,
    p_perfects, 'lost', 'single', p_challenge_number, v.o_user,
    nullif(btrim(p_device_id), '')
  )
  returning * into r;
  return next r;
end;
$$;

create or replace function public.insert_daily_challenge_score(
  p_name text, p_score integer, p_challenge_number integer,
  p_time_elapsed integer, p_language text, p_created_at timestamptz,
  p_perfects numeric
)
returns setof public.rooms
language sql
security definer
set search_path = ''
as $$
  select * from public.insert_daily_challenge_score(
    p_name, p_score, p_challenge_number, p_time_elapsed, p_language,
    p_created_at, p_perfects, null::text);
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
  v_players text := coalesce(p_players, 'single');
begin
  if v_players = 'multi' then
    -- Group name (room): free or the caller's own
    perform public.assert_name_usable(p_name);
    v_name := btrim(p_name);
    v_user := null;
  else
    select o_name, o_user into v_name, v_user from public.player_identity(p_name);
  end if;

  insert into public.run_scores
    (mode, difficulty, language, name, score, level, won, duration_ms, details,
     players, user_id, device_id)
  values
    (p_mode, p_difficulty, coalesce(p_language, 'es'), v_name, p_score,
     p_level, coalesce(p_won, false), p_duration_ms, p_details, v_players,
     v_user, nullif(btrim(p_device_id), ''))
  returning * into r;
  return r;
end;
$$;

create or replace function public.insert_run_score(
  p_mode text, p_difficulty text, p_language text, p_name text,
  p_score integer, p_level integer, p_won boolean, p_duration_ms integer,
  p_details jsonb, p_players text
)
returns public.run_scores
language sql
security definer
set search_path = ''
as $$
  select public.insert_run_score(
    p_mode, p_difficulty, p_language, p_name, p_score, p_level, p_won,
    p_duration_ms, p_details, p_players, null::text);
$$;

-- -----------------------------------------------------------------------------
-- 5. Salas: crear y unirse con la identidad (mismas firmas)
-- -----------------------------------------------------------------------------

create or replace function public.create_room_with_host(p_code text, p_host_name text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room_id bigint;
  v_host_player_id bigint;
  v record;
begin
  select * into v from public.player_identity(p_host_name);

  insert into public.rooms(code, state, players)
  values (p_code, 'preparation', 'multi')
  returning id into v_room_id;

  insert into public.room_players(room_id, name, role, score, user_id)
  values (v_room_id, v.o_name, 'host', 0, v.o_user)
  returning id into v_host_player_id;

  return json_build_object(
    'room_id', v_room_id,
    'code', p_code,
    'state', 'preparation',
    'players', 'multi',
    'host_player_id', v_host_player_id
  );
exception
  when unique_violation then
    raise exception 'Room code already exists';
end;
$$;

create or replace function public.create_room_with_host(
  p_code text, p_host_name text, p_difficulty text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.create_room_with_host(p_code, p_host_name, p_difficulty, '', 'infinite');
end;
$$;

create or replace function public.create_room_with_host(
  p_code text, p_host_name text, p_difficulty text, p_room_name text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.create_room_with_host(p_code, p_host_name, p_difficulty, p_room_name, 'infinite');
end;
$$;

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
  v_mode text := coalesce(nullif(btrim(p_game_mode), ''), 'infinite');
begin
  if v_mode not in ('infinite', 'babel', 'relampago') then
    raise exception 'Unknown game mode';
  end if;

  select * into v from public.player_identity(p_host_name);
  v_room_name := coalesce(nullif(btrim(p_room_name), ''), v.o_name);
  -- Group name: free or the host's own
  perform public.assert_name_usable(v_room_name);

  insert into public.rooms(code, state, players, name, difficulty, game_mode)
  values (p_code, 'room', 'multi', v_room_name, p_difficulty, v_mode)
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
    'game_mode', v_mode
  );
exception
  when unique_violation then
    raise exception 'Room code already exists';
end;
$$;

create or replace function public.join_room_as_player(
  p_code text, p_player_name text, p_supported_modes text[]
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room record;
  v_player_id bigint;
  v record;
begin
  select id, code, state, players, game_mode
  into v_room
  from public.rooms
  where code = p_code;

  if not found then
    raise exception 'Room not found';
  end if;

  -- Room of a mode this version of the app doesn't know
  if not (v_room.game_mode = any(coalesce(p_supported_modes, array['infinite']))) then
    raise exception 'update_required';
  end if;

  -- Only while the room is waiting
  if v_room.state <> 'room' then
    raise exception 'Room not joinable';
  end if;

  select * into v from public.player_identity(p_player_name);

  insert into public.room_players(room_id, name, role, score, user_id)
  values (v_room.id, v.o_name, 'player', 0, v.o_user)
  returning id into v_player_id;

  return json_build_object(
    'room_id', v_room.id,
    'code', v_room.code,
    'state', v_room.state,
    'players', v_room.players,
    'player_id', v_player_id,
    'player_name', v.o_name,
    'game_mode', v_room.game_mode
  );
end;
$$;

-- Room players: also whether they have an account (check mark)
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
        'verified', p.user_id is not null
      )
      order by p.id
    ),
    '[]'::jsonb
  )
  from public.room_players p
  where p.room_id = p_room_id;
$$;

-- -----------------------------------------------------------------------------
-- 6. requests: solo insertar (lectura y edición desde el panel de Supabase)
-- -----------------------------------------------------------------------------
drop policy if exists "Allow authenticated reads on requests" on public.requests;
drop policy if exists "Allow authenticated updates on requests" on public.requests;

-- -----------------------------------------------------------------------------
-- Permisos
-- -----------------------------------------------------------------------------
grant select on public.names, public.reserved_names, public.profiles to anon, authenticated;

grant execute on function public.name_key(text) to anon, authenticated;
grant execute on function public.is_valid_name(text) to anon, authenticated;
grant execute on function public.name_status(text) to anon, authenticated;
grant execute on function public.login_email_for(text) to anon, authenticated;
grant execute on function public.player_identity(text) to anon, authenticated;
grant execute on function public.assert_name_usable(text) to anon, authenticated;

revoke execute on function public.claim_profile_name(text) from public, anon;
grant execute on function public.claim_profile_name(text) to authenticated;
revoke execute on function public.claim_device_scores(text) from public, anon;
grant execute on function public.claim_device_scores(text) to authenticated;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
revoke execute on function public.profiles_free_name() from public, anon, authenticated;

grant execute on function public.insert_score_with_next_id(text, integer, integer, text, text, timestamptz, numeric, numeric, text) to anon, authenticated;
grant execute on function public.insert_daily_challenge_score(text, integer, integer, integer, text, timestamptz, numeric, text) to anon, authenticated;
grant execute on function public.insert_run_score(text, text, text, text, integer, integer, boolean, integer, jsonb, text, text) to anon, authenticated;

commit;
