-- Daily ranking with the account of each game (user_id), so the rankings can
-- show the check mark. New function: the old get_daily_challenge_ranking
-- stays as it is for apps still cached.
create or replace function public.get_daily_challenge_ranking_v2(p_challenge_number integer)
returns table(
  name text,
  score numeric,
  time_elapsed numeric,
  created_at timestamptz,
  is_first_attempt boolean,
  user_id uuid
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
    r.user_id
  from public.rooms r
  where r.difficulty = 'daily'
    and r.challenge_number = p_challenge_number
    and date(r.created_at) = current_date
  order by r.score desc, r.rounds asc, r.created_at asc
  limit 50;
$$;

grant execute on function public.get_daily_challenge_ranking_v2(integer) to anon, authenticated;
