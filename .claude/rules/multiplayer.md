---
paths:
  - "src/realtime/**"
  - "src/services/multiplayer.ts"
  - "src/hooks/useRoom*"
  - "src/hooks/useJoinRoom.ts"
  - "src/hooks/useHostPlays.ts"
  - "src/hooks/useRealtimeConnection.tsx"
  - "src/components/GameRoom.tsx"
  - "src/components/game/**"
  - "src/domain/multiplayer/**"
  - "supabase/**"
---
# Multijugador
- Estados de sala: `room → loading → game → lobby → … → lost`. El anfitrión genera tablero y decide fin de ronda; los jugadores reciben las letras por broadcast (`sendBoard`, reenvío cada 4 s) y envían palabras con `submit_word` (el servidor guarda las acertadas).
- `realtime/roomRealtime.ts`: un canal por sala `room:<CODE>`; la BD es la fuente de verdad vía `get_room_snapshot`; los componentes leen `useRoomRealtimeStore`. `roomSession.ts`: identidad en la sala para recargas. `scoresRealtime.ts`: canal `scores` (`score_added`, `run_score_added`).
- Dos formas: con pantalla principal (el anfitrión no juega, muestra el tablero) o `hostPlays` ("todos en su dispositivo", requiere nombre de grupo con las mismas reglas que el del jugador, que es el nombre en el ranking).
- Jugadores siempre en silencio; el sonido está en la pantalla del anfitrión.
- Al unirse, la app manda `p_supported_modes`; si la sala es de un modo que no conoce, el servidor responde `update_required`.
- SPRINT en sala: ver `sprint.md`.
- Sala de espera (`GameRoom`, pedido por el usuario, diciembre de 2026): abajo un solo botón, EMPEZAR (anfitrión) o «ESPERANDO AL ANFITRIÓN…» desactivado (jugadores), en móvil en `.screen-actions`; CÓMO JUGAR arriba, en la cabecera (`panel-actions`); «SE NECESITA AL MENOS 1 JUGADOR», dentro de la caja de jugadores. En móvil la caja llega hasta el botón.
- INFINITO (`arcade`) en sala, como BABEL: la partida del anfitrión (`useArcadeStore`) es la de todos. `modes/arcade/room.ts` (montado con `useArcadeRoom` en `GamePage`) la manda por broadcast (`arcade`: run, último resultado, nivel, tiempo, retos, nº de letras; `arcade_request` para pedirla) y durante la ronda la barra LEXIO (`arcade_round`: carga, combo, MODO/SÚPER LEXIO, pistas, segundos ganados o perdidos). La barra la carga el anfitrión con las palabras de todos (más grande en sala por escalones que se paran: 2 jugadores ×1,25, 3 o 4 ×1,5, de 5 a 7 ×1,75, 8 o más ×2; `roomBarFactor`; en BABEL igual); una palabra que no está de un móvil va al anfitrión (`arcade_action`, CRISTAL). Mismas reglas de era que en solitario. Los móviles ven las mismas pantallas entre rondas y final (`ArcadeBetween` / `ArcadeLost` con «esperando al anfitrión»). El anfitrión guarda la partida en `sessionStorage` (recargas).
- Idioma de la sala (migración `20261222120000_english`, variante de `create_room_with_host` con `p_language`): la sala se crea en el idioma que elige el anfitrión al crearla (`atoms/RoomLanguagePicker`, «IDIOMA DE LAS PALABRAS», por defecto su idioma de juego); si no es el suyo, el anfitrión también juega con él mientras está en la sala (`setRoomLanguage` en `GameStart.handleSubmit`). Los jugadores que entran mantienen la interfaz en su idioma y juegan con las palabras de la sala (`setRoomLanguage` en `useRoomSync`, aviso «ESTA SALA JUEGA EN INGLÉS» si no es el suyo). En la sala de espera, `RoomLanguageBar` deja ver la sala en su idioma un rato (sin cambiar la elección del jugador); al salir de la sala vuelve todo a lo suyo. Las invitaciones (`get_notifications`) traen `language` y la lista lo muestra si no es el del jugador. Sin la migración, las salas se crean en español.
- Entrar a mitad (migración `20261204120000_late_join`, variante de `join_room_as_player` con `p_late`): con la sala jugando o entre rondas (no en `lost`); quien entra a mitad de ronda espera (`lateJoin` en la sesión) y entra al acabar (salvo FIESTA y SPRINT, que los admiten a mitad).
- Teclado en sala (diciembre de 2026): el anfitrión, tras `startRound`, espera a `roomRealtime.resync()` antes de pasar a `loading` (`BabelRoomStarting`, `GameRoom`, `GameLobby`): si no, la pantalla de juego se montaba con la ronda anterior, el reloj a 0 un momento y el cuadro de escribir desactivado, sin poder coger el foco (el anfitrión en iPhone tenía que tocarlo en cada piso). Por si acaso, `WordInput` (también en `PlayerGameView`, con `feedback={false}`: los móviles van en silencio) lo vuelve a enfocar en cuanto se activa (`hooks/useAutoKeyboardFocus.ts`), si el foco lo tiene el input oculto que mantenía el teclado (`keyboardFree` en `utils/mobileKeyboard.ts`) o nadie.

