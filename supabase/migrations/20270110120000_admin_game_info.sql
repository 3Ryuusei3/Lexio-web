-- Admin, BABEL and DÓNDE SE DEJA: what the admin page works out in the
-- browser (src/domain/babelInsights.ts, src/domain/exitInsights.ts).
-- New function only.
--   babel  BABEL runs, newest first: the finished ones (solo and rooms,
--          run_scores.details: cards, log, floors, boss) and the solo ones
--          left (games.data.info.babel, sent by the app since game_info)
--   games  solo games that keep how they went (games.data.info: page
--          hidden, screens between rounds, where they were left)

create or replace function public.admin_game_info(
  p_language text default 'es', p_days integer default 90, p_limit integer default 3000
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 90), 1), 3650));
  v_limit integer := least(greatest(coalesce(p_limit, 3000), 1), 10000);
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'babel', coalesce((
      select jsonb_agg(x.row)
      from (
        (select jsonb_build_object(
                  'ended', 'finished', 'diff', s.difficulty, 'players', s.players,
                  'won', s.won, 'level', s.level, 'score', s.score, 'ms', s.duration_ms,
                  'boss', s.details->'boss', 'cards', s.details->'cards',
                  'log', s.details->'log', 'floors', s.details->'floors'
                ) as row, s.created_at as at
         from public.run_scores s
         where s.mode = 'babel' and s.language = coalesce(p_language, 'es') and s.created_at > v_since
         order by s.created_at desc
         limit v_limit)
        union all
        (select jsonb_build_object(
                  'ended', 'abandoned', 'diff', g.difficulty, 'players', 'single',
                  'won', false, 'level', (g.data->'info'->'babel'->>'floor')::integer, 'score', g.score,
                  'ms', g.duration_ms, 'boss', g.data->'info'->'babel'->'boss',
                  'cards', g.data->'info'->'babel'->'cards', 'log', g.data->'info'->'babel'->'log',
                  'floors', g.data->'info'->'babel'->'floors', 'exit', g.data->'info'->'exit'
                ) as row, g.started_at as at
         from public.games g
         where g.mode = 'babel' and g.state = 'abandoned' and g.room_code is null
           and g.language = coalesce(p_language, 'es') and g.started_at > v_since
           and g.data->'info' ? 'babel'
         order by g.started_at desc
         limit v_limit)
      ) x
    ), '[]'::jsonb),
    'games', coalesce((
      select jsonb_agg(y.row)
      from (
        select jsonb_build_object(
                 'mode', g.mode, 'diff', g.difficulty, 'state', g.state, 'level', g.level,
                 'rounds', g.rounds, 'ms', g.duration_ms,
                 'info', (g.data->'info') - 'babel'
               ) as row
        from public.games g
        where g.room_code is null and g.language = coalesce(p_language, 'es')
          and g.started_at > v_since and g.data ? 'info'
        order by g.started_at desc
        limit v_limit
      ) y
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_game_info(text, integer, integer) from public, anon;
grant execute on function public.admin_game_info(text, integer, integer) to authenticated;
