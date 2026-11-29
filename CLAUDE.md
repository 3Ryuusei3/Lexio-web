# LEXIO (repo WOSes)

Juego web de anagramas en español (también en inglés): con las letras de una palabra desordenada hay que encontrar palabras de 4–9 letras antes de que acabe el tiempo. Solo o en salas multijugador. PWA instalable. Publicado en Vercel desde `main` (rewrite de todas las rutas a `/`).

## Comandos
- `npm run dev`: Vite (usa la **Supabase de producción** de `.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
- `npm test`: Vitest (`src/modes/infinite.test.ts`, que comprueba que las reglas del infinito no cambian).
- `npm run lint`: hay errores antiguos (`any`, `ts-ignore` en `services/`); no añadir nuevos.
- `npm run build`: `tsc -b` + Vite.
- Supabase CLI ya enlazada (proyecto `siwwouwbxbgawocekujt`): `supabase migration list`, `supabase db push --dry-run`, `supabase db push`.
- Node local es 20: supabase-js en Node necesita usar `fetch` contra REST (no hay WebSocket nativo).

## Stack
React 18 + TypeScript + Vite, zustand (estado), react-router (una sola ruta), i18next (`src/i18n/locales/{es,en}.json`), Supabase (Postgres + RPC + Realtime Broadcast/Presence, sin auth), SCSS. Sonidos con Web Audio (`utils/sound.ts`).

## Estructura
- `components/GamePage.tsx`: elige la pantalla según `mode` del store (`start | room | loading | game | lobby | lost`). Ojo: en el código `mode`/`Mode` = **pantalla** (alias nuevo `types/Screen.ts`); el **modo de juego** es `gameMode`.
- `components/`: `GameStart` (inicio, dificultad, crear/unirse a sala, rankings), `GameScreen` (partida; fin de ronda, guardado), `GameLobby` (entre rondas: estrellas, tiempo, próximos retos), `GameLost` (fin), `GameRoom` (sala de espera, QR), `game/HostGameView` y `PlayerGameView`.
- `atoms/`: piezas de UI (HUD, TopScores, modales, WordList…).
- `hooks/`: `useRandomWords` (genera el tablero), `useSetMechanics` (sortea retos), `useRemoveSeconds` (tiempo entre rondas), `useShuffledWord` (letras y retos aplicados), `useInputWords`, `useProgressBar`, `useRoomSync` (multijugador), `useDailyChallenge`, `useJoinRoom`.
- `modes/`: **registro de modos** (ver abajo).
- `domain/game/`: `ScoreCalculator` (puntos, objetivo), `GameEngine`, `LevelManager`. `domain/multiplayer/RoomManager` (crear salas).
- `services/`: `rooms.ts` (puntuaciones del infinito en `rooms`), `dailyChallenge.ts`, `multiplayer.ts` (RPC de salas), `rankingCache.ts` (caché memoria + localStorage, stale-while-revalidate), `runScores.ts` (modos nuevos), `wordRequests.ts` (sugerencias de palabras).
- `realtime/`: `roomRealtime.ts` (un canal por sala `room:<CODE>`; la BD es la fuente de verdad vía `get_room_snapshot`; los componentes leen `useRoomRealtimeStore`), `roomSession.ts` (identidad en la sala para recargas), `scoresRealtime.ts` (canal `scores`, eventos `score_added` y `run_score_added`).
- `store/useGameStore.ts`: zustand persistido en `woses-game-storage` (versión 2; persiste nombre, volumen, dificultad, `gameMode`, `hostPlays`, `groupName`).
- `constant/index.ts`: valores del infinito (también los leen los scripts). `constant/mechanics.tsx`: textos de los retos.
- `data/`: diccionarios. ES: `easy.json` (Estándar, palabras comunes), `medium.json` (Difícil), `hard.json` (Experto). EN: `en.json` para todo. `words*.json` y `filteredData/` son material de los scripts.
- `scripts/*.cjs`: generadores (retos diarios a SQL, niveles…), se ejecutan con node.
- `supabase/migrations/`: migraciones; `schema.sql` es un volcado antiguo (no editar).

## Reglas del juego (modo infinito)
- Dificultades: `easy` = Estándar, `medium` = Difícil, `hard` = Experto (cambian el diccionario). `daily` = reto diario.
- Puntos por letra (`POINTS_PER_LETTER`); objetivo de la ronda = 45 % de los puntos del nivel. No llegar = fin de la partida.
- Estrellas por % conseguido: 45 → +1 nivel, 70 → +2, 90 → +3, 100 (perfecta) → +5 y la ronda acaba al instante.
- Tiempo: empieza en 90 s; tras ronda no perfecta se quitan 0–3 s al azar según estrellas (nunca por debajo de 5 s); perfecta +1 s.
- Retos (letras): enredada `still` (niv. 6–22 de 0 a 100 %), oscura `dark` (10–26), falsa `fake` (14–30), oculta `hidden` (18–34), espejo `mirrored` (30–62), primera letra `first` (42–70). Las letras se muestran tal cual al quedar un % de tiempo (60 % en niv. 6 → 40 % en niv. 60). Barajado cada 10 s.
- Tablero: 12–22 palabras. Niveles 1–5: base de 5–6 letras sin letras raras y ≥70 % de palabras de Estándar; hasta el 15: ≤7 letras y ≤1 rara; niveles 1–10 y 11–30 exigen ciertas combinaciones de letras.
- Tras 3+ estrellas se resaltan las letras más usadas en el nivel siguiente.
- Reto diario: una sola ronda, palabra y retos fijados por el reto, ranking propio por número de reto.

## Registro de modos (`src/modes/`)
- `types.ts`: `GameModeDefinition` (startTime, `levelConfig(level, ctx)` → objetivo, revelado, probabilidad de cada reto, `BoardSpec`, barajado; `levelsToAdvance`, `secondsAfterRound`, `generatesMechanics`, `singleRound`, `endsOnGoal`, `ranking: rooms | daily | run_scores`, `modifiers`).
- `infinite.ts`, `daily.ts`; `index.ts`: `getMode`, `resolveMode`, `useActiveMode`, `useLevelConfig`, `SUPPORTED_MODES`.
- El diario sigue siendo `gameDifficulty === "daily"` (compatibilidad con BD y salas): `resolveMode` lo convierte en el modo `daily`.
- Para añadir un modo: archivo en `modes/`, registrarlo en `MODES`, añadirlo a `VALID_GAME_MODES` del store y al `check` de `run_scores.mode` / `create_room_with_host` en una migración nueva.

## Multijugador
- Estados de sala: `room → loading → game → lobby → … → lost`. El anfitrión genera tablero y decide fin de ronda; los jugadores reciben las letras por broadcast (`sendBoard`, reenvío cada 4 s) y envían palabras con `submit_word` (el servidor guarda las acertadas).
- Dos formas: con pantalla principal (el anfitrión no juega, muestra el tablero) o `hostPlays` ("todos en su dispositivo", requiere nombre de grupo de 3–10 caracteres, que es el nombre en el ranking).
- Jugadores siempre en silencio; el sonido está en la pantalla del anfitrión.
- Al unirse, la app manda `p_supported_modes`; si la sala es de un modo que no conoce, el servidor responde `update_required`.

## Base de datos (Supabase)
- `rooms`: puntuaciones del infinito y del diario (`state = 'lost'`, `difficulty`, `language`, `level`, `score`, `rounds`, `perfects`) **y** las salas multijugador (`code`, `state`, `current_word`, `game_mode`). Rankings: `state = 'lost'`, por dificultad e idioma, ordenados por `level desc, score asc`.
- `room_players`, `room_words`, `rounds`, `daily_challenges`, `requests`.
- `run_scores` (modos nuevos: `mode`, `difficulty`, `level`, `score`, `won`, `duration_ms`, `details jsonb`, `players`): solo escritura por RPC `insert_run_score`; lectura con `get_run_top_scores` (piso desc, puntos desc).
- RLS: lectura pública; escritura solo con RPC `security definer` (`set search_path = ''`).
- **Migraciones siempre aditivas**: nunca cambiar firmas existentes; añadir una variante nueva (más parámetros) y mantener la vieja, porque hay gente con la app antigua en caché. En el cliente: llamar a la variante nueva y, si responde `PGRST202`, reintentar con la vieja (ver `services/multiplayer.ts`).

## Convenciones
- Textos de la UI en español y en MAYÚSCULAS, siempre en los dos JSON de i18n. Comentarios del código en inglés (hay comentarios antiguos en español).
- Commits: una línea en inglés, descriptiva (p. ej. "Rankings cache: instant from memory / localStorage, refreshed behind").
- Trabajar en rama y fusionar a `main` solo cuando el usuario lo pida (push a `main` = despliegue).
- Probar en local guarda en la BD de producción: al probar finales de partida, interceptar las RPC de guardado (`insert_score_with_next_id`, `insert_daily_challenge_score`, `insert_run_score`) desde la consola. En dev se puede acceder al store con `await import('/src/store/useGameStore.ts')`.

## Problemas conocidos
- Al terminar el reto diario sale en consola "Maximum update depth exceeded" (ya existía antes del registro de modos; sin efecto visible). Pendiente de investigar.
- `README.md` está desactualizado (habla de WOSES y de un multijugador "próximamente").

## Hoja de ruta
Hecho: **Fase 0** (registro de modos, `run_scores`, `rooms.game_mode`, control de versión al unirse; commit `c2397f8`, migración `20261130120000_game_modes` aplicada).

**BABEL** (roguelike de 10 pisos), decisiones tomadas:
- Cada piso acaba al llegar al objetivo; al superarlo se elige 1 de 2 cartas (ventaja o pacto). En sala se vota 15 s; empate → anfitrión, o al azar si no vota.
- Tienda **después** de superar los pisos 5 y 9 (no los sustituye). Moneda: palabras por encima del objetivo, segundos sobrantes, pisos perfectos.
- Fallar un piso = fin, salvo objeto de vida extra.
- En sala todo compartido (cartas, monedas, tienda).
- Versión por dificultad (Estándar, Difícil, Experto) con la tabla desplazada. Sin "torre del día".
- Escalado base: piso 1 con 5–6 letras, 40 %, 75 s y sin retos → piso 9 con 8 letras, 60 %, 60 s y 3 retos. Piso 10 jefe con barra de vida y 3 fases (Silenciador, Apagón, Remolino, Ladrón, Niebla, Bufón, Eco).
- Puntuación: (letras + bonus de tiempo + perfectos + jefe + monedas × 5) × multiplicador de pactos; +10 % sin errores. Ranking por piso y después puntos, en `run_scores`.
- Fase 1 empieza por: el diario pasa a ser `gameMode = "daily"` en la app (con `gameDifficulty` = dificultad real del reto; en BD sigue `difficulty = 'daily'`, traducido en un único sitio), selector de modo en el inicio (Infinito / Reto diario / BABEL), y en el reto diario la etiqueta de arriba a la izquierda muestra las dos cosas: RETO DIARIO y la dificultad.
- Fases: 1 = BABEL en solitario; 2 = BABEL en salas (votación, `run_state` jsonb en `rooms`, tabla `room_votes`); 3 = modo RELÁMPAGO (rondas que acaban al llegar al objetivo, reloj global con segundos por palabra).

Ideas aparcadas para el infinito: rampa más suave al principio (objetivo 35 → 45 %, sin retos antes del nivel 8, máximo +2 niveles por ronda hasta el 10) y presión sin techo a partir del 30 (objetivo hasta 70 %, más tiempo quitado, retos dobles).
