-- =============================================================================
-- The player's own place in a ranking, when it's not among its first ten
-- =============================================================================
-- Read only: one new function, nothing else changes. The rankings only bring
-- ten games; with this, the player's own goes under them ("38 LUNA").
--   p_score / p_level empty (the menus): the player's best game. Whose it is,
--     as when a score is saved (solo_identity): a clan's, an account's, or a
--     guest's on that device with that name.
--   with them (the end screens): the game just played, by its name, points
--     and level, which the rankings already show to everyone.
-- Same games and same order as the lists (getAllTimeTopScores,
-- get_run_top_scores, get_run_top_scores_by_score). Never returns device_id.
-- The daily challenge and the rooms' CLÁSICO already had theirs.
-- =============================================================================

begin;

create or replace function public.get_own_rank(
  p_mode text,
  p_difficulty text,
  p_language text,
  p_name text,
  p_device_id text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_score numeric default null,
  p_level numeric default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_device text := nullif(left(btrim(p_device_id), 64), '');
  v_name text := p_name;
  v_user uuid;
  v_clan uuid;
  v record;
  v_result jsonb;
begin
  if p_score is null then
    begin
      select * into v from public.solo_identity(p_name);
    exception when others then
      return null;
    end;
    v_name := v.o_name;
    v_user := v.o_user;
    v_clan := v.o_clan;
  end if;

  with games as (
    select r.id::bigint as id, r.name, r.score::numeric as score, r.level::numeric as level,
           r.players, r.user_id, r.clan_id, r.device_id, r.created_at,
           row_number() over (
             order by r.level desc, r.score asc, r.rounds asc, r.perfects desc, r.id asc
           ) as place
    from public.rooms r
    where p_mode = 'infinite'
      and r.difficulty = p_difficulty and r.difficulty <> 'daily'
      and r.language = p_language
      and r.state = 'lost' and r.game_mode = 'infinite'
      and r.level is not null and r.score is not null
      and (p_from is null or r.created_at >= p_from)
      and (p_to is null or r.created_at <= p_to)
    union all
    select s.id, s.name, s.score, s.level,
           s.players, s.user_id, s.clan_id, s.device_id, s.created_at,
           row_number() over (
             order by
               case when p_mode in ('arcade', 'sprint') then s.score else s.level end desc,
               case when p_mode in ('arcade', 'sprint') then s.level else s.score end desc,
               s.duration_ms asc nulls last, s.id asc
           )
    from public.run_scores s
    where p_mode <> 'infinite'
      and s.mode = p_mode and s.difficulty = p_difficulty and s.language = p_language
      and (p_from is null or s.created_at >= p_from)
      and (p_to is null or s.created_at <= p_to)
  )
  select jsonb_build_object(
           'place', g.place, 'name', g.name, 'score', g.score, 'level', g.level,
           'players', g.players, 'user_id', g.user_id, 'clan_id', g.clan_id)
    into v_result
  from games g
  where case
          when p_score is not null then
            g.name = v_name and g.score = p_score and g.level = p_level
          when g.players is not distinct from 'multi' then false
          when v_clan is not null then g.clan_id = v_clan
          when v_user is not null then g.user_id = v_user and g.clan_id is null
          else v_device is not null and g.device_id = v_device and g.name = v_name
               and g.user_id is null and g.clan_id is null
        end
  order by case when p_score is null then g.place end, g.created_at desc
  limit 1;
  return v_result;
end;
$$;

revoke all on function public.get_own_rank(text, text, text, text, text, timestamptz, timestamptz, numeric, numeric) from public;
grant execute on function public.get_own_rank(text, text, text, text, text, timestamptz, timestamptz, numeric, numeric) to anon, authenticated;

commit;
