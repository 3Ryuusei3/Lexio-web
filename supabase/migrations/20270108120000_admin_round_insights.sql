-- Admin, RONDAS: the solo rounds that keep how they went (times, misses,
-- hints, challenges, MODO LEXIO: the app sends them since word-timing),
-- the newest first, for the admin page to work out which words and boards
-- are easy, what people try that isn't there, what the challenges cost and
-- what MODO LEXIO does (src/domain/roundInsights.ts). New function only.
--   who  a hash of the account or device (to count different players)
--   r    the round as kept (games.data.rounds[i])

create or replace function public.admin_round_insights(
  p_language text default 'es', p_days integer default 90, p_limit integer default 5000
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
    select jsonb_agg(jsonb_build_object('mode', x.mode, 'diff', x.difficulty, 'who', x.who, 'r', x.r))
    from (
      select g.mode, g.difficulty,
             left(md5(coalesce(g.user_id::text, g.device_id, g.id::text)), 12) as who,
             r.value as r
      from public.games g
      cross join lateral jsonb_array_elements(coalesce(g.data->'rounds', '[]'::jsonb)) r
      where g.room_code is null
        and g.language = coalesce(p_language, 'es')
        and g.started_at > now() - make_interval(days => least(greatest(coalesce(p_days, 90), 1), 3650))
        and jsonb_typeof(r.value) = 'object'
        and r.value ? 't'
      order by g.started_at desc
      limit least(greatest(coalesce(p_limit, 5000), 1), 20000)
    ) x
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_round_insights(text, integer, integer) from public, anon;
grant execute on function public.admin_round_insights(text, integer, integer) to authenticated;
