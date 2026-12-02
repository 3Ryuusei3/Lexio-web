-- =============================================================================
-- Estadísticas de jugador y de clan ("Mi usuario")
-- =============================================================================
-- Solo lectura, sin tablas nuevas: se calculan de las partidas guardadas.
--
--   get_my_stats()            las de la cuenta que llama (null sin cuenta)
--   get_clan_stats(p_clan)    las de un clan (solo para sus miembros)
--
-- Devuelven un json:
--   games      partidas jugadas (solas, en salas y de BABEL)
--   wins       partidas ganadas: BABEL conquistado, reto diario en el puesto 1
--              y (jugador) salas donde quedó primero entre 2 o más
--   best_rank  mejor puesto en un ranking total: { rank, mode, difficulty }
--              (infinito por dificultad, BABEL por dificultad, reto del día)
--   best_level nivel más alto del infinito
--   best_floor piso más alto de BABEL (10 = conquistado)
--
-- Puestos con el mismo orden que los rankings de la app:
--   infinito: level desc, score asc, rounds asc, perfects desc
--   BABEL:    level desc, score desc, duration_ms asc
--   diario:   score desc, rounds asc, created_at asc
-- =============================================================================

begin;

-- Puesto de una partida del infinito en su ranking total
create or replace function public.stats_infinite_rank(p_room public.rooms)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select 1 + count(*)::integer
  from public.rooms r
  where r.difficulty = p_room.difficulty
    and r.language = p_room.language
    and r.state = 'lost'
    and r.game_mode = 'infinite'
    and r.level is not null
    and r.score is not null
    and (
      r.level > p_room.level
      or (r.level = p_room.level and r.score < p_room.score)
      or (r.level = p_room.level and r.score = p_room.score
          and coalesce(r.rounds, 0) < coalesce(p_room.rounds, 0))
    );
$$;

-- Puesto de una partida del reto diario entre las de su reto
create or replace function public.stats_daily_rank(p_room public.rooms)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select 1 + count(*)::integer
  from public.rooms r
  where r.difficulty = 'daily'
    and r.challenge_number = p_room.challenge_number
    and r.language = p_room.language
    and (
      r.score > p_room.score
      or (r.score = p_room.score and coalesce(r.rounds, 0) < coalesce(p_room.rounds, 0))
      or (r.score = p_room.score and coalesce(r.rounds, 0) = coalesce(p_room.rounds, 0)
          and r.created_at < p_room.created_at)
    );
$$;

-- Puesto de una partida de BABEL (o de otro modo de run_scores)
create or replace function public.stats_run_rank(p_run public.run_scores)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select 1 + count(*)::integer
  from public.run_scores s
  where s.mode = p_run.mode
    and s.difficulty = p_run.difficulty
    and s.language = p_run.language
    and (
      s.level > p_run.level
      or (s.level = p_run.level and s.score > p_run.score)
      or (s.level = p_run.level and s.score = p_run.score
          and coalesce(s.duration_ms, 2147483647) < coalesce(p_run.duration_ms, 2147483647))
    );
$$;

-- Lo común: las partidas de un jugador (p_user) o de un clan (p_clan)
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
          and r.difficulty in ('easy', 'medium', 'hard')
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

  return jsonb_build_object(
    'games', v_games,
    'wins', v_wins,
    'best_rank', v_best,
    'best_level', v_best_level,
    'best_floor', v_best_floor
  );
end;
$$;

-- Las de la cuenta que llama
create or replace function public.get_my_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when auth.uid() is null then null
              else public.stats_for(auth.uid(), null) end;
$$;

-- Las de un clan: solo sus miembros
create or replace function public.get_clan_stats(p_clan uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (
      select 1 from public.clan_members m
      where m.clan_id = p_clan and m.user_id = auth.uid()
    ) then public.stats_for(null, p_clan)
    else null
  end;
$$;

revoke all on function public.stats_infinite_rank(public.rooms) from public, anon, authenticated;
revoke all on function public.stats_daily_rank(public.rooms) from public, anon, authenticated;
revoke all on function public.stats_run_rank(public.run_scores) from public, anon, authenticated;
revoke all on function public.stats_for(uuid, uuid) from public, anon, authenticated;
grant execute on function public.get_my_stats() to anon, authenticated;
grant execute on function public.get_clan_stats(uuid) to anon, authenticated;

commit;
