---
paths:
  - "src/history/**"
  - "src/services/gameHistory.ts"
  - "src/atoms/HistoryView.tsx"
  - "src/utils/savedGame.ts"
  - "src/modes/fiesta/controller.ts"
  - "src/services/scoreUpload.ts"
  - "src/services/accessLog.ts"
  - "scripts/word-stats.ts"
  - "public/privacidad.html"
  - "supabase/**"
---
# HISTORIAL DE PARTIDAS Y TAMAÑO DE LA BD
Migraciones `20270101120000_game_history` y `20270102120000_data_and_security` (aditivas; los rankings siguen leyendo `rooms` / `run_scores`).

## Tablas
- `games`: una fila por partida, de todos los modos (`infinite` = CLÁSICO, `daily`, `arcade` = INFINITO, `babel`, `fiesta`). `state` `playing | finished | abandoned`; totales (`score`, `level`, `rounds`, `perfects`, `won`, `duration_ms`); `user_id` / `device_id` (solo; las de invitado se guardan aunque no las vean), `name` / `clan_id` / `room_code` / `players` (sala); `source` + `source_id` = la fila del ranking (`rooms` / `run_scores`, índice único); `build` (commit de Vercel) y `platform` (`mobile` / `desktop`, `-pwa` si está instalada). Sin lectura pública: solo por RPC.
- `game_players`: jugadores de una partida de sala (`seat` = orden de entrada, `score`, `place`, `host`).
- `games.data` (jsonb, lo único que crece): `rounds` = solo `[{w, f, n}]` (palabra del tablero, encontradas, a encontrar) · sala `[{w, t, p: {"<seat>": [...]}}]`; `current` = la ronda en juego enviada al ocultarse la página; `fiesta` = `{list, count, games:[{g,t,p}]}`. Las palabras van en una lista por ronda, **nunca una fila por palabra** (en `room_words` cada palabra costaba unos 320 B; aquí una partida entera ocupa 1–3 KB).

## Cómo se rellena
- Solo (app nueva): `history/recorder.ts` (instalado en `main.tsx`) escucha `useGameStore`: `start_game` al pasar a `loading`/`game`, `update_game` al acabar cada ronda (cambio de `lastLevelWords` con la pantalla en `game`), `update_game(p_state)` en `lost` (finished) o al volver a `start` (abandoned). Al ocultarse la página manda la ronda en juego con `fetch` `keepalive` (`noteLiveWords` desde `GameScreen`). Sin red, ver «Sin conexión».
- Cualquier puntuación (también de apps antiguas): disparadores `games_from_rooms` / `games_from_run_scores` la enlazan con la partida en curso de esa cuenta / dispositivo (mismo modo, dificultad, idioma, últimos 2 días) o crean la partida; sus totales mandan. Envueltos en `exception`: nunca rompen el guardado de la puntuación.
- Salas: `run_maintenance` (como mucho una vez por hora, desde `start_game` / `update_game`) archiva las salas acabadas hace 30 min o paradas 2 días (`archive_room`): las palabras de cada ronda pasan a `games.data`, los jugadores a `game_players` y se **borran sus filas de `room_words` y `rounds`** (`rooms.archived_at`). Las salas que nunca empezaron (`state = 'room'`) se borran enteras. BABEL / INFINITO en sala: la partida viene de `run_scores` y el archivo le añade jugadores y rondas. FIESTA: `save_fiesta_result` en el podio (no la partida de prueba), antes de `finishRoundToLost`: solo con la sala en `game`, una vez (sala bloqueada), jugadores de la sala, puntos hasta 1.000.000. Misma confianza que las demás RPC de sala (el código).
- `run_maintenance` también pasa a `abandoned` las `playing` de hace más de 2 días (si se sigue una partida guardada, vuelve a `playing`).

## Sin conexión (`history/outbox.ts`)
- Lo que no llega se guarda en el dispositivo (`lexio-history-outbox`, máx. 30 partidas): la partida con su hora de inicio del dispositivo (`startedAt`), rondas pendientes, totales, cómo acabó y si hay que borrar su autoguardado (`dropSave`). Se guarda antes de enviar (al empezar, en cada ronda, al acabar), así que cerrar la página no pierde nada. Se envía al abrir la app, al volver la red o la app (`scoreUpload`, **antes** que las puntuaciones en cola) y en cada llamada del grabador. Lo que el servidor rechaza se tira. Un solo envío a la vez por partida (`inFlight`): el grabador solo envía la partida en juego; las acabadas o guardadas con GUARDAR Y SALIR las envía la cola. Al ocultarse la página solo va la ronda en juego (`current`); las rondas acabadas van con la siguiente llamada (si no, se guardarían dos veces).
- La fecha del historial es la del dispositivo: `start_game(p_started_at)` (solo de los últimos 30 días y nunca futura); las puntuaciones en cola ya llevaban la suya (`createdAt` / `details.playedAt`).
- Enlace puntuación ↔ partida: la última partida de esa cuenta / dispositivo que empezó antes de jugarse la puntuación (dos partidas sin red del mismo modo quedan cada una con la suya). Si la puntuación llegó antes y ya creó la partida, `start_game` le añade las rondas (`game_scored_since`: solo de ese dispositivo y puntuada entre el inicio de la partida y su fin, `p_started_at` + `p_duration_ms`) en vez de crear otra.
- Una partida acabada sin red cuyo autoguardado sigue en el servidor no sale como ¿CONTINUAR? (`runEnded` en `refreshSavedGames`); se borra al enviarse.
- El autoguardado sin red simplemente no llega (se reintenta en la siguiente pantalla entre rondas). El resumen diario recalcula también los días de las partidas que llegan tarde.

