-- =============================================================================
-- Índices para rankings y estadísticas
-- =============================================================================
-- Los rankings ordenan y cuentan partidas terminadas: sin índice, cada
-- consulta (top 10, "tu puesto", estadísticas de Mi cuenta) recorría la
-- tabla rooms entera, y crece con cada partida.
--
-- Índices parciales: solo las filas que entran en cada ranking.
-- =============================================================================

begin;

-- Infinito, ranking total: top 10 (orden de la app) y "puesto" (cuántas por
-- delante: level desc, score asc, rounds asc)
create index if not exists rooms_infinite_rank_idx
  on public.rooms (difficulty, language, level desc, score asc, rounds asc, perfects desc)
  where state = 'lost' and game_mode = 'infinite'
    and level is not null and score is not null;

-- Infinito, ranking semanal (por fechas)
create index if not exists rooms_infinite_weekly_idx
  on public.rooms (difficulty, language, created_at)
  where state = 'lost' and game_mode = 'infinite'
    and level is not null and score is not null;

-- Reto diario: el ranking del día y el puesto de cada partida
create index if not exists rooms_daily_rank_idx
  on public.rooms (challenge_number, language, score desc, rounds asc, created_at asc)
  where difficulty = 'daily';

-- Partidas de una cuenta en salas (estadísticas, "jugadas")
create index if not exists room_players_user_id_idx
  on public.room_players (user_id)
  where user_id is not null;

-- Palabras de un jugador (se borran al salir de la sala)
create index if not exists room_words_player_id_idx
  on public.room_words (player_id);

-- Avisos: borrar los de una invitación (persona + sala)
create index if not exists notifications_invite_idx
  on public.notifications (user_id, room_code)
  where kind = 'room_invite';

analyze public.rooms;
analyze public.room_players;

commit;
