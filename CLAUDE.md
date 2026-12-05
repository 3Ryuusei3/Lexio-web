# LEXIO (repo lexio-web, antes WOSes)

Web: https://lexio-game.vercel.app (la antigua wo-ses.vercel.app redirige). Las claves de localStorage `woses-*` se mantienen a propósito (cambiarlas borraría los datos guardados de los jugadores).

Juego web de anagramas en español (también en inglés): con las letras de una palabra desordenada hay que encontrar palabras de 4–9 letras antes de que acabe el tiempo. Solo o en salas multijugador. PWA instalable. Publicado en Vercel desde `main` (rewrite de todas las rutas a `/`).

## Comandos
- `npm run dev`: Vite (usa la **Supabase de producción** de `.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
- `npm test`: Vitest (`src/modes/infinite.test.ts`, que comprueba que las reglas del infinito no cambian). `src/test/setup.ts` pone un WebSocket de mentira y `localStorage` en memoria si faltan (Node 20): algunos tests importan de rebote el cliente de Supabase.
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
- `infinite.ts`, `daily.ts`, `babel/`; `index.ts`: `getMode`, `resolveMode`, `dbDifficulty`, `useActiveMode`, `useLevelConfig`, `SUPPORTED_MODES`.
- El diario es `gameMode = "daily"` con `gameDifficulty` = dificultad del reto. En BD se guarda como `difficulty = 'daily'`: la traducción está solo en `dbDifficulty`.
- Para añadir un modo: archivo en `modes/`, registrarlo en `MODES`, añadirlo a `VALID_GAME_MODES` del store y al `check` de `run_scores.mode` / `create_room_with_host` en una migración nueva.

## BABEL (`src/modes/babel/`, en solitario y en salas)
- `floors.ts`: tabla de 10 pisos (letras, objetivo, tiempo, nº de retos) desplazada por dificultad; `drawFloorMechanics` sortea los retos exactos de cada piso.
- `cards.ts`: catálogo de ventajas y pactos (rareza, multiplicador, `apply`) que se pliega en `BabelEffects`; `drawChoice` ofrece 3: 1 ventaja + 1 pacto + otra (más a menudo ventaja).
- `bosses.ts`: jefes con 3 fases de reglas (enfriamiento, apagón, barajado, ladrón, niebla, eco). Vida = 60 % de los puntos del tablero.
- `economy.ts`: monedas por piso, tienda (`generateShop`, cofre…) y `computeScore` con desglose.
- `controller.ts`: el flujo (piso → carta → resumen → tienda tras 3 y 9 / evento tras 6 → … → jefe → final) entre `useGameStore` y `store/useBabelStore.ts`; guarda en `run_scores` al terminar.
- `useBabelFloor.ts`: lo que pasa durante un piso (puntos con cartas, botón SUBIR al llegar al objetivo, segundos ganados, reglas del jefe, fin del piso). Lo usa `GameScreen`.
- Pantallas: `components/babel/` (`BabelChoice`, `BabelFloorSummary`, `BabelShop`, `BabelSummary`, `BabelRoomStarting`), `atoms/BabelCard` (cara por tipo, borde y gemas por rareza; variantes `tall` / `wide` / `row`), `atoms/BabelTower`, `atoms/BabelFloorBar` (piezas del piso). Pantallas nuevas del store en solitario: `choice`, `floor`, `shop`, `event`, `life`. Tienda tras los pisos 3 y 9; evento tras el 6 (+5 s por piso, carta sorpresa o +12 monedas); si se falla con vida extra, pantalla `life` antes de repetir el piso. La torre dibuja esas paradas como cuadraditos (rellenas con ✓ si ya se pasó por ellas) y marca el piso siguiente entre pisos. Las pantallas entre pisos (resumen, elegir carta, vida extra, final) usan las piezas del lobby del infinito: cifras en fila (`StatBox`), paneles con etiqueta (`atoms/BabelPanel`, `components/babel/BabelPanels`) y el botón abajo; en escritorio la caja ocupa el alto de la pantalla. El tiempo sobrante de cada piso superado suma ya en los puntos de la partida (`floorTimeBonus`, 2 por segundo); el desglose final lo cuenta igual. El Herrero enseña en qué queda cada ventaja y anima la mejora (`BabelUpgradeModal`).
- Cartas: iconos SVG gruesos (`atoms/BabelGlyph`); Eco (la próxima ventaja ×2) y Tijeras (el próximo pacto castiga la mitad, mismo multiplicador) se guardan como `echoPending` / `scissorsPending` y marcan la carta (`OwnedCard.power`); con varios se gastan de uno en uno (`count` / `spent`, la carta muestra «1/2 USADAS») y el pendiente sigue mientras quede alguno; Eco también dobla el bonus de un piso élite (se apila dos veces); no salen en la última elección. `CONFLICTS`: cartas que se anulan nunca se ofrecen juntas. Los pactos suman sus multiplicadores (no se multiplican) y se pueden mejorar (+0,15). El objetivo de cada piso crece con lo que las cartas suman a las palabras (la mitad; en el jefe, todo); tras vencer al jefe se puede seguir escribiendo («CONQUISTAR BABEL» o Intro vacío para terminar).
- Congelar / Calma paran el reloj de verdad (`pauseClock`: el inicio del reloj se desplaza y mientras tanto muestra el tiempo que tenía). Objetos nuevos: Lupa (descubre una palabra), Escalera (salta el próximo piso), Amuleto (4 cartas, una rara), Trueque. Precios en `ITEM_PRICE` (tienda del 9 +25 %, cambiar objetos 2, 3, 4…). Monedas por piso (`floorCoinsParts`): 1 por subir + 1 cada 2 palabras de más (máx. 3) + 1 cada 20 s sobrantes + 2 si es perfecto; Bolsillo y Cosecha suman aparte.
- Salas (`room.ts`, `useBabelRoom.ts`): la partida del anfitrión (`useBabelStore`) es la buena y se reparte por broadcast (`babel`, reenvío cada 3 s y a quien lo pida con `babel_request`); los móviles tienen una copia. Los móviles piden cosas con `babel_action` (votar, poderes del capitán, tienda, seguir) y el anfitrión las aplica (`controller.handleAction`). Nada se guarda en BD aparte de `run_scores` (`players = 'multi'`, nombre del grupo). La sala usa los estados de siempre: entre pisos está en `lobby` y la pantalla sale de `run.phase` (`choice` / `summary` / `shop` / `event` / `life` / `starting`).
- Capitán (`run.captainId`): lo elige el anfitrión en la sala de espera; solo él usa CONGELAR y SUBIR; él o el anfitrión mueven la tienda y el «seguir». Si se va, pasa al siguiente. Las cartas se votan 15 s (empate → voto del anfitrión, si no al azar). El Ladrón no sale en salas. El anfitrión guarda la partida en `sessionStorage` (sobrevive a una recarga).
- Al llegar al objetivo el piso NO acaba solo: aparece SUBIR (o Intro con el campo vacío); seguir buscando da monedas pero menos bonus de tiempo. Acaba solo al encontrar todas o al agotarse el tiempo.
- En solitario la partida vive solo en memoria (recargar la termina).
- Votos en salas: tocar una carta ya es votar (se puede cambiar); el capitán o el anfitrión confirma cuando han votado todos o pasados 20 s (`closeVote`, ya no se cierra solo). Tienda y evento: los demás votan (`shopVotes`, `eventVotes`; el voto se pone, no se alterna: `null` lo quita) y el capitán decide. Antes del jefe cada jugador pulsa ESTOY LISTO (`ready`); quien empieza cuenta como listo y, si falta alguien, empieza con un segundo toque (`continue` con `force`).
- Terminar un piso antes (SUBIR / CONQUISTAR o Intro vacío) pide dos toques (`modes/babel/climbConfirm.ts`).
- Puntuación durante la partida = `runPoints` (pisos × pactos); monedas ×5 y +10 % sin errores solo en la final (`computeScore`). Jefes: `atoms/BabelBossInfo` explica reglas y fases (botón «¿QUÉ HACE?» y la cinta del jefe).

## FIESTA (`src/modes/fiesta/`, solo en salas con pantalla principal)
- Modo de minijuegos estilo Jackbox + WarioWare: ráfagas de 4 juegos cortos (3–7 s) y un juego largo elegido con una ruleta. Duración RÁPIDA (2 largos) o COMPLETA (5). Lista JUNTOS (puntos para todos si el equipo supera el reto), TODOS CONTRA TODOS (puntos) o MEZCLA (cada juego con su forma). Cada ráfaga va más rápida (velocidad 1–4).
- Siempre con pantalla principal: `GameStart` lo trata como `ROOM_ONLY` (sin solo, sin «todos en su dispositivo»). El anfitrión es la tele y no juega.
- `types.ts`, `games.ts` (cada juego: `create` el tablero, `act` las respuestas, `done`, `resolve` → puntos / vida), `plan.ts` (orden de la fiesta, velocidad, equipo de cada juego), `engine.ts` (flujo puro: ruleta → explicación la primera vez de un largo → orden → juego → resultado → … → podio), `controller.ts` (anfitrión: reloj, diccionarios, `finishRoundToLost` al acabar), `room.ts` (broadcast `fiesta` / `fiesta_request` / `fiesta_action`, como BABEL), `useFiestaRoom.ts` (montado en `GamePage`; arranca la fiesta cuando la sala pasa a `game` tras la cuenta atrás), `store/useFiestaStore.ts`.
- Pantallas: `components/fiesta/` (`FiestaTv` tele, `FiestaPhone` móvil, `games.tsx` vista de cada juego, `FiestaPodium`, `FiestaRoomOptions` en la sala). Sustituyen a juego, lobby y final en `GamePage`. Estilos en `src/fiesta.scss` (solo lo nuevo; fichas, tableros, cintas, paneles, `player-row`, `round-timer`… son los de la app). Rosa (`--clr-lose`) = color del modo: el fallo se marca con tinta, no con rosa.
- Juegos (registro en `registry.ts`): cortos, 5 rondas: ¿EXISTE?, INTRUSA, DESORDEN, RELLENA, LA PALABRA CORRECTA (`games.ts`), SIN LA E (`games2.ts`) y SE DESTAPA (`games5.ts`); largos: LETRAS QUE BAILAN, PATATA CALIENTE (reloj de 2 min, cada fallo quema 3 s), PALABRA MÁS LARGA, TIC TAC, TRIPLE MENTIRA, COMPARTIR ES VIVIR, PESCA (`games2.ts`), MEMORIZA, EN ORDEN (`games3.ts`), EL AHORCADO (`games4.ts`, 10 fallos), ESCALERA, LEXIDLE y PAREJAS (`games5.ts`). Listas JUNTOS (bonus de equipo si se supera el reto; una fiesta no se pierde), TODOS CONTRA TODOS o MEZCLA. Registro en `registry.ts`. Los de escribir llevan en la ronda la lista de palabras válidas (`valid`, la saca el anfitrión de sus diccionarios) y guardan su estado propio en `play.x` (palabras de cada uno, último intento y por qué se rechazó, la patata, recargas…); `initState` y `onTick` (relojes dentro de un juego, p. ej. la patata) son opcionales. En el móvil se escribe con `components/fiesta/WordEntry` (el campo y el `KeyboardReserve` de la app; el teclado es el del sistema, así que SIN LA E rechaza la letra al escribirla).
- No guarda nada en BD ni tiene ranking (a propósito); migración `20261219120000_fiesta_mode` (acepta `'fiesta'` en `create_room_with_host`). Quien entra con la fiesta empezada juega al momento (`useJoinRoom` no marca `lateJoin` en salas FIESTA; el anfitrión lo añade con `addPlayers`). «OTRA FIESTA» en el podio crea sala nueva con el modo (`createNewRoomForRematch`, los móviles la siguen). El anfitrión guarda la fiesta en `sessionStorage` (`lexio-fiesta:<código>`) y sigue tras recargar. «Cómo jugar»: el onboarding de FIESTA (`atoms/ModeOnboarding`). Las reglas de cada juego (`fiesta.games.<id>.explain` en la tele, `.role` en el móvil) salen antes de cada juego, siempre, no solo la primera vez.
- Tests: `src/modes/fiesta/fiesta.test.ts` (generadores con el diccionario real, respuestas y fiestas enteras simuladas).

## «Cómo se juega» (onboarding a pantalla completa)
- `atoms/ModeOnboarding.tsx` (perezoso en `lazyScreens`): carrusel a pantalla completa de cada modo (`lexio`, `arcade`, `infinite`, `babel`, `daily`, `fiesta`). Móvil: progreso, SALTAR, la ilustración, el texto y los botones abajo (nunca se mueven: la nota del último paso tiene su hueco reservado); se desliza. Escritorio: ilustración a la izquierda, índice clicable y texto a la derecha; ← → y Esc.
- Ilustraciones en `atoms/onboarding/slides.tsx` con piezas reales (`parts.tsx`: fichas que se ajustan al ancho, palabras del tablero, chips, podio con oro, plata y bronce). Textos en `onboarding.<modo>.s<n>.{h,p,note}` (es y en). Títulos cortos (caben en una línea en el móvil) y poco número: se explica cómo se juega, no cómo puntuar al máximo. El primer paso de todos es «FORMA ANAGRAMAS»; los modos con ranking acaban en el podio.
- Visto: `utils/howtoSeen.ts` (`woses-howto-seen` en localStorage y, con cuenta, `user_metadata.howto_seen`, que se mezcla al iniciar sesión). Cada modo tiene versión (`HOWTO_VERSION`): si sus reglas cambian mucho, súbela y vuelve a salir una vez.
- Sale sola la primera vez que se entra en el menú de cada modo (`GameStart`) y, en una sala, al jugador que se une a un modo que no ha visto (`GameRoom`). La de LEXIO (el juego en general) nunca sale sola: su botón del selector de modos va destacado (amarillo, con una estrella, `howto-btn--new`) hasta que se ve una vez. El botón «CÓMO JUGAR A …» la abre siempre desde el paso 1. Estilos en `src/onboarding.scss` (también la ficha de reto). Diseño: lienzo «LEXIO · Cómo jugar».
- Ficha de reto (`MechanicsModal`): qué hace, cómo se reconoce y cuándo se destapa (`mechanicInfo.<reto>` en i18n; `constant/mechanics.tsx` solo guarda los ejemplos). Todos los retos menos la enredada se destapan a la vez, con el aviso de mitad de ronda.

## Sonidos
- Todos son sintéticos (estilo «caramelo»: marimba, campanillas, madera): `scripts/sounds/synth.cjs` los calcula y `node scripts/sounds/render.cjs [nombres]` escribe los mp3 mono en `src/assets/sounds/` (necesita `lame`). La tabla de archivos está en `render.cjs`. En `synth.cjs` las notas van como texto («C5») o en Hz; un número de nota MIDI se pasa con `mtof()`.
- `utils/sfx.ts`: `sfx("nombre", { volume, rate })` y `preloadSfx(...)`. Suenan solo con el sonido activado y nunca en los móviles de una sala (`isSoundOn`). Los sonidos de siempre (acierto, objetivo…) siguen con `playSound(audio)`.
- La música de inicio (LO-FI, `bg1` en `synth.cjs`, 80 BPM) va en bucle por Web Audio (`createLoop` en `utils/sound.ts`): sin el corte de `<audio loop>`.
- Música de partida (`hooks/useGameMusic.ts`, montado en `GamePage`): bajita en partida, cuenta atrás, lobby y pantallas de BABEL (no en FIESTA, inicio, sala ni final). Dos capas del mismo largo en paralelo (`createLayeredLoop`): `music-play` (base) y `music-lexio`, que entra con el MODO LEXIO (`setMusicBoost` desde `GameScreen`).
- Tablero completo: la fanfarria (`win`) suena al encontrar la última palabra (`playPerfect`), no al abrir el lobby; el lobby no la repite (`perfectJustPlayed`).
- Dónde suenan: palabra no válida / repetida (`useInputResponse`), tic suave de 10 a 4 s que crece y sube de tono y a los 3 s el final (`GameScreen`), racha y fin de era (arcade), un sonido por modo al elegirlo en el inicio (no al cambiar opciones), BABEL (subir, carta, monedas, comprar, élite, jefe: aparece, golpe, fase, derrotado; `useBabelFloor`, `controller`, `BabelFloorScore`), FIESTA (`modes/fiesta/useFiestaSounds.ts` según la fase; clics de la ruleta en el carrete de `FiestaTv`), alguien entra en la sala (`GameRoom`).

## Multijugador
- Estados de sala: `room → loading → game → lobby → … → lost`. El anfitrión genera tablero y decide fin de ronda; los jugadores reciben las letras por broadcast (`sendBoard`, reenvío cada 4 s) y envían palabras con `submit_word` (el servidor guarda las acertadas).
- Dos formas: con pantalla principal (el anfitrión no juega, muestra el tablero) o `hostPlays` ("todos en su dispositivo", requiere nombre de grupo con las mismas reglas que el del jugador, que es el nombre en el ranking).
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
- Animaciones: la app NO hace caso a «Reducir movimiento» (`prefers-reduced-motion`), a propósito: los efectos se ven siempre. No añadir reglas ni comprobaciones con esa media query.
- Trabajar en rama y fusionar a `main` solo cuando el usuario lo pida (push a `main` = despliegue).
- Probar en local guarda en la BD de producción: al probar finales de partida, interceptar las RPC de guardado (`insert_score_with_next_id`, `insert_daily_challenge_score`, `insert_run_score`) desde la consola. En dev se puede acceder al store con `await import('/src/store/useGameStore.ts')`.

## Problemas conocidos
- Al terminar el reto diario sale en consola "Maximum update depth exceeded" (ya existía antes del registro de modos; sin efecto visible). Pendiente de investigar.

## Hoja de ruta
Hecho: **Fase 1** (BABEL en solitario, diario como modo, selector de modo; rama `fase-1-babel`). **Fase 0** (registro de modos, `run_scores`, `rooms.game_mode`, control de versión al unirse; commit `c2397f8`, migración `20261130120000_game_modes` aplicada).

**BABEL** (roguelike de 10 pisos), decisiones tomadas:
- Cada piso acaba al llegar al objetivo; al superarlo se elige 1 de 3 cartas (al menos una ventaja y un pacto). En sala se vota 15 s; empate → anfitrión, o al azar si no vota.
- Tienda **después** de superar los pisos 5 y 9 (no los sustituye). Moneda: palabras por encima del objetivo, segundos sobrantes, pisos perfectos.
- Fallar un piso = fin, salvo objeto de vida extra.
- En sala todo compartido (cartas, monedas, tienda).
- Versión por dificultad (Estándar, Difícil, Experto) con la tabla desplazada. Sin "torre del día".
- Escalado base: piso 1 con 5–6 letras, 40 %, 75 s y sin retos → piso 9 con 8 letras, 60 %, 60 s y 3 retos. Piso 10 jefe con barra de vida y 3 fases (Silenciador, Apagón, Remolino, Ladrón, Niebla, Bufón, Eco).
- Puntuación: (letras + bonus de tiempo + pisos + jefe + monedas × 3) × multiplicador (×0,05 por piso + pactos); +10 % sin errores. Ranking por piso y después puntos, en `run_scores`.
- Fase 1 empieza por: el diario pasa a ser `gameMode = "daily"` en la app (con `gameDifficulty` = dificultad real del reto; en BD sigue `difficulty = 'daily'`, traducido en un único sitio), selector de modo en el inicio (Infinito / Reto diario / BABEL), y en el reto diario la etiqueta de arriba a la izquierda muestra las dos cosas: RETO DIARIO y la dificultad.
- Fases: 1 = BABEL en solitario; 2 = BABEL en salas (hecho sin migración: estado por broadcast del anfitrión, votación y capitán); 3 = modo RELÁMPAGO (rondas que acaban al llegar al objetivo, reloj global con segundos por palabra).

**CUENTAS Y CLANES** (rama `auth-cuentas`), decisiones tomadas:
- Nombres: 3–12 caracteres de `A-Z 0-9` y símbolos comunes `_-.,!?*#@&+$%~()` (sin tildes; `sanitizePlayerName` limpia al escribir), con al menos 3 letras o números. La unicidad compara `playerNameKey` (solo letras y números: PEPE = PE-PE = PEPE!). Jugadores y clanes comparten un único espacio de nombres (tabla `names`) porque el ranking mezcla jugadores y grupos.
- Invitado = como hasta ahora (nombre en el dispositivo, sin Supabase Auth). Puede jugar a todo, también en salas de clan, pero NO puede usar un nombre de cuenta ni de clan (el modal lo avisa y las RPC lo rechazan). Dos invitados pueden llamarse igual. En los rankings, las partidas en solitario con cuenta llevan ✓.
- Cuenta (Supabase Auth): usuario + contraseña (correo interno inventado `u_<aleatorio>@usuarios.lexio.invalid`, nunca se envía nada; *Confirm email* y *Secure email change* desactivados, contraseña mín. 8) o Google. **Sin correo** (no hay dominio ni SMTP; el SMTP de Supabase solo envía al equipo): nada de OTP ni de vincular correo. Con Google se elige usuario la primera vez. Desde el perfil se vincula Google (*Manual linking* activado), que es la única forma de recuperar una cuenta; aviso: «SI OLVIDAS LA CONTRASEÑA NO PODRÁS RECUPERAR LA CUENTA. VINCULA GOOGLE DESDE TU PERFIL». Nombre único y reservado; ✓ en el botón de usuario, el perfil y la lista de jugadores de las salas, y también en los rankings, en las partidas en solitario jugadas con cuenta (`user_id`; las de grupo llevan el chip de jugadores).
- Entrar: usuario + contraseña; una RPC da el correo interno del usuario (no es secreto) para `signInWithPassword`.
- Al crear cuenta en un dispositivo, ofrecer adjuntar las partidas de invitado de ese dispositivo (id local de dispositivo guardado con cada partida).
- Clanes: crear exige cuenta; pertenencia sin límite (tope solo a crear, ~10); invitación con código, enlace `?clan=` y QR; salas de clan abiertas a cualquiera; al acabar, «UNIRSE A <CLAN>» para los no miembros. Con `hostPlays`, el nombre del grupo pasa a ser un clan (o un nombre libre que no sea de cuenta ni de clan).
- Columnas nuevas opcionales `user_id` / `clan_id` en `rooms`, `run_scores`, `room_players`; RPC nuevas con `auth.uid()` y las viejas se mantienen (las viejas rechazan nombres de cuenta).
- Fases: 1 = cuentas y nombres únicos; 2 = clanes; 3 = ranking de clanes y estadísticas del perfil.
- Código (fase 1): migración `20261201120000_accounts.sql` (tablas `names` / `reserved_names` / `profiles`; `player_identity` y `assert_name_usable` dentro de las RPC de siempre, con las mismas firmas; variantes con `p_device_id`), `services/auth.ts`, `store/useAuthStore.ts` (estado `loading | guest | needsName | account`; el perfil se cachea en localStorage `lexio-profile` para abrir sin red), `atoms/AccessModal.tsx` (sustituye a `PlayerNameModal`), `hooks/usePlayerReady.ts`, `hooks/useNameStatus.ts`, `atoms/VerifiedBadge.tsx`, `utils/deviceId.ts`. La sesión se guarda en localStorage (`lexio-auth`) y se renueva sola: en la PWA no hay que volver a entrar.
- Código (fase 2, clanes): migración `20261202120000_clans.sql` (`clans`, `clan_members`, `clan_invites` con el código secreto sin lectura pública; `clan_id` en `rooms` / `run_scores`). Ser miembro exige cuenta (un invitado no tiene identidad en el servidor); los invitados juegan en salas de clan. La sala es del clan cuando el nombre de grupo es el de un clan del anfitrión: `create_room_with_host` / `insert_run_score` ponen `clan_id` solos (sin firmas nuevas). Jefe = `owner`; si se va, pasa al miembro más antiguo; sin miembros el clan se borra y su nombre queda libre. Límites: 10 clanes creados por cuenta, 50 miembros. Cliente: `services/clans.ts`, `store/useClanStore.ts`, `atoms/ClansModal.tsx` (lista / crear / unirse / ficha con QR y compartir), `atoms/ClanEmblem.tsx` (glifos de `BabelGlyph` + color), `atoms/ClanJoinPrompt.tsx` (final de sala: unirse sin código, `join_clan_from_room`), enlace `/?clan=CODIGO`, «MIS CLANES» en el perfil, clanes como opción en `GroupNameModal`.

- Salas a mitad de partida (migración `20261204120000_late_join`, variante de `join_room_as_player` con `p_late`): se puede entrar con la sala jugando o entre rondas (no en `lost`); quien entra a mitad de ronda espera en la sala (`lateJoin` en la sesión) y entra al acabar. Desde la ficha del clan, «JUGAR CON EL CLAN» crea la sala con el clan como grupo (`useClanStore.requestPlay` → `GameStart`). El jefe del clan cambia emblema y color (`update_clan`). Rankings: chip con cuántos jugaron (`rooms.player_count`, migración `20261203120000_player_count`; BABEL lo saca de `details.players`) y ✓ en partidas en solitario con cuenta.

Ideas aparcadas para el infinito: rampa más suave al principio (objetivo 35 → 45 %, sin retos antes del nivel 8, máximo +2 niveles por ronda hasta el 10) y presión sin techo a partir del 30 (objetivo hasta 70 %, más tiempo quitado, retos dobles).
