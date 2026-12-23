-- =============================================================================
-- What a visitor could read from rooms and run_scores, and shouldn't
-- =============================================================================
-- Both tables are open to read (the rankings), with every column:
--   device_id      it's the key to a guest's saved games and history
--                  (take_saved_game, list_saved_games, get_my_game…): reading
--                  it from a ranking was enough to take somebody's game
--   code, of the rooms being played: enough to join any of them, and through
--                  a clan's room, to join the clan without an invite
--                  (join_clan_from_room); new_room_code, the same for the
--                  rematch, and current_word, the board
-- Now: only finished games are read straight from the table, without those
-- columns. The rooms being played are reached only by RPC, with their code.
-- Nothing changes for the app: it only reads finished games.
-- =============================================================================

begin;

-- Finished games only
drop policy if exists "public read rooms" on public.rooms;
create policy "public read rooms" on public.rooms
  for select to anon, authenticated
  using (state = 'lost');

-- Every column but the private ones (a new column stays private until granted)
do $$
declare
  t text;
  v_columns text;
begin
  foreach t in array array['rooms', 'run_scores'] loop
    select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position)
      into v_columns
    from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = t
      and c.column_name not in ('device_id', 'new_room_code', 'current_word');
    execute format('revoke select on public.%I from public, anon, authenticated', t);
    execute format('grant select (%s) on public.%I to anon, authenticated', v_columns, t);
  end loop;
end $$;

-- The run rankings returned whole rows: the same ones, device_id empty
create or replace function public.get_run_top_scores(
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
  select r.*
  from (
    select *
    from public.run_scores s
    where s.mode = p_mode
      and s.difficulty = p_difficulty
      and s.language = p_language
      and (p_from is null or s.created_at >= p_from)
      and (p_to is null or s.created_at <= p_to)
    order by s.level desc, s.score desc, s.duration_ms asc nulls last, s.id asc
    limit least(greatest(coalesce(p_limit, 10), 1), 100)
  ) t
  cross join lateral jsonb_populate_record(null::public.run_scores, to_jsonb(t) - 'device_id') r
  order by r.level desc, r.score desc, r.duration_ms asc nulls last, r.id asc;
$$;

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
  select r.*
  from (
    select *
    from public.run_scores s
    where s.mode = p_mode
      and s.difficulty = p_difficulty
      and s.language = p_language
      and (p_from is null or s.created_at >= p_from)
      and (p_to is null or s.created_at <= p_to)
    order by s.score desc, s.level desc, s.duration_ms asc nulls last, s.id asc
    limit least(greatest(coalesce(p_limit, 10), 1), 100)
  ) t
  cross join lateral jsonb_populate_record(null::public.run_scores, to_jsonb(t) - 'device_id') r
  order by r.score desc, r.level desc, r.duration_ms asc nulls last, r.id asc;
$$;

commit;
