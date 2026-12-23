-- HISTORIAL: the languages the account has played in, to offer the filter by
-- language only when there is more than one (the list comes in batches, so it
-- can't tell on its own). Read only, additive; the same games as get_my_games.

create or replace function public.get_my_languages()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(distinct g.language), '[]'::jsonb)
  from public.games g
  where auth.uid() is not null
    and g.language is not null
    and (g.user_id = auth.uid()
         or g.id in (select gp.game_id from public.game_players gp where gp.user_id = auth.uid()))
    and not (g.state <> 'finished' and g.rounds = 0 and g.score = 0)
$$;

revoke all on function public.get_my_languages() from public;
grant execute on function public.get_my_languages() to authenticated;
