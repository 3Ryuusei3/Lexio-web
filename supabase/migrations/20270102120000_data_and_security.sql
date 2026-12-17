-- =============================================================================
-- Data and security: daily summary, access log, deleted accounts, stats
-- =============================================================================
-- Additive (needs 20270101120000_game_history):
--   daily_stats      one row a day per mode / difficulty / language / solo-room
--                    (and an 'all' row: people, new accounts), kept forever,
--                    rebuilt for the last 3 days by run_maintenance
--   access_log       IP and browser per device / account and day (security,
--                    abuse, cheating), 90 days; log_session() from the app
--   delete_my_account the names of the account's games and scores become '—'
--   stats_for        reads the history (games / game_players); same keys
--   admin            private schema (not in the API): word_rounds for the
--                    word statistics script (scripts/word-stats.ts)
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Daily summary
-- -----------------------------------------------------------------------------
create table if not exists public.daily_stats (
  day              date not null,
  mode             text not null,     -- 'all' in the day's total row
  difficulty       text not null,     -- '' when it has none (FIESTA), 'all'
  language         text not null,
  players          text not null,     -- 'single' / 'multi' / 'all'
  started          integer not null default 0,
  finished         integer not null default 0,
  abandoned        integer not null default 0,
  -- rounds of the abandoned ones (average = abandoned_rounds / abandoned)
  abandoned_rounds integer not null default 0,
  rounds           integer not null default 0,
  score            bigint not null default 0,
  duration_ms      bigint not null default 0,
  accounts         integer not null default 0,
  devices          integer not null default 0,
  new_accounts     integer not null default 0,
  primary key (day, mode, difficulty, language, players)
);
alter table public.daily_stats enable row level security;

