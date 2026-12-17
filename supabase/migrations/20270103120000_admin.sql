-- =============================================================================
-- Roles and the admin panel ("MI USUARIO" › ADMIN)
-- =============================================================================
-- Additive (needs 20270102120000_data_and_security):
--   user_roles   the accounts' roles: 'user' (everyone, by default) or
--                'admin'. Apart from profiles on
--                purpose: profiles can be read by anyone (and old apps read
--                all its columns), roles can't
--   admin_log    every action taken from the panel (who, what, on what)
--   is_admin()   whether the signed-in account is an admin (the app asks it
--                to show the tab)
--   admin_*      the panel's reads and actions; all check is_admin() first
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Roles
-- -----------------------------------------------------------------------------
create table if not exists public.user_roles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       text not null default 'user' check (role in ('user', 'admin')),
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users (id) on delete set null
);
alter table public.user_roles enable row level security;

-- Every account has its row: 'user' when it gets its profile
create or replace function public.profiles_default_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_roles (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
exception when others then
  raise warning 'profiles_default_role: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists profiles_default_role on public.profiles;
create trigger profiles_default_role
  after insert on public.profiles
  for each row execute function public.profiles_default_role();

insert into public.user_roles (user_id)
select p.id from public.profiles p
on conflict (user_id) do nothing;

create table if not exists public.admin_log (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  admin_id  uuid references auth.users (id) on delete set null,
  action    text not null,
  target    text,
  details   jsonb
);
create index if not exists admin_log_at_idx on public.admin_log (at desc);
alter table public.admin_log enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'admin'
  );
$$;

create or replace function public.assert_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.admin_note(p_action text, p_target text, p_details jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.admin_log (admin_id, action, target, details)
  values (auth.uid(), p_action, p_target, p_details);
$$;

-- -----------------------------------------------------------------------------
-- 2. Summary: the daily rows of the last days and a few totals
-- -----------------------------------------------------------------------------
create or replace function public.admin_summary(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from date := (now() at time zone 'Europe/Madrid')::date
                 - least(greatest(coalesce(p_days, 30), 1), 400) + 1;
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'from', v_from,
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
        'day', s.day, 'mode', s.mode, 'difficulty', s.difficulty, 'language', s.language,
        'players', s.players, 'started', s.started, 'finished', s.finished,
        'abandoned', s.abandoned, 'abandoned_rounds', s.abandoned_rounds,
        'rounds', s.rounds, 'duration_ms', s.duration_ms,
        'accounts', s.accounts, 'devices', s.devices, 'new_accounts', s.new_accounts
      ) order by s.day)
      from public.daily_stats s where s.day >= v_from
    ), '[]'::jsonb),
    'totals', jsonb_build_object(
      'accounts', (select count(*) from public.profiles),
      'games', (select count(*) from public.games),
      'devices', (select count(distinct g.device_id) from public.games g
                  where g.user_id is null and g.device_id is not null),
      'playing', (select count(*) from public.games g
                  where g.state = 'playing' and g.updated_at > now() - interval '15 minutes'),
      'requests', (select count(*) from public.requests r
                   where r.type = 'word' and r.state = 'to_do'),
      'feedback', (select count(*) from public.requests r
                   where r.type = 'feedback' and r.state = 'to_do'),
      'db_bytes', pg_database_size(current_database())
    )
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Players: accounts and guests (by device), searched by name
-- -----------------------------------------------------------------------------
create or replace function public.admin_players(p_query text default null, p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'accounts', coalesce((
      select jsonb_agg(a order by a->>'last' desc nulls last)
      from (
        select jsonb_strip_nulls(jsonb_build_object(
          'id', p.id, 'name', p.name, 'created_at', p.created_at,
          'icon', p.icon, 'icon_color', p.icon_color, 'icon_ink', p.icon_ink,
          'admin', case when r.role = 'admin' then true end,
          'games', (select count(*) from public.games g where g.user_id = p.id)
                   + (select count(*) from public.game_players gp where gp.user_id = p.id),
          'last', greatest(
            (select max(g.updated_at) from public.games g where g.user_id = p.id),
            u.last_sign_in_at)
        )) as a
        from public.profiles p
        join auth.users u on u.id = p.id
        left join public.user_roles r on r.user_id = p.id
        where v_q is null or p.name ilike '%' || v_q || '%'
           or p.id::text = v_q
        order by greatest(
          (select max(g.updated_at) from public.games g where g.user_id = p.id),
          u.last_sign_in_at) desc nulls last
        limit v_limit
      ) x
    ), '[]'::jsonb),
    'guests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'device', d.device_id, 'name', d.name, 'games', d.games, 'last', d.last
      ) order by d.last desc)
      from (
        select g.device_id,
               (array_agg(g.name order by g.started_at desc))[1] as name,
               count(*) as games, max(g.updated_at) as last
        from public.games g
        where g.user_id is null and g.device_id is not null and g.room_code is null
        group by g.device_id
        having v_q is null
            or bool_or(g.name ilike '%' || v_q || '%')
            or g.device_id = v_q
        order by max(g.updated_at) desc
        limit v_limit
      ) d
    ), '[]'::jsonb)
  );