# Base de datos (Supabase)
- `rooms`: puntuaciones del infinito y del diario (`state = 'lost'`, `difficulty`, `language`, `level`, `score`, `rounds`, `perfects`) **y** las salas multijugador (`code`, `state`, `current_word`, `game_mode`). Rankings: `state = 'lost'`, por dificultad e idioma, ordenados por `level desc, score asc`.
- `room_players`, `room_words`, `rounds`, `daily_challenges`, `requests`. `room_words` y `rounds` solo duran mientras la sala está viva: media hora después de acabar (o 2 días parada) se archiva en `games` / `game_players` y se borran (ver `history.md`).
- `games` / `game_players`: historial de partidas de todos los modos (ver `history.md`).
- `run_scores` (modos nuevos: `mode`, `difficulty` (`kids`/`easy`/`medium`/`hard`), `level`, `score`, `won`, `duration_ms`, `details jsonb`, `players`): solo escritura por RPC `insert_run_score`; lectura con `get_run_top_scores` (piso desc, puntos desc).
- `saved_games`: partidas en solitario guardadas para seguir más tarde (una por modo y cuenta / dispositivo; sin lectura pública: `list_saved_games` / `save_game` / `take_saved_game`, ver `infinite.md`).
- RLS: lectura pública; escritura solo con RPC `security definer` (`set search_path = ''`). De `rooms` y `run_scores` no se lee todo (migración `20270114120000_private_columns`): de `rooms`, solo las acabadas (`state = 'lost'`; una sala en juego, solo por RPC con su código), y en ninguna `device_id` (es la llave de las partidas guardadas y del historial de un invitado), `new_room_code` ni `current_word`. Una columna nueva no se lee hasta darle `grant select (columna)`; una RPC que devuelva filas enteras, con `device_id` vacío.
- Errores del servidor: nunca se enseña `error.message` (llega en inglés); al unirse los traduce `joinErrorKey` (`hooks/useJoinRoom.ts`, textos `room.errors.*`). Un error nuevo de la RPC, añadirlo ahí.
- **Relojes que no saltan** (`realtime/hostClock.ts`): los mensajes del anfitrión llevan su hora (`now`) y el móvil pasa sus tiempos a la suya con la menor diferencia vista, no con lo que tardó ese mensaje. Lo usan SPRINT, FIESTA, INFINITO (`arcade/room.ts`: MODO LEXIO, su cartel y la pausa de SÚPER LEXIO) y BABEL (`babel/room.ts`, `inLocalTime`: congelar, crescendo, LEXIO y la votación). El reloj de la ronda va con `started_at` del servidor. Un tiempo nuevo en uno de esos mensajes pasa por ahí.
- La pantalla no se apaga (`hooks/useWakeLock.ts`, en `GamePage`) en todos los modos, solo y en sala, menos en el inicio. Donde el navegador no lo tiene (iOS < 16.4), no hace nada.
