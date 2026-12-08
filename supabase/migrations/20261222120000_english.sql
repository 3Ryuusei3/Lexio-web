-- LEXIO in English. Additive:
--   1. Rooms keep their language (rooms.language, default 'es', already
--      there), so whoever joins plays with the same dictionary and the game
--      lands in the right ranking: a new create_room_with_host variant with
--      p_language. It creates the room exactly like the 5-argument one (kept
--      as it is) and then sets its language. Old apps keep calling the old
--      ones (rooms in Spanish).
--   2. requests.language: which dictionary a word request is about (old apps
--      don't send it: Spanish).
--   3. profiles.language (the interface's) and profiles.word_language (the
--      words', null: the interface's): null until the app saves them, set
--      together with set_profile_language. Read with the profile (select *).
--   4. get_notifications (same signature, as in 20261217120000_clan_ink)
--      also says each room invite's language (old apps ignore the field).

begin;

-- 1. Rooms

create or replace function public.create_room_with_host(
  p_code text, p_host_name text, p_difficulty text, p_room_name text,
  p_game_mode text, p_language text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lang text := coalesce(nullif(btrim(p_language), ''), 'es');
  v_result json;
begin
  if v_lang not in ('es', 'en') then
    raise exception 'Unknown language';
  end if;

  v_result := public.create_room_with_host(
    p_code, p_host_name, p_difficulty, p_room_name, p_game_mode
  );

  update public.rooms
  set language = v_lang
  where id = (v_result ->> 'room_id')::bigint;

  return (v_result::jsonb || jsonb_build_object('language', v_lang))::json;
end;
$$;

grant execute on function public.create_room_with_host(text, text, text, text, text, text)
  to anon, authenticated;

-- 2. Word requests
alter table public.requests
  add column if not exists language text not null default 'es';

-- 3. The account's languages
alter table public.profiles
  add column if not exists language text
  check (language in ('es', 'en'));
alter table public.profiles
  add column if not exists word_language text
  check (word_language in ('es', 'en'));

-- Errors: no_profile, language_invalid
create or replace function public.set_profile_language(
  p_language text, p_word_language text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'no_profile';
  end if;
  if coalesce(p_language, '') not in ('es', 'en')
     or (p_word_language is not null and p_word_language not in ('es', 'en')) then
    raise exception 'language_invalid';
  end if;
  update public.profiles
     set language = p_language, word_language = p_word_language
   where id = v_uid;
end;
$$;

revoke execute on function public.set_profile_language(text, text) from public, anon;
grant execute on function public.set_profile_language(text, text) to authenticated;

-- 4. Room invites say the room's language
create or replace function public.get_notifications()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    return '[]'::jsonb;
  end if;
  delete from public.notifications
    where user_id = v_me and created_at < now() - interval '30 days';

  return coalesce((
    select jsonb_agg(j order by created_at desc)
    from (
      select n.created_at, jsonb_build_object(
        'id', n.id,
        'kind', n.kind,
        'actor_id', n.actor_id,
        'actor_name', a.name,
        'room_code', n.room_code,
        'game_mode', n.game_mode,
        'clan', case when c.id is null then null else
          jsonb_build_object('id', c.id, 'name', c.name, 'emblem', c.emblem, 'color', c.color,
                             'ink', c.ink)
        end,
        'created_at', n.created_at,
        'read', n.read_at is not null,
        'open', case when n.kind = 'room_invite'
          then public.room_open(n.room_code, n.created_at) else null end,
        -- The room's language (its words): the invite can say so
        'language', case when n.kind = 'room_invite' then (
          select r.language from public.rooms r
          where r.code = n.room_code
          order by r.id desc limit 1
        ) else null end,
        'players', case when n.kind = 'room_invite' then (
          select count(*) from public.room_players rp
          join public.rooms r on r.id = rp.room_id
          where r.code = n.room_code
        ) else null end
      ) as j
      from public.notifications n
      left join public.profiles a on a.id = n.actor_id
      left join public.clans c on c.id = n.clan_id
      where n.user_id = v_me
      order by n.created_at desc
      limit 50
    ) x
  ), '[]'::jsonb);
end;
$$;

commit;