end;
$$;

-- One player: an account (p_user) or a guest's device (p_device)
create or replace function public.admin_player(p_user uuid default null, p_device text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_out jsonb;
begin
  perform public.assert_admin();
  if p_user is not null then
    select jsonb_strip_nulls(jsonb_build_object(
      'id', p.id, 'name', p.name, 'created_at', p.created_at,
      'name_changed_at', p.name_changed_at,
      'icon', p.icon, 'icon_color', p.icon_color, 'icon_ink', p.icon_ink,
      'language', p.language, 'word_language', p.word_language,
      'admin', case when r.role = 'admin' then true end,
      'last_sign_in', u.last_sign_in_at,
      'providers', u.raw_app_meta_data->'providers',
      'clans', (select jsonb_agg(c.name order by c.name)
                from public.clan_members m join public.clans c on c.id = m.clan_id
                where m.user_id = p.id),
      'devices', (select count(distinct g.device_id) from public.games g
                  where g.user_id = p.id and g.device_id is not null),
      'platforms', (select jsonb_agg(distinct g.platform) from public.games g
                    where g.user_id = p.id and g.platform is not null)
    ))
    into v_out
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.user_roles r on r.user_id = p.id
    where p.id = p_user;
  elsif coalesce(btrim(p_device), '') <> '' then
    select jsonb_strip_nulls(jsonb_build_object(
      'device', p_device,
      'name', (array_agg(g.name order by g.started_at desc))[1],
      'names', jsonb_agg(distinct g.name),
      'first', min(g.started_at),
      'platforms', jsonb_agg(distinct g.platform) filter (where g.platform is not null)
    ))
    into v_out
    from public.games g
    where g.device_id = p_device and g.user_id is null;
  end if;
  if v_out is null then
    return null;
  end if;

  -- Per mode: games, finished, best and total time
  return v_out || jsonb_build_object('modes', coalesce((
    select jsonb_agg(jsonb_build_object(
      'mode', m.mode, 'games', m.games, 'finished', m.finished,
      'best', m.best, 'duration_ms', m.duration_ms, 'last', m.last
    ) order by m.games desc)
    from (
      select g.mode, count(*) as games,
             count(*) filter (where g.state = 'finished') as finished,
             max(g.score) as best, coalesce(sum(g.duration_ms), 0) as duration_ms,
             max(g.started_at) as last
      from public.games g
      where (p_user is not null and (g.user_id = p_user or g.id in (
               select gp.game_id from public.game_players gp where gp.user_id = p_user)))
         or (p_user is null and g.device_id = p_device and g.user_id is null)
      group by g.mode
    ) m
  ), '[]'::jsonb));
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Games: of a player or everyone's, newest first; one whole
-- -----------------------------------------------------------------------------
create or replace function public.admin_games(
  p_user uuid default null, p_device text default null, p_mode text default null,
  p_before timestamptz default null, p_limit integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return (
    with picked as (
      select g.*,
             (select gp.seat from public.game_players gp
              where gp.game_id = g.id and p_user is not null and gp.user_id = p_user
              limit 1) as seat
      from public.games g
      where (p_user is null or g.user_id = p_user or g.id in (
               select gp.game_id from public.game_players gp where gp.user_id = p_user))
        and (p_device is null or (g.device_id = p_device and g.user_id is null))
        and (p_mode is null or g.mode = p_mode)
        and (p_before is null or g.started_at < p_before)
      order by g.started_at desc
      limit least(greatest(coalesce(p_limit, 30), 1), 100)
    )
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', p.id, 'mode', p.mode, 'difficulty', p.difficulty, 'language', p.language,
      'state', p.state, 'players', p.players, 'name', p.name, 'room', p.room_code,
      'score', p.score, 'level', p.level, 'rounds', p.rounds, 'perfects', p.perfects,
      'won', p.won, 'duration_ms', p.duration_ms, 'challenge', p.challenge_number,
      'started_at', p.started_at, 'user_id', p.user_id, 'device_id', p.device_id,
      'platform', p.platform,
      'removed', case when coalesce(p.data ? 'removed', false) then true end,
      'my_score', gp.score, 'my_place', gp.place
    )) order by p.started_at desc), '[]'::jsonb)
    from picked p
    left join public.game_players gp on gp.game_id = p.id and gp.seat = p.seat
  );
