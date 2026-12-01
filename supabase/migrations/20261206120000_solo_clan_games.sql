-- Clan games on one screen: a member with an account can play a solo game
-- (infinite, daily, BABEL) as one of their clans. The save RPCs keep their
-- signatures: when the name sent is a clan of the caller, the game is saved
-- with the clan's name and clan_id (no user_id: it's the clan's game, like
-- its room games). Any other name works as before (player_identity).

create or replace function public.solo_identity(
  p_name text,
  out o_name text,
  out o_user uuid,
  out o_clan uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  o_clan := public.member_clan_by_name(p_name);
  if o_clan is not null then
    select c.name into o_name from public.clans c where c.id = o_clan;
    o_user := null;
    return;
  end if;
  select i.o_name, i.o_user into o_name, o_user from public.player_identity(p_name) i;
end;
$$;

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
  select * into v from public.solo_identity(p_name);
  insert into public.rooms (
    name, score, level, difficulty, language, created_at, rounds, perfects,
    state, players, user_id, device_id, clan_id
  )
  values (
    v.o_name, p_score, p_level, p_difficulty, p_language, p_created_at,
    p_rounds, p_perfects, 'lost', 'single', v.o_user,
    nullif(btrim(p_device_id), ''), v.o_clan
  )
  returning * into r;
  return next r;
end;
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
  select * into v from public.solo_identity(p_name);
  -- `rounds` keeps the elapsed time in the daily challenge
  insert into public.rooms (
    name, score, level, difficulty, language, created_at, rounds, perfects,
    state, players, challenge_number, user_id, device_id, clan_id
  )
  values (
    v.o_name, p_score, 1, 'daily', p_language, p_created_at, p_time_elapsed,
    p_perfects, 'lost', 'single', p_challenge_number, v.o_user,
    nullif(btrim(p_device_id), ''), v.o_clan
  )
  returning * into r;
  return next r;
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
    select o_name, o_user, o_clan into v_name, v_user, v_clan
      from public.solo_identity(p_name);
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

-- Daily ranking: also the clan (its emblem). Only the app published today
-- calls v2, and if it's missing for a moment it falls back to the old one.
drop function if exists public.get_daily_challenge_ranking_v2(integer);
create function public.get_daily_challenge_ranking_v2(p_challenge_number integer)
returns table(
  name text,
  score numeric,
  time_elapsed numeric,
  created_at timestamptz,
  is_first_attempt boolean,
  user_id uuid,
  clan_id uuid
)
language sql
stable
set search_path = ''
as $$
  select
    r.name,
    r.score,
    r.rounds as time_elapsed,
    r.created_at,
    (r.created_at = (
      select min(r2.created_at)
      from public.rooms r2
      where r2.name = r.name
        and r2.challenge_number = p_challenge_number
        and date(r2.created_at) = current_date
    )) as is_first_attempt,
    r.user_id,
    r.clan_id
  from public.rooms r
  where r.difficulty = 'daily'
    and r.challenge_number = p_challenge_number
    and date(r.created_at) = current_date
  order by r.score desc, r.rounds asc, r.created_at asc
  limit 50;
$$;

grant execute on function public.get_daily_challenge_ranking_v2(integer) to anon, authenticated;

-- Solo games saved with a clan's name before it existed (a group on one
-- screen) are the clan's: without an account, not linked yet
update public.rooms r
   set clan_id = c.id, name = c.name
  from public.clans c
 where r.players = 'single' and r.clan_id is null and r.user_id is null
   and r.state = 'lost'
   and public.name_key(r.name) = c.name_key;

update public.run_scores r
   set clan_id = c.id, name = c.name
  from public.clans c
 where r.players = 'single' and r.clan_id is null and r.user_id is null
   and public.name_key(r.name) = c.name_key;
