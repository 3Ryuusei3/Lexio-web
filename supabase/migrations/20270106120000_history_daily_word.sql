-- HISTORIAL, second look (same signatures, bodies only):
--   get_my_games(…, p_preview): the daily challenge's word in the preview
--     (from its round, or the challenge for older games); no more BABEL
--     cards or best word (the list doesn't show them)
--   get_my_game: the daily challenge's word too (its detail lists the board)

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
      'podium', podium.list,
      'word', case when p.mode = 'daily'
                   then coalesce(p.data->'rounds'->0->>'w', dc.word) end,
      'found', words.found,
      'total', words.total
    )), '{}'::jsonb) end
  )) order by p.started_at desc), '[]'::jsonb)
  from picked p
  left join public.game_players gp on gp.game_id = p.id and gp.seat = p.seat
  -- The daily challenge's word (older games kept no rounds)
  left join public.daily_challenges dc
    on p_preview and p.mode = 'daily' and dc.challenge_number = p.challenge_number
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
  -- Words: found / to find (solo rounds)
  left join lateral (
    select
      (select sum(jsonb_array_length(r->'f'))::integer
       from jsonb_array_elements(coalesce(p.data->'rounds', '[]'::jsonb)) r
       where jsonb_typeof(r->'f') = 'array') as found,
      (select sum((r->>'n')::integer)::integer
       from jsonb_array_elements(coalesce(p.data->'rounds', '[]'::jsonb)) r
       where r->>'n' ~ '^\d+$') as total
    where p_preview and p.mode <> 'fiesta' and jsonb_typeof(p.data->'rounds') = 'array'
  ) words on true;
$$;

create or replace function public.get_my_game(p_id bigint)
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
  select * into g from public.games where id = p_id;
  if not found or auth.uid() is null then
    return null;
  end if;
  if g.user_id is distinct from auth.uid() and not exists (
    select 1 from public.game_players gp where gp.game_id = g.id and gp.user_id = auth.uid()
  ) then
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
    'started_at', g.started_at, 'clan_id', g.clan_id,
    'data', g.data, 'details', v_details,
    'word', case when g.mode = 'daily' then coalesce(g.data->'rounds'->0->>'w',
              (select dc.word from public.daily_challenges dc
               where dc.challenge_number = g.challenge_number)) end,
    'seats', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                'seat', gp.seat, 'name', gp.name, 'score', gp.score, 'place', gp.place,
                'host', case when gp.host then true end,
                'me', case when gp.user_id = auth.uid() then true end))
              order by gp.place nulls last, gp.seat)
              from public.game_players gp where gp.game_id = g.id)
  ));
end;
$$;