end;
$$;

create or replace function public.admin_game(p_id bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g public.games%rowtype;
  v_details jsonb;
begin
  perform public.assert_admin();
  select * into g from public.games where id = p_id;
  if not found then
    return null;
  end if;
  if g.source = 'run_scores' then
    select s.details - 'log' into v_details from public.run_scores s where s.id = g.source_id;
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'id', g.id, 'mode', g.mode, 'difficulty', g.difficulty, 'language', g.language,
    'state', g.state, 'players', g.players, 'name', g.name, 'room', g.room_code,
    'score', g.score, 'level', g.level, 'rounds', g.rounds, 'perfects', g.perfects,
    'won', g.won, 'duration_ms', g.duration_ms, 'challenge', g.challenge_number,
    'started_at', g.started_at, 'updated_at', g.updated_at, 'clan_id', g.clan_id,
    'user_id', g.user_id, 'device_id', g.device_id, 'build', g.build, 'platform', g.platform,
    'source', g.source,
    -- (its score can be taken out of the rankings: a solo score or a run's)
    'removable', case when not coalesce(g.data ? 'removed', false) and (
                   (g.source = 'run_scores' and exists (
                      select 1 from public.run_scores s where s.id = g.source_id))
                   or (g.source = 'rooms' and exists (
                      select 1 from public.rooms r where r.id = g.source_id and r.code is null)))
                 then true end,
    'data', g.data, 'details', v_details,
    'seats', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                'seat', gp.seat, 'name', gp.name, 'score', gp.score, 'place', gp.place,
                'user_id', gp.user_id,
                'host', case when gp.host then true end))
              order by gp.place nulls last, gp.seat)
              from public.game_players gp where gp.game_id = g.id)
  ));
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Words: the players' requests, and the boards with the words found
-- -----------------------------------------------------------------------------
create or replace function public.admin_requests(
  p_type text default 'word', p_state text default 'to_do',
  p_before bigint default null, p_limit integer default 100
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', r.id, 'type', r.type, 'word', r.word, 'original_word', r.original_word,
      'difficulty', r.difficulty, 'action', r.action, 'state', r.state,
      'message', r.message, 'room_name', r.room_name, 'language', r.language,
      'created_at', r.created_at
    )) order by r.id desc)
    from (
      select * from public.requests r
      where r.type = coalesce(p_type, 'word')
        and (p_state is null or r.state = p_state)
        and (p_before is null or r.id < p_before)
      order by r.id desc
      limit least(greatest(coalesce(p_limit, 100), 1), 500)
    ) r
  ), '[]'::jsonb);
