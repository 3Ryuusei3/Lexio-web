-- =============================================================================
-- Dificultad FÁCIL ('kids'): las palabras más conocidas de Estándar
-- =============================================================================
-- 1. run_scores acepta 'kids' (BABEL e INFINITO guardan ahí).
-- 2. stats_for() cuenta también las partidas de FÁCIL en el mejor puesto.
--    Misma firma: solo cambia el filtro de dificultades.
-- rooms.difficulty no tiene check: ya acepta 'kids'.
-- =============================================================================

begin;

-- 1. run_scores.difficulty
do $$
declare
  c text;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'run_scores'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%difficulty%'
  loop
    execute format('alter table public.run_scores drop constraint %I', c);
  end loop;
end;
$$;

alter table public.run_scores
  add constraint run_scores_difficulty_check
  check (difficulty in ('kids', 'easy', 'medium', 'hard'));

-- 2. stats_for (copia de 20261211120000_stats_by_mode con 'kids')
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
  v_best_level integer;
  v_best_floor integer;
  v_best jsonb;
  v_n integer;
  v_days integer;
  v_inf jsonb;
  v_babel jsonb;
  v_daily jsonb;
begin
  -- Partidas propias guardadas en rooms (infinito y diario, solas o de clan)
  select count(*), max(case when r.difficulty <> 'daily' then r.level end)::integer
    into v_n, v_best_level
  from public.rooms r
  where r.state = 'lost'
    and ((p_user is not null and r.user_id = p_user)
      or (p_clan is not null and r.clan_id = p_clan));
  v_games := v_games + coalesce(v_n, 0);

  -- Salas en las que jugó (jugador): las que no son ya suyas
  if p_user is not null then
    select count(distinct r.id) into v_n
    from public.room_players p
    join public.rooms r on r.id = p.room_id
    where p.user_id = p_user
      and r.state = 'lost'
      and r.players = 'multi'
      and r.user_id is distinct from p_user;
    v_games := v_games + coalesce(v_n, 0);

    -- Ganadas: primero de su sala (2 o más jugadores, sin empate por arriba)
    select count(*) into v_n
    from public.room_players p
    join public.rooms r on r.id = p.room_id
    where p.user_id = p_user
      and r.state = 'lost'
      and r.players = 'multi'
      and (select count(*) from public.room_players o where o.room_id = p.room_id) >= 2
      and not exists (
        select 1 from public.room_players o
        where o.room_id = p.room_id and o.id <> p.id
          and coalesce(o.score, 0) >= coalesce(p.score, 0)
      );
    v_wins := v_wins + coalesce(v_n, 0);
  end if;

  -- BABEL (y demás modos de run_scores)
  select count(*) into v_n
  from public.run_scores s
  where (p_user is not null and s.user_id = p_user)
     or (p_clan is not null and s.clan_id = p_clan);
  v_games := v_games + coalesce(v_n, 0);
  select count(*) into v_n
  from public.run_scores s
  where s.won
    and ((p_user is not null and s.user_id = p_user)
      or (p_clan is not null and s.clan_id = p_clan));
  v_wins := v_wins + coalesce(v_n, 0);

  -- Ganadas: retos diarios en el puesto 1
  select count(*) into v_n
  from public.rooms r
  where r.difficulty = 'daily'
    and ((p_user is not null and r.user_id = p_user)
      or (p_clan is not null and r.clan_id = p_clan))
    and public.stats_daily_rank(r) = 1;
  v_wins := v_wins + coalesce(v_n, 0);

  -- Mejor puesto: la mejor partida de cada ranking, y de ellas la mejor
  select to_jsonb(b) into v_best
  from (
    select rank, mode, difficulty from (
      -- infinito: la mejor de cada dificultad e idioma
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
      -- diario: cada reto jugado
      select public.stats_daily_rank(r), 'daily', 'daily'
      from public.rooms r
      where r.difficulty = 'daily'
        and ((p_user is not null and r.user_id = p_user)
          or (p_clan is not null and r.clan_id = p_clan))
      union all
      -- BABEL: la mejor de cada dificultad e idioma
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

  -- Piso más alto de BABEL
  select max(s.level) into v_best_floor
  from public.run_scores s
  where s.mode = 'babel'
    and ((p_user is not null and s.user_id = p_user)
      or (p_clan is not null and s.clan_id = p_clan));

  -- Días con alguna partida (solas, salas y BABEL)
  select count(distinct d) into v_days
  from (
    select (r.created_at at time zone 'Europe/Madrid')::date as d
    from public.rooms r
    where r.state = 'lost'
      and ((p_user is not null and r.user_id = p_user)
        or (p_clan is not null and r.clan_id = p_clan))
    union all
    select (r.created_at at time zone 'Europe/Madrid')::date
    from public.room_players p
    join public.rooms r on r.id = p.room_id
    where p_user is not null and p.user_id = p_user and r.state = 'lost'
    union all
    select (s.created_at at time zone 'Europe/Madrid')::date
    from public.run_scores s
    where (p_user is not null and s.user_id = p_user)
       or (p_clan is not null and s.clan_id = p_clan)
  ) x;

  -- Por modo: mejor puesto (y en qué dificultad) y nivel / piso más alto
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

  -- (games, wins, best_*: the app before this version)
  return jsonb_build_object(
    'games', v_games,
    'days', coalesce(v_days, 0),
    'modes', jsonb_build_object('infinite', v_inf, 'babel', v_babel, 'daily', v_daily),
    'wins', v_wins,
    'best_rank', v_best,
    'best_level', v_best_level,
    'best_floor', v_best_floor
  );
end;
$$;

revoke all on function public.stats_for(uuid, uuid) from public, anon, authenticated;

commit;
