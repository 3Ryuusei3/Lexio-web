-- INFINITO arcade: the new infinite mode (id 'arcade'). The old infinite
-- stays as it is ('infinite', saved in rooms, its own ranking).
--
-- Additive:
--   1. run_scores accepts mode 'arcade' (its games are saved there).
--   2. create_room_with_host (same signature as in 20261219120000_fiesta_mode)
--      also accepts the game mode 'arcade'.
--   3. New get_run_top_scores_by_score: same arguments as get_run_top_scores
--      but ordered by points first (the arcade ranking); the old one is kept.

begin;

-- 1. run_scores.mode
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
      and pg_get_constraintdef(con.oid) ilike '%mode%'
      and pg_get_constraintdef(con.oid) not ilike '%difficulty%'
  loop
    execute format('alter table public.run_scores drop constraint %I', c);
  end loop;
end;
$$;

alter table public.run_scores
  add constraint run_scores_mode_check
  check (mode in ('babel', 'relampago', 'arcade'));

-- 2. Rooms of the new mode
create or replace function public.create_room_with_host(
  p_code text, p_host_name text, p_difficulty text, p_room_name text,
  p_game_mode text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room_id bigint;
  v_host_player_id bigint;
  v record;
  v_room_name text;
  v_clan uuid;
  v_mode text := coalesce(nullif(btrim(p_game_mode), ''), 'infinite');
begin
  if v_mode not in ('infinite', 'arcade', 'babel', 'relampago', 'fiesta') then
    raise exception 'Unknown game mode';
  end if;

  select * into v from public.player_identity(p_host_name);
  v_room_name := coalesce(nullif(btrim(p_room_name), ''), v.o_name);
  -- Group name: free, the host's own, or one of the host's clans
  perform public.assert_name_usable(v_room_name);
  if nullif(btrim(p_room_name), '') is not null then
    v_clan := public.member_clan_by_name(v_room_name);
    if v_clan is not null then
      select c.name into v_room_name from public.clans c where c.id = v_clan;
    end if;
  end if;

  insert into public.rooms(code, state, players, name, difficulty, game_mode, clan_id)
  values (p_code, 'room', 'multi', v_room_name, p_difficulty, v_mode, v_clan)
  returning id into v_room_id;

  insert into public.room_players(room_id, name, role, score, user_id)
  values (v_room_id, v.o_name, 'host', 0, v.o_user)
  returning id into v_host_player_id;

  return json_build_object(
    'room_id', v_room_id,
    'code', p_code,
    'state', 'room',
    'players', 'multi',
    'host_player_id', v_host_player_id,
    'host_name', v.o_name,
    'name', v_room_name,
    'difficulty', p_difficulty,
    'game_mode', v_mode,
    'clan_id', v_clan
  );
exception
  when unique_violation then
    raise exception 'Room code already exists';
end;
$$;


-- 3. Ranking by points
create or replace function public.get_run_top_scores_by_score(
  p_mode text,
  p_difficulty text,
  p_language text,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 10
)
returns setof public.run_scores
language sql
stable
security definer
set search_path = ''
as $$
  select *
  from public.run_scores s
  where s.mode = p_mode
    and s.difficulty = p_difficulty
    and s.language = p_language
    and (p_from is null or s.created_at >= p_from)
    and (p_to is null or s.created_at <= p_to)
  order by s.score desc, s.level desc, s.duration_ms asc nulls last, s.id asc
  limit least(greatest(coalesce(p_limit, 10), 1), 100);
$$;

grant execute on function public.get_run_top_scores_by_score(
  text, text, text, timestamptz, timestamptz, integer
) to anon, authenticated;

commit;
