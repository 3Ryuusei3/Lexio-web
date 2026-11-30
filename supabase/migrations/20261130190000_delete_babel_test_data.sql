-- =============================================================================
-- BABEL goes live: remove the scores and rooms made while testing it
-- =============================================================================
-- Only BABEL: run_scores with mode 'babel' and rooms with game_mode 'babel'
-- (with their players, words and rounds). Infinite / daily data untouched.
-- =============================================================================

begin;

delete from public.run_scores where mode = 'babel';

delete from public.room_words
where room_id in (select id from public.rooms where game_mode = 'babel');

delete from public.room_players
where room_id in (select id from public.rooms where game_mode = 'babel');

delete from public.rounds
where room_id in (select id from public.rooms where game_mode = 'babel');

delete from public.rooms where game_mode = 'babel';

commit;
