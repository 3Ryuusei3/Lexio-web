-- =============================================================================
-- Admin page (/admin): more numbers from the history
-- =============================================================================
-- Additive (needs 20270103120000_admin):
--   admin_breakdown(p_days)  games and people of the last days by platform,
--                            app version, hour and weekday (Spanish time),
--                            language, mode / difficulty / solo-room, how
--                            many days each person came back, and the
--                            accounts' first days (cohorts by week)
-- =============================================================================

begin;

create or replace function public.admin_breakdown(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 400));
begin
  perform public.assert_admin();
  return (
    with g as (
      select g.*,
             coalesce(g.user_id::text, 'd:' || g.device_id) as who,
             g.started_at at time zone 'Europe/Madrid' as local_at
      from public.games g
      where g.started_at >= v_since
    ),
    by_key as (
      select 'platform' as dim, coalesce(platform, '?') as k, count(*) as games,
             count(distinct who) as people,
             count(*) filter (where state = 'finished') as finished
      from g group by 2
      union all
      select 'build', coalesce(left(build, 7), '?'), count(*), count(distinct who),
             count(*) filter (where state = 'finished')
      from g group by 2
      union all
      select 'hour', lpad(extract(hour from local_at)::text, 2, '0'), count(*), count(distinct who),
             count(*) filter (where state = 'finished')
      from g group by 2
      union all
      select 'weekday', extract(isodow from local_at)::text, count(*), count(distinct who),
             count(*) filter (where state = 'finished')
      from g group by 2
      union all
      select 'language', language, count(*), count(distinct who),
             count(*) filter (where state = 'finished')
      from g group by 2
      union all
      select 'kind', case when user_id is not null then 'account' when device_id is not null then 'guest' else 'room' end,
             count(*), count(distinct who), count(*) filter (where state = 'finished')
      from g group by 2
      union all
      select 'combo', mode || '|' || coalesce(difficulty, '') || '|' || language || '|'
                      || case when players > 1 or room_code is not null then 'multi' else 'single' end,
             count(*), count(distinct who), count(*) filter (where state = 'finished')
      from g group by 2
    ),
    -- How many different days each person played in the period
    days_per as (
      select who, count(distinct local_at::date) as d, count(*) as games
      from g where who is not null group by who
    ),
    came_back as (
      select case when d = 1 then '1' when d <= 3 then '2-3' when d <= 7 then '4-7' else '8+' end as k,
             count(*) as people, sum(games) as games
      from days_per group by 1
    ),
    -- Accounts by the week they were made: how many, and how many played
    -- again a week or more later
    cohorts as (
      select date_trunc('week', u.created_at at time zone 'Europe/Madrid')::date as week,
             count(*) as accounts,
             count(*) filter (where exists (
               select 1 from public.games x where x.user_id = u.id
                 and x.started_at > u.created_at + interval '7 days')) as back_after_week,
             count(*) filter (where exists (
               select 1 from public.games x where x.user_id = u.id)) as played
      from auth.users u
      join public.profiles p on p.id = u.id
      group by 1
    )
    select jsonb_build_object(
      'days', least(greatest(coalesce(p_days, 30), 1), 400),
      'rows', coalesce((select jsonb_agg(jsonb_build_object(
                'dim', dim, 'k', k, 'games', games, 'people', people, 'finished', finished)
                order by dim, games desc) from by_key), '[]'::jsonb),
      'returning', coalesce((select jsonb_agg(jsonb_build_object('k', k, 'people', people, 'games', games)
                order by k) from came_back), '[]'::jsonb),
      'cohorts', coalesce((select jsonb_agg(jsonb_build_object(
                'week', week, 'accounts', accounts, 'played', played, 'back', back_after_week)
                order by week desc) from cohorts), '[]'::jsonb),
      'people', (select count(distinct who) from g),
      'games', (select count(*) from g)
    )
  );
end;
$$;

grant execute on function public.admin_breakdown(integer) to authenticated;

commit;
