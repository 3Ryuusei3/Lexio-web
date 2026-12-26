-- =============================================================================
-- Games played bit by bit (a saved game, a few rounds a day)
-- =============================================================================
-- A game is one row from start to end, dated when it started: one that went on
-- for days stayed down in the panel's list, as if nobody was playing it.
--
--   games.data.days   rounds finished on each later day {"2026-12-26": 2} (the
--                     ones not in it: on its first day, or before this)
--   admin_games       filter {"sort": "played"}: by the last time played; and
--                     it says played_at, days and whether it's a saved game
--
-- The daily numbers don't change: a game still counts once, on the day it
-- started. Additive: same signatures.

begin;

create or replace function public.games_count_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day text := ((now() at time zone 'Europe/Madrid')::date)::text;
  v_days jsonb;
begin
  -- Never in the way of the game
  begin
    -- (from the old row: some updates write data again from scratch)
    v_days := coalesce(old.data->'days', '{}'::jsonb);
    if new.rounds > old.rounds and v_day <> ((new.started_at at time zone 'Europe/Madrid')::date)::text then
      new.data := coalesce(new.data, '{}'::jsonb) || jsonb_build_object('days',
        v_days || jsonb_build_object(v_day, coalesce((v_days->>v_day)::integer, 0) + new.rounds - old.rounds));
    elsif v_days <> '{}'::jsonb then
      new.data := coalesce(new.data, '{}'::jsonb) || jsonb_build_object('days', v_days);
    end if;
  exception when others then
    raise warning 'games_count_day: %', sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.games_count_day() from public, anon, authenticated;

drop trigger if exists games_count_day on public.games;
create trigger games_count_day
  before update on public.games
  for each row
  when (new.room_code is null and (new.rounds > old.rounds or old.data ? 'days'))
  execute function public.games_count_day();

create or replace function public.admin_games(
  p_filter jsonb, p_user uuid default null, p_device text default null, p_mode text default null,
  p_before timestamptz default null, p_limit integer default 100
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  f jsonb := coalesce(p_filter, '{}'::jsonb);
  v_name text := nullif(trim(f->>'name'), '');
  -- 'played': by the last time each was played (without it, as always: by
  -- when it started). p_before goes by the same
  v_played boolean := coalesce(f->>'sort', '') = 'played';
begin
  perform public.assert_admin();
  return (
    with picked as (
      select g.*, w.played_at,
             case when v_played then w.played_at else g.started_at end as sort_at,
             (select gp.seat from public.game_players gp
              where gp.game_id = g.id and p_user is not null and gp.user_id = p_user
              limit 1) as my_seat
      from public.games g
      -- The last time it was played. A room is put away a while after it
      -- ends, and a score taken out touches its game: those, by their length
      cross join lateral (
        select case when g.room_code is not null or (g.score = 0 and g.level = 0 and coalesce(g.data ? 'removed', false))
                    then least(g.updated_at, g.started_at + make_interval(secs => coalesce(g.duration_ms, 0) / 1000.0))
                    else greatest(g.updated_at, g.started_at) end as played_at
      ) w
      where (p_user is null or g.user_id = p_user or g.id in (
               select gp.game_id from public.game_players gp where gp.user_id = p_user))
        and (p_device is null or (g.device_id = p_device and g.user_id is null))
        and (p_mode is null or g.mode = p_mode)
        and (p_before is null or case when v_played then w.played_at else g.started_at end < p_before)
        and (f->>'state' is null or g.state = f->>'state')
        and (f->>'difficulty' is null or coalesce(g.difficulty, '') = f->>'difficulty')
        and (f->>'language' is null or g.language = f->>'language')
        and (f->>'players' is null
             or (f->>'players' = 'multi') = (g.players > 1 or g.room_code is not null))
        and (f->>'seats' is null or g.players = (f->>'seats')::integer)
        and (f->>'who' is null or f->>'who' = case when g.user_id is not null then 'account'
                                                   when g.device_id is not null then 'guest' else 'room' end)
        and (f->>'platform' is null or coalesce(g.platform, '?') = f->>'platform')
        and (f->>'build' is null or coalesce(left(g.build, 7), '?') = f->>'build')
        and (f->>'level' is null or g.level = (f->>'level')::integer)
        and (f->>'days' is null or g.started_at >=
               ((now() at time zone 'Europe/Madrid')::date - (f->>'days')::integer + 1)::timestamp at time zone 'Europe/Madrid')
        and (f->>'last' is null or g.started_at >= now() - make_interval(days => (f->>'last')::integer))
        and (f->>'day' is null or (g.started_at at time zone 'Europe/Madrid')::date = (f->>'day')::date)
        and (f->>'hour' is null
             or extract(hour from g.started_at at time zone 'Europe/Madrid') = (f->>'hour')::integer)
        and (f->>'weekday' is null
             or extract(isodow from g.started_at at time zone 'Europe/Madrid') = (f->>'weekday')::integer)
        and (f->'has' is null or g.data @> (f->'has'))
        and (v_name is null or g.name ilike '%' || v_name || '%' or g.room_code = upper(v_name)
             or exists (select 1 from public.game_players gp
                        where gp.game_id = g.id and gp.name ilike '%' || v_name || '%'))
      order by sort_at desc, g.id desc
      limit least(greatest(coalesce(p_limit, 100), 1), 100)
    )
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', p.id, 'mode', p.mode, 'difficulty', p.difficulty, 'language', p.language,
      'state', p.state, 'players', p.players, 'name', p.name, 'room', p.room_code,
      'score', p.score, 'level', p.level, 'rounds', p.rounds, 'perfects', p.perfects,
      'won', p.won, 'duration_ms', p.duration_ms, 'challenge', p.challenge_number,
      'started_at', p.started_at, 'played_at', p.played_at, 'days', p.data->'days',
      'saved', case when p.state = 'playing' and public.game_is_saved(p.id) then true end,
      'user_id', p.user_id, 'device_id', p.device_id,
      'platform', p.platform,
      'removed', case when coalesce(p.data ? 'removed', false) then true end,
      'my_score', gp.score, 'my_place', gp.place
    )) order by p.sort_at desc, p.id desc), '[]'::jsonb)
    from picked p
    left join public.game_players gp on gp.game_id = p.id and gp.seat = p.my_seat
  );
end;
$$;
revoke all on function public.admin_games(jsonb, uuid, text, text, timestamptz, integer) from public, anon;
grant execute on function public.admin_games(jsonb, uuid, text, text, timestamptz, integer) to authenticated;

commit;
