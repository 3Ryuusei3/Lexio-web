-- How a solo game went, besides its rounds (the app sends it when the game
-- ends or is saved to go on later): games.data.info, an object merged key
-- by key with what was there.
--   hiddenMs   time with the page hidden during the game
--   screens    time and visits on each screen between rounds
--   exit       where it was left (screen, level / floor, the round in play)
--   babel      BABEL's run (log of choices, cards, coins, lives, floors)
--
-- A new variant of update_game, with p_info required (so old apps calling
-- without it still find only the old one, which stays as it was).

create or replace function public.update_game(
  p_id bigint, p_device_id text,
  p_rounds jsonb, p_current jsonb,
  p_score integer, p_level integer,
  p_round_count integer, p_perfects integer,
  p_duration_ms integer, p_won boolean,
  p_state text,
  p_info jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean;
begin
  v_ok := public.update_game(
    p_id => p_id, p_device_id => p_device_id,
    p_rounds => p_rounds, p_current => p_current,
    p_score => p_score, p_level => p_level,
    p_round_count => p_round_count, p_perfects => p_perfects,
    p_duration_ms => p_duration_ms, p_won => p_won,
    p_state => p_state
  );
  if v_ok and p_info is not null and jsonb_typeof(p_info) = 'object'
     and octet_length(p_info::text) <= 32768 then
    update public.games
    set data = coalesce(data, '{}'::jsonb)
               || jsonb_build_object('info', coalesce(data->'info', '{}'::jsonb) || p_info)
    where id = p_id;
  end if;
  return v_ok;
end;
$$;

revoke all on function public.update_game(bigint, text, jsonb, jsonb, integer, integer, integer, integer, integer, boolean, text, jsonb) from public;
grant execute on function public.update_game(bigint, text, jsonb, jsonb, integer, integer, integer, integer, integer, boolean, text, jsonb) to anon, authenticated;