## Autoguardado (solo)
- En cada pantalla entre rondas donde se puede guardar (`canPauseGame`), el grabador guarda la partida en `saved_games` con `autosave_game` (sobrescribe solo la de su misma `runId`, nunca la de otra partida). Si se cierra el navegador, al volver sale ¿CONTINUAR?. Al acabar o abandonar, `drop_saved_game`. GUARDAR Y SALIR usa `autosave_game` y `detachGameRecorder` (la partida sigue abierta); el guardado lleva `runId` y `history.gameId`, así que CONTINUAR sigue la misma fila (`resumeGameRecorder`); ABANDONAR desde el menú la marca abandonada. `refreshSavedGames` ignora el autoguardado de la partida que se está jugando y los autoguardados (`auto: true`, con su `deviceId`) de otro dispositivo de la cuenta durante 30 min desde el último (es una partida que se está jugando allí; pasado ese rato, se puede seguir aquí). GUARDAR Y SALIR guarda con `auto: false`.

## Lectura (cuentas)
- «MI USUARIO» › HISTORIAL (`atoms/HistoryView.tsx`, solo con cuenta): `get_my_games(p_mode, p_before, p_limit)` (por fecha, de 30 en 30; no lista las empezadas sin ninguna ronda) y `get_my_game(p_id)` (rondas, jugadores, `details` de BABEL sin `log`). Las de invitado pasan a la cuenta con `claim_device_scores` (mismo criterio de nombre que los rankings).

## Datos para el responsable
- `daily_stats` (sin lectura pública): una fila por día, modo, dificultad, idioma y solo/sala (empezadas, terminadas, abandonadas, rondas de las abandonadas, rondas, puntos, duración, cuentas, dispositivos) y una fila `all` por día (personas únicas, cuentas nuevas). La rehace `run_maintenance` (últimos 3 días y los de partidas llegadas tarde); se guarda para siempre aunque se recorten las palabras.
- `access_log` (seguridad): IP (`cf-connecting-ip` / `x-forwarded-for`) y navegador, una fila por día, dispositivo, IP y cuenta (`hits` cuenta las llamadas); desde `start_game` y `log_session` (la app al abrirse y al entrar en una cuenta, una vez al día: `services/accessLog.ts`). Se borra a los 90 días; como mucho 50 dispositivos por IP y día (un script que se invente ids no llena la BD). Está en la política de privacidad.
- Borrar cuenta (`delete_my_account`, misma firma): su nombre pasa a `—` en sus partidas y puntuaciones en solitario, `room_players` y `game_players` (no en las de clan ni las de grupo). `—` no puede ser el nombre de nadie.
- `stats_for` lee el historial (partidas, días y victorias: BABEL conquistado también en grupo, primero de una sala de 2+ salvo BABEL / INFINITO, reto diario en el puesto 1); puestos y niveles máximos, de los rankings. Las partidas de BABEL en sala ya no cuentan dos veces.
- Esquema privado `admin` (fuera de la API, solo SQL Editor): `admin.word_rounds` (cada ronda con sus palabras encontradas; también lo lee `admin_word_boards`). El panel de admin («MI USUARIO» › ADMIN) está en `accounts.md`.
- `scripts/word-stats.ts` (lo mismo está en el panel, PALABRAS › ESTADÍSTICA): exportar `select mode, difficulty, language, word, found, total from admin.word_rounds;` a CSV y `node node_modules/vite-node/vite-node.mjs scripts/word-stats.ts <export.csv> es 5` → `word-stats-es.csv` (tableros, % encontrada por lista, `revisar`). **Solo una señal junto a los votos**: las palabras comunes también se olvidan; no mueve nada.

## Tamaño (plan gratuito: 500 MB)
- Válvula: si `pg_database_size` pasa de 350 MB, `run_maintenance` quita `rounds` de las 2.000 partidas más antiguas (queda el resumen). Para cambiar el límite, migración que sustituya `run_maintenance`.
- Mirarlo (SQL Editor): `select pg_size_pretty(pg_database_size(current_database()));` y `select relname, pg_size_pretty(pg_total_relation_size(oid)) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by pg_total_relation_size(oid) desc;`
- Tras borrar mucho, el espacio se reutiliza solo; para devolverlo al disco: `vacuum full public.room_words; vacuum full public.rounds;` (no dentro de una migración).
- Diciembre de 2026: 12 MB en total, 10,5 de ellos en `room_words`; tras la migración, `public` ≈ 2,6 MB con el historial dentro (~300 B por partida + ~850 B de palabras).