end;
$$;

-- (the requests' trigger calls normalize_text unqualified: from a function
-- with an empty search_path it wasn't found)
alter function public.normalize_request_word() set search_path = public;

-- Done / ignored / to do again (both state columns, as the SQL used to)
create or replace function public.admin_set_requests(p_ids bigint[], p_state text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  perform public.assert_admin();
  if p_state not in ('to_do', 'done', 'ignore') then
    raise exception 'invalid state';
  end if;
  update public.requests
    set state = p_state,
        status = case p_state when 'ignore' then 'ignored' else p_state end,
        updated_at = now()
  where id = any (p_ids);
  get diagnostics v_n = row_count;
  perform public.admin_note('requests', array_to_string(p_ids, ','), jsonb_build_object('state', p_state));
  return v_n;
end;
$$;

-- Each board (word, difficulty, count to find; rooms without a count): rounds played and how
-- many times each word was found. The app works out the board's words with
-- the dictionaries (as scripts/word-stats.ts does)
create or replace function public.admin_word_boards(
  p_language text default 'es', p_days integer default 365
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return coalesce((
    -- (rooms too: the words of all its players; their rounds have no count)
    with rounds as (
      select row_number() over () as id, r.difficulty as d, lower(r.word) as w,
             r.total as n, r.found as f
      from admin.word_rounds r
      where r.language = coalesce(p_language, 'es')
        and r.started_at > now() - make_interval(days => least(greatest(coalesce(p_days, 365), 1), 3650))
        and jsonb_typeof(r.found) = 'array'
    ),
    boards as (
      select d, w, n, count(*) as times
      from rounds group by d, w, n
    ),
    found as (
      select d, w, n, lower(x.value #>> '{}') as word, count(distinct id) as c
      from rounds cross join lateral jsonb_array_elements(f) x
      group by 1, 2, 3, 4
    )
    select jsonb_agg(jsonb_build_object(
      'd', b.d, 'w', b.w, 'n', b.n, 'r', b.times,
      'f', coalesce((select jsonb_object_agg(fo.word, fo.c) from found fo
                     where fo.d = b.d and fo.w = b.w and fo.n is not distinct from b.n), '{}'::jsonb)
    ))
    from boards b
  ), '[]'::jsonb);
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Actions
-- -----------------------------------------------------------------------------
-- Admin or not (never the last admin taking it off themselves)
create or replace function public.admin_set_role(p_user uuid, p_admin boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if not exists (select 1 from public.profiles p where p.id = p_user) then
    raise exception 'not found';
  end if;
  if p_admin then
    insert into public.user_roles (user_id, role, granted_by)
    values (p_user, 'admin', auth.uid())
    on conflict (user_id) do update set role = 'admin', granted_by = auth.uid(), granted_at = now();
  else
    if (select count(*) from public.user_roles r where r.role = 'admin' and r.user_id <> p_user) = 0 then
      raise exception 'last admin';
    end if;
    insert into public.user_roles (user_id, role, granted_by)
    values (p_user, 'user', auth.uid())
    on conflict (user_id) do update set role = 'user', granted_by = auth.uid(), granted_at = now();
  end if;
  perform public.admin_note(case when p_admin then 'role_admin' else 'role_player' end,
                            p_user::text, null);
  return p_admin;
end;
$$;

-- A new name for an account (an offensive one): as if they'd picked it, but
-- without the 30-day wait, and it doesn't start one
create or replace function public.admin_rename_user(p_user uuid, p_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(p_name);
  v_key text := public.name_key(p_name);
  v_prof public.profiles%rowtype;
begin
  perform public.assert_admin();
  select * into v_prof from public.profiles where id = p_user;
  if not found then
    raise exception 'not found';
  end if;
  if not public.is_valid_name(v_name) then
    raise exception 'name_invalid';
  end if;
  if exists (select 1 from public.reserved_names r where r.key = v_key) then
    raise exception 'name_reserved';
  end if;

  if v_prof.name_key = v_key then
    update public.profiles set name = v_name where id = p_user;
    update public.names set display = v_name where key = v_key;
  else
    insert into public.names (key, display, kind, owner_id)
    values (v_key, v_name, 'player', p_user);
    delete from public.names where key = v_prof.name_key and owner_id = p_user;
    update public.profiles set name = v_name, name_key = v_key where id = p_user;
  end if;

  -- Their solo scores and games follow (as claim_profile_name)
  update public.rooms set name = v_name where user_id = p_user and players = 'single';
  update public.run_scores set name = v_name where user_id = p_user and players = 'single';
  update public.games set name = v_name where user_id = p_user and room_code is null and players = 1;

  perform public.admin_note('rename', p_user::text,
                            jsonb_build_object('from', v_prof.name, 'to', v_name));
  return v_name;
exception
  when unique_violation then
    raise exception 'name_taken';
end;
$$;

-- Takes a game's score out of the rankings (cheating): the ranking row goes,
-- the game stays in the history with 0 points and what it had in data.removed
create or replace function public.admin_remove_score(p_game bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.games%rowtype;
  v_ok boolean := false;
begin
  perform public.assert_admin();
  select * into g from public.games where id = p_game for update;
  if not found or coalesce(g.data ? 'removed', false) then
    return false;
  end if;
  if g.source = 'run_scores' then
    delete from public.run_scores where id = g.source_id;
    v_ok := found;
  elsif g.source = 'rooms' then
    -- (solo scores only: a room's row has its players and rounds hanging on it)
    delete from public.rooms where id = g.source_id and code is null;
    v_ok := found;
  end if;
  if not v_ok then
    return false;
  end if;
  update public.games set
    data = coalesce(data, '{}'::jsonb) || jsonb_build_object('removed', jsonb_build_object(
      'at', now(), 'score', g.score, 'level', g.level, 'won', g.won)),
    score = 0, level = 0, won = false, updated_at = now()
  where id = g.id;
  perform public.admin_note('remove_score', g.id::text, jsonb_build_object(
    'name', g.name, 'mode', g.mode, 'score', g.score, 'level', g.level,
    'source', g.source, 'source_id', g.source_id));
  return true;
end;
$$;

-- What the panel did lately
create or replace function public.admin_actions(p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'at', l.at, 'admin', p.name, 'action', l.action, 'target', l.target, 'details', l.details
    )) order by l.at desc)
    from (select * from public.admin_log order by at desc
          limit least(greatest(coalesce(p_limit, 50), 1), 200)) l
    left join public.profiles p on p.id = l.admin_id
  ), '[]'::jsonb);
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. Permissions; the first admin
-- -----------------------------------------------------------------------------
revoke all on function public.assert_admin() from public, anon, authenticated;
revoke all on function public.profiles_default_role() from public, anon, authenticated;
revoke all on function public.admin_note(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_summary(integer) to authenticated;
grant execute on function public.admin_players(text, integer) to authenticated;
grant execute on function public.admin_player(uuid, text) to authenticated;
grant execute on function public.admin_games(uuid, text, text, timestamptz, integer) to authenticated;
grant execute on function public.admin_game(bigint) to authenticated;
grant execute on function public.admin_requests(text, text, bigint, integer) to authenticated;
grant execute on function public.admin_set_requests(bigint[], text) to authenticated;
grant execute on function public.admin_word_boards(text, integer) to authenticated;
grant execute on function public.admin_set_role(uuid, boolean) to authenticated;
grant execute on function public.admin_rename_user(uuid, text) to authenticated;
grant execute on function public.admin_remove_score(bigint) to authenticated;
grant execute on function public.admin_actions(integer) to authenticated;

-- MANUWU (the owner)
update public.user_roles set role = 'admin'
where user_id = 'c3b6b89f-09fc-4442-ae0f-df840bc3ab83';

commit;
