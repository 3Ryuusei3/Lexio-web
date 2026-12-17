-- HISTORIAL: each game of the list carries a small preview (additive: the
-- 3-argument get_my_games stays as it was for cached apps).
--   BABEL: the cards held at the end and the boss  {cards: ["id", "id+"], boss}
--   Rooms (FIESTA always): the top 3              {podium: [{n, s, me}]}
--   Words: the longest word found, and found / to find (solo rounds)
--                                                  {best, found, total}

create or replace function public.get_my_games(
  p_mode text, p_before timestamptz, p_limit integer, p_preview boolean
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select g.id, null::smallint as seat
    from public.games g
    where g.user_id = auth.uid()
    union all
    select gp.game_id, gp.seat
    from public.game_players gp
    where gp.user_id = auth.uid()
  ),
  picked as (
    select g.*, m.seat
    from (select id, min(seat) as seat from mine group by id) m
    join public.games g on g.id = m.id
    where auth.uid() is not null
      and (p_mode is null or g.mode = p_mode)
      and (p_before is null or g.started_at < p_before)
      and not (g.state <> 'finished' and g.rounds = 0 and g.score = 0)
    order by g.started_at desc
    limit least(greatest(coalesce(p_limit, 30), 1), 100)
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id', p.id, 'mode', p.mode, 'difficulty', p.difficulty, 'language', p.language,
    'state', p.state, 'players', p.players, 'name', p.name, 'room', p.room_code,
    'score', p.score, 'level', p.level, 'rounds', p.rounds, 'perfects', p.perfects,
    'won', p.won, 'duration_ms', p.duration_ms, 'challenge', p.challenge_number,
    'started_at', p.started_at, 'clan_id', p.clan_id,
    'my_score', gp.score, 'my_place', gp.place,
    'preview', case when p_preview then nullif(jsonb_strip_nulls(jsonb_build_object(
      'cards', babel.cards,
      'boss', babel.boss,
      'podium', podium.list,
      'best', words.best,
      'found', words.found,
      'total', words.total
    )), '{}'::jsonb) end
  )) order by p.started_at desc), '[]'::jsonb)
  from picked p
  left join public.game_players gp on gp.game_id = p.id and gp.seat = p.seat
  -- BABEL: its run's cards (id, "+" when upgraded) and boss
  left join lateral (
    select
      (select jsonb_agg(to_jsonb(c->>'id' || case when (c->>'upgraded')::boolean then '+' else '' end))
       from jsonb_array_elements(case when jsonb_typeof(s.details->'cards') = 'array'
                                      then s.details->'cards' else '[]'::jsonb end) c
       where c->>'id' is not null) as cards,
      s.details->>'boss' as boss
    from public.run_scores s
    where p_preview and p.mode = 'babel' and p.source = 'run_scores' and s.id = p.source_id
  ) babel on true
  -- Rooms: the first three
  left join lateral (
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'n', x.name, 's', x.score,
             'me', case when x.user_id = auth.uid() then true end))
           order by x.place nulls last, x.score desc) as list
    from (
      select * from public.game_players x
      where x.game_id = p.id and not (x.host and x.score = 0)
      order by x.place nulls last, x.score desc
      limit 3
    ) x
    where p_preview and p.players > 1
  ) podium on true
  -- Words: the longest found (the player's own in rooms) and found / to find
  left join lateral (
    select
      (select w from jsonb_array_elements(coalesce(p.data->'rounds', '[]'::jsonb)) r,
              jsonb_array_elements_text(coalesce(r->'f', r->'p'->(p.seat::text), '[]'::jsonb)) w
       order by length(w) desc, w limit 1) as best,
      (select sum(jsonb_array_length(r->'f'))::integer
       from jsonb_array_elements(coalesce(p.data->'rounds', '[]'::jsonb)) r
       where jsonb_typeof(r->'f') = 'array') as found,
      (select sum((r->>'n')::integer)::integer
       from jsonb_array_elements(coalesce(p.data->'rounds', '[]'::jsonb)) r
       where r->>'n' ~ '^\d+$') as total
    where p_preview and p.mode <> 'fiesta' and jsonb_typeof(p.data->'rounds') = 'array'
  ) words on true;
$$;

revoke execute on function public.get_my_games(text, timestamptz, integer, boolean) from public, anon;
grant execute on function public.get_my_games(text, timestamptz, integer, boolean) to authenticated;