-- Rebuilds the days from p_from (Spanish time) from the history
create or replace function public.rollup_daily_stats(p_from date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.daily_stats where day >= p_from;

  with g as (
    select (x.started_at at time zone 'Europe/Madrid')::date as day, x.*
    from public.games x
    where x.started_at >= (p_from::timestamp at time zone 'Europe/Madrid')
  ),
  people as (
    -- everyone who played that day: the solo player, or each room player
    select g.day, g.user_id, g.device_id from g where g.room_code is null
    union all
    select g.day, gp.user_id, null from g join public.game_players gp on gp.game_id = g.id
  )
  insert into public.daily_stats (
    day, mode, difficulty, language, players, started, finished, abandoned,
    abandoned_rounds, rounds, score, duration_ms, accounts, devices, new_accounts
  )
  select g.day, g.mode, coalesce(g.difficulty, ''), g.language,
         case when g.room_code is null then 'single' else 'multi' end,
         count(*), count(*) filter (where g.state = 'finished'),
         count(*) filter (where g.state = 'abandoned'),
         coalesce(sum(g.rounds) filter (where g.state = 'abandoned'), 0),
         coalesce(sum(g.rounds), 0), coalesce(sum(g.score), 0),
         coalesce(sum(g.duration_ms), 0),
         count(distinct g.user_id), count(distinct g.device_id), 0
  from g
  group by 1, 2, 3, 4, 5
  union all
  select d.day, 'all', 'all', 'all', 'all',
         (select count(*) from g where g.day = d.day),
         (select count(*) from g where g.day = d.day and g.state = 'finished'),
         (select count(*) from g where g.day = d.day and g.state = 'abandoned'),
         0, 0, 0, 0,
         (select count(distinct p.user_id) from people p where p.day = d.day),
         (select count(distinct p.device_id) from people p where p.day = d.day and p.user_id is null),
         (select count(*) from auth.users u
           where (u.created_at at time zone 'Europe/Madrid')::date = d.day)
  from (select distinct day from g) d;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Access log (security)
-- -----------------------------------------------------------------------------
create table if not exists public.access_log (
  id         bigint generated always as identity primary key,
  day        date not null default (now() at time zone 'Europe/Madrid')::date,
  user_id    uuid references auth.users(id) on delete set null,
  device_id  text,
  ip         inet,
  user_agent text,
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  hits       integer not null default 1
);
create unique index if not exists access_log_day_idx
  on public.access_log (day, coalesce(device_id, ''), coalesce(ip::text, ''),
                        coalesce(user_id::text, ''));
create index if not exists access_log_user_idx on public.access_log (user_id) where user_id is not null;
create index if not exists access_log_ip_idx on public.access_log (ip, day);
alter table public.access_log enable row level security;

-- The caller's IP and browser (headers PostgREST passes on); one row a day
-- per device, IP and account, counting the calls
create or replace function public.log_access(p_device_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_headers json;
  v_ip inet;
  v_raw text;
begin
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::json;
    v_raw := coalesce(v_headers->>'cf-connecting-ip',
                      btrim(split_part(v_headers->>'x-forwarded-for', ',', 1)),
                      v_headers->>'x-real-ip');
    v_ip := nullif(v_raw, '')::inet;
  exception when others then
    v_ip := null;
  end;

  -- (at most 50 devices an IP a day: a script making up ids can't fill
  -- the database)
  if v_ip is not null and (
       select count(*) from public.access_log l
       where l.day = (now() at time zone 'Europe/Madrid')::date and l.ip = v_ip
     ) >= 50
     and not exists (
       select 1 from public.access_log l
       where l.day = (now() at time zone 'Europe/Madrid')::date and l.ip = v_ip
         and coalesce(l.device_id, '') = coalesce(nullif(left(btrim(coalesce(p_device_id, '')), 64), ''), '')
         and coalesce(l.user_id::text, '') = coalesce(auth.uid()::text, '')
     ) then
    return;
  end if;

  insert into public.access_log as a (user_id, device_id, ip, user_agent)
  values (auth.uid(), nullif(left(btrim(coalesce(p_device_id, '')), 64), ''), v_ip,
          left(v_headers->>'user-agent', 300))
  on conflict (day, coalesce(device_id, ''), coalesce(ip::text, ''), coalesce(user_id::text, ''))
  do update set last_at = now(), hits = a.hits + 1,
                user_agent = coalesce(excluded.user_agent, a.user_agent);
exception when others then
  raise warning 'log_access: %', sqlerrm;
end;
$$;

-- The app, when it opens and when an account signs in
create or replace function public.log_session(p_device_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.log_access(p_device_id);
$$;

-- -----------------------------------------------------------------------------
-- 3. start_game also logs the access (same signature)
-- -----------------------------------------------------------------------------
create or replace function public.start_game(
  p_mode text, p_difficulty text, p_language text, p_name text, p_device_id text,
  p_challenge_number integer default null,
  p_rounds jsonb default null,
  p_score integer default 0, p_level integer default 0,
  p_round_count integer default 0, p_perfects integer default 0,
  p_build text default null, p_platform text default null,
  p_started_at timestamptz default null, p_duration_ms integer default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_id bigint;
  v_rounds jsonb := public.game_clean_rounds(p_rounds);
  v_lang text := coalesce(nullif(left(p_language, 8), ''), 'es');
  v_diff text := left(p_difficulty, 16);
  -- (an offline game sent later keeps its date; nothing odd)
  v_start timestamptz := case
    when p_started_at between now() - interval '30 days' and now() + interval '5 minutes'
    then least(p_started_at, now()) else now() end;
begin
  if p_mode not in ('infinite', 'daily', 'arcade', 'babel', 'relampago') then
    raise exception 'invalid mode';
  end if;
  if auth.uid() is null and coalesce(btrim(p_device_id), '') = '' then
    raise exception 'no player';
  end if;

  perform public.log_access(p_device_id);

  -- Sent late (offline): maybe its score already made the game
  if jsonb_array_length(v_rounds) > 0 or v_start < now() - interval '1 minute' then
    v_id := public.game_scored_since(p_mode, v_diff, v_lang, p_device_id, p_challenge_number, v_start,
      -- (scored while this game was being played: from its start to its end)
      case when p_duration_ms > 0 then v_start + make_interval(secs => p_duration_ms / 1000.0) + interval '10 minutes' end);
    if v_id is not null then
      update public.games set
        data = case when jsonb_array_length(v_rounds) > 0 then jsonb_build_object('rounds', v_rounds) end,
        started_at = v_start,
        build = coalesce(build, left(p_build, 40)),
        platform = coalesce(platform, left(p_platform, 20)),
        user_id = coalesce(user_id, auth.uid()),
        updated_at = now()
      where id = v_id;
      perform public.run_maintenance();
      return v_id;
    end if;
  end if;

  select * into v from public.solo_identity(p_name);
  insert into public.games (
    mode, difficulty, language, name, user_id, device_id, clan_id,
    challenge_number, score, level, rounds, perfects, data, build, platform,
    started_at, updated_at
  )
  values (
    p_mode, v_diff, v_lang,
    v.o_name, auth.uid(), nullif(left(btrim(p_device_id), 64), ''), v.o_clan,
    p_challenge_number, greatest(coalesce(p_score, 0), 0), greatest(coalesce(p_level, 0), 0),
    least(greatest(coalesce(p_round_count, 0), 0), 32767),
    least(greatest(coalesce(p_perfects, 0), 0), 32767),
    case when jsonb_array_length(v_rounds) > 0 then jsonb_build_object('rounds', v_rounds) end,
    left(p_build, 40), left(p_platform, 20), v_start, now()
  )
  returning id into v_id;

  perform public.run_maintenance();
  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Housekeeping: also the daily summary and the access log's 90 days
-- -----------------------------------------------------------------------------
create or replace function public.run_maintenance()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not pg_try_advisory_xact_lock(hashtext('lexio:maintenance')) then
    return;
  end if;
  update public.maintenance_runs set ran_at = now()
  where job = 'history' and ran_at < now() - interval '1 hour';
  if not found then
    insert into public.maintenance_runs (job, ran_at) values ('history', now())
    on conflict (job) do nothing;
    if not found then
      return;
    end if;
  end if;

  begin
    perform public.archive_rooms(25);

    update public.games set state = 'abandoned'
    where state = 'playing' and updated_at < now() - interval '2 days';

    -- The last 3 days again (games end, rooms get archived late)
    -- (and the days of games that got here late: offline, sent days after)
    perform public.rollup_daily_stats(least(
      (now() at time zone 'Europe/Madrid')::date - 2,
      coalesce((select min((g.started_at at time zone 'Europe/Madrid')::date)
                from public.games g
                where g.updated_at > now() - interval '2 hours'),
               (now() at time zone 'Europe/Madrid')::date)));

    delete from public.access_log where day < (now() at time zone 'Europe/Madrid')::date - 90;

    -- SIZE_LIMIT: past 350 MB (the free plan has 500), the oldest games
    -- lose their words (their summary and daily_stats stay)
    if pg_database_size(current_database()) > 350 * 1024 * 1024 then
      update public.games set data = nullif(data - 'rounds' - 'current', '{}'::jsonb)
      where id in (
        select id from public.games
        where data ? 'rounds' and state <> 'playing'
        order by id
        limit 2000
      );
    end if;
  exception when others then
    raise warning 'run_maintenance: %', sqlerrm;
  end;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Deleting an account: its name leaves its games and scores (RGPD)
-- -----------------------------------------------------------------------------
-- '—' can't be anyone's name (names need 3 letters or digits). Clan games
-- keep the clan's name; group rooms keep the group's.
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

  update public.rooms set name = '—'
    where user_id = v_uid and code is null and clan_id is null;
  update public.run_scores set name = '—'
    where user_id = v_uid and players = 'single' and clan_id is null;
  update public.room_players set name = '—' where user_id = v_uid;
  update public.games set name = '—'
    where user_id = v_uid and room_code is null and clan_id is null;
  update public.game_players set name = '—' where user_id = v_uid;

  delete from public.names where owner_id = v_uid and kind = 'player';
  delete from auth.users where id = v_uid;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Stats from the history (same keys as 20261211120000_stats_by_mode)
-- -----------------------------------------------------------------------------
-- games / days / wins: finished games of the history (now also BABEL and
-- INFINITO rooms the player was in). Places and best level / floor: the
-- rankings, as before.
create or replace function public.stats_for(p_user uuid, p_clan uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_games integer := 0;
  v_wins integer := 0;
  v_days integer := 0;
  v_best_level integer;
  v_best_floor integer;
  v_best jsonb;
  v_inf jsonb;
  v_babel jsonb;
  v_daily jsonb;
begin
  with mine as (
    -- solo games of the player / every game of the clan
    select g.id, g.mode, g.won, g.source, g.source_id, g.players, g.started_at,
           null::smallint as place, false as in_room
    from public.games g
    where g.state = 'finished'
      and ((p_user is not null and g.user_id = p_user and g.room_code is null)
        or (p_clan is not null and g.clan_id = p_clan))
    union all
    -- rooms the player was in
    select g.id, g.mode, g.won, g.source, g.source_id, g.players, g.started_at,
           gp.place, true
    from public.game_players gp
    join public.games g on g.id = gp.game_id
    where p_user is not null and gp.user_id = p_user and g.state = 'finished'
  )
  select count(distinct m.id),
         count(distinct (m.started_at at time zone 'Europe/Madrid')::date),
         count(distinct m.id) filter (where
           -- BABEL conquered (solo or the group's)
           (m.won and not m.in_room)
           or (m.won and m.in_room and m.mode in ('babel', 'arcade'))
           -- first of a room of 2 or more, alone at the top
           or (m.in_room and m.place = 1 and m.players >= 2 and m.mode not in ('babel', 'arcade')
               and (select count(*) from public.game_players o
                    where o.game_id = m.id and o.place = 1) = 1)
           -- daily challenge in first place
           or (m.mode = 'daily' and m.source = 'rooms' and exists (
                 select 1 from public.rooms r
                 where r.id = m.source_id and public.stats_daily_rank(r) = 1)))
    into v_games, v_days, v_wins
  from mine m;

  -- Best level of CLÁSICO and best floor of BABEL (the rankings)
  select max(r.level)::integer into v_best_level
  from public.rooms r
  where r.state = 'lost' and r.difficulty <> 'daily'
    and ((p_user is not null and r.user_id = p_user)
      or (p_clan is not null and r.clan_id = p_clan));

  select max(s.level) into v_best_floor
  from public.run_scores s
  where s.mode = 'babel'
    and ((p_user is not null and s.user_id = p_user)
      or (p_clan is not null and s.clan_id = p_clan));

  -- Best place: the best game of each ranking, and of them the best
  select to_jsonb(b) into v_best
  from (
    select rank, mode, difficulty from (
      select public.stats_infinite_rank(x.best) as rank, 'infinite' as mode,
             (x.best).difficulty as difficulty
      from (
        select distinct on (r.difficulty, r.language) r
        from public.rooms r
        where r.state = 'lost' and r.game_mode = 'infinite'
          and r.difficulty in ('kids', 'easy', 'medium', 'hard')
          and r.level is not null and r.score is not null
          and ((p_user is not null and r.user_id = p_user)
            or (p_clan is not null and r.clan_id = p_clan))
        order by r.difficulty, r.language, r.level desc, r.score asc, r.rounds asc
      ) x(best)
      union all
      select public.stats_daily_rank(r), 'daily', 'daily'
      from public.rooms r
      where r.difficulty = 'daily'
        and ((p_user is not null and r.user_id = p_user)
          or (p_clan is not null and r.clan_id = p_clan))
      union all
      select public.stats_run_rank(y.best), (y.best).mode, (y.best).difficulty
      from (
        select distinct on (s.mode, s.difficulty, s.language) s
        from public.run_scores s
        where (p_user is not null and s.user_id = p_user)
           or (p_clan is not null and s.clan_id = p_clan)
        order by s.mode, s.difficulty, s.language, s.level desc, s.score desc,
                 s.duration_ms asc nulls last
      ) y(best)
    ) all_ranks
    order by rank asc, mode asc
    limit 1
  ) b;

  select jsonb_build_object('rank', x.rank, 'difficulty', x.difficulty, 'level', v_best_level)
    into v_inf
  from (
    select public.stats_infinite_rank(b.best) as rank, (b.best).difficulty as difficulty
    from (
      select distinct on (r.difficulty, r.language) r
      from public.rooms r
      where r.state = 'lost' and r.game_mode = 'infinite'
        and r.difficulty in ('kids', 'easy', 'medium', 'hard')
        and r.level is not null and r.score is not null
        and ((p_user is not null and r.user_id = p_user)
          or (p_clan is not null and r.clan_id = p_clan))
      order by r.difficulty, r.language, r.level desc, r.score asc, r.rounds asc
    ) b(best)
    order by 1 asc
    limit 1
  ) x;
  if v_inf is null and v_best_level is not null then
    v_inf := jsonb_build_object('rank', null, 'difficulty', null, 'level', v_best_level);
  end if;

  select jsonb_build_object('rank', x.rank, 'difficulty', x.difficulty, 'level', v_best_floor)
    into v_babel
  from (
    select public.stats_run_rank(b.best) as rank, (b.best).difficulty as difficulty
    from (
      select distinct on (s.difficulty, s.language) s
      from public.run_scores s
      where s.mode = 'babel'
        and ((p_user is not null and s.user_id = p_user)
          or (p_clan is not null and s.clan_id = p_clan))
      order by s.difficulty, s.language, s.level desc, s.score desc,
               s.duration_ms asc nulls last
    ) b(best)
    order by 1 asc
    limit 1
  ) x;

  select jsonb_build_object('rank', min(public.stats_daily_rank(r)))
    into v_daily
  from public.rooms r
  where r.difficulty = 'daily'
    and ((p_user is not null and r.user_id = p_user)
      or (p_clan is not null and r.clan_id = p_clan));
  if v_daily->>'rank' is null then
    v_daily := null;
  end if;

  return jsonb_build_object(
    'games', coalesce(v_games, 0),
    'days', coalesce(v_days, 0),
    'modes', jsonb_build_object('infinite', v_inf, 'babel', v_babel, 'daily', v_daily),
    'wins', coalesce(v_wins, 0),
    'best_rank', v_best,
    'best_level', v_best_level,
    'best_floor', v_best_floor
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. Private schema for the owner (SQL Editor; not in the API)
-- -----------------------------------------------------------------------------
create schema if not exists admin;
revoke all on schema admin from public, anon, authenticated;

-- Every round with its words, to work out how often each word is found
-- (scripts/word-stats.ts). Rooms: the words of all its players.
create or replace view admin.word_rounds as
select g.id as game_id, g.mode, g.difficulty, g.language,
       g.room_code is not null as room,
       r.value->>'w' as word,
       coalesce(
         r.value->'f',
         (select jsonb_agg(w.value)
          from jsonb_each(coalesce(r.value->'p', '{}'::jsonb)) p,
               jsonb_array_elements(p.value) w)
       ) as found,
       (r.value->>'n')::integer as total,
       g.started_at
from public.games g
cross join lateral jsonb_array_elements(coalesce(g.data->'rounds', '[]'::jsonb)) r
where g.mode in ('infinite', 'daily', 'arcade')
  and r.value->>'w' is not null;

-- -----------------------------------------------------------------------------
-- 8. Permissions and what was already there
-- -----------------------------------------------------------------------------
revoke all on function public.rollup_daily_stats(date) from public, anon, authenticated;
revoke all on function public.log_access(text) from public, anon, authenticated;
grant execute on function public.log_session(text) to anon, authenticated;

select public.rollup_daily_stats(coalesce(
  (select min((started_at at time zone 'Europe/Madrid')::date) from public.games),
  (now() at time zone 'Europe/Madrid')::date));

commit;
