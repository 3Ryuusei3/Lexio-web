# LEXIO (repo lexio-web, antes WOSes)

Juego web de anagramas en español (y en inglés): con las letras de una palabra desordenada se buscan palabras de 4–9 letras antes de que acabe el tiempo. Solo o en salas. PWA. Web: https://lexio-game.vercel.app, publicada en Vercel desde `main` (push a `main` = despliegue). Las claves de localStorage `woses-*` se mantienen a propósito (cambiarlas borra los datos de los jugadores).

## Detalle por tema (`.claude/rules/`, se carga solo al tocar esos archivos)
`infinite.md` (reglas del infinito, registro de modos, teclado entre rondas) · `words.md` (dificultades FÁCIL/ESTÁNDAR/DIFÍCIL/EXPERTO, diccionarios, peticiones de palabras) · `babel.md` · `fiesta.md` · `onboarding.md` («cómo se juega», ficha de reto) · `sounds.md` · `multiplayer.md` (salas y tablas de la BD) · `accounts.md` (cuentas, nombres, clanes, roles y panel de admin) · `history.md` (historial de partidas, autoguardado, tamaño de la BD). Si cambias algo de esos temas, actualiza su archivo, no este.

## Comandos
- `npm run dev`: Vite contra la **Supabase de producción** (`.env`).
- `npm test`: Vitest. `src/test/setup.ts` pone WebSocket y `localStorage` de mentira (Node 20). Los tests que recorren el diccionario entero llevan más tiempo de espera (`SLOW_TEST_MS`).
- `npm run lint`: 0 errores (los avisos de `react-refresh` y 4 de dependencias de hooks son a propósito); no añadir errores.
- `npm run check`: lint + tests + build. Lo mismo corre en GitHub Actions (`.github/workflows/ci.yml`) en cada push; Vercel despliega igualmente, así que mirar que esté en verde.
- `npm run build`: `tsc -b` + Vite.
- Supabase CLI enlazada (`siwwouwbxbgawocekujt`): `supabase migration list`, `supabase db push --dry-run`, `supabase db push`. En Node, supabase-js necesita `fetch` contra REST.

## Stack y estructura
React 18 + TS + Vite, zustand, react-router (una ruta), i18next (`src/i18n/locales/{es,en}.json`; el inglés se carga bajo demanda y el idioma se elige en «MI USUARIO», ver `accounts.md`). Dos idiomas: el de la **interfaz** (`i18n.language`, textos y formato de números) y el de **juego** (`src/i18n/playLanguage.ts`: diccionario, letras, puntos, rankings, puntuaciones y peticiones; el de la sala si estás en la de otro); para lógica de juego usar siempre `usePlayLanguage` / `getPlayLanguage`, Supabase (Postgres + RPC + Realtime, Auth para cuentas), SCSS.
- `components/GamePage.tsx` elige la pantalla según `mode` del store (`start | room | loading | game | lobby | lost`). Ojo: `mode` = **pantalla**; el **modo de juego** es `gameMode` (`infinite`, `daily`, `babel`, `fiesta`, `arcade`…, registro en `src/modes/`).
- `components/` pantallas, `atoms/` piezas de UI, `hooks/`, `modes/`, `domain/`, `services/` (RPC; `rankingCache.ts` stale-while-revalidate), `realtime/`, `store/useGameStore.ts` (persistido en `woses-game-storage`, v2), `constant/`, `data/` (diccionarios `kids`/`easy`/`medium`/`hard` = Fácil/Estándar/Difícil/Experto en ES y `en-kids`/`en-easy`/`en-medium`/`en-hard` en EN, de 4–9 letras; las inglesas generadas con `src/scripts/englishWordsCollect.py` + `generateEnglishWords.cjs` desde SCOWL y wordfreq, FÁCIL con `generateKidsWords.py`; aviso de licencia en `data/en-LICENSE.txt`; las listas en bruto de las que salieron, en `src/scripts/source/`, fuera de la app), `src/scripts/*.cjs` generadores, `scripts/` (sonidos, simulaciones), `supabase/migrations/`.

## Reglas que valen siempre
- Textos de la UI en español y en MAYÚSCULAS, siempre en los dos JSON de i18n. Comentarios del código en inglés.
- Commits: una línea en inglés, descriptiva. No hacer commit ni push hasta que el usuario lo pida; trabajar en rama y fusionar a `main` solo cuando lo pida.
- **Migraciones siempre aditivas**: nunca cambiar firmas existentes; añadir una variante (más parámetros) y mantener la vieja (hay apps antiguas en caché). Cliente: llamar a la nueva y, si responde `PGRST202`, reintentar con la vieja (ver `services/multiplayer.ts`). RLS: escritura solo por RPC `security definer` con `set search_path = ''`.
- Probar en local guarda en la BD de producción: al probar finales de partida, interceptar desde la consola `insert_score_with_next_id`, `insert_daily_challenge_score`, `insert_run_score`. En dev, el store: `await import('/src/store/useGameStore.ts')`.
- Animaciones: NO hacer caso a `prefers-reduced-motion` (a propósito); no añadir esa media query.
- Cajas con borde de tinta redondeado que se animan: `background-clip: padding-box` (si no, Safari pinta «cruces» en las esquinas); la lista está al principio de `index.scss`, añadir ahí las nuevas. En botones con borde no usar animaciones infinitas con `scale`.

- **Botones inferiores** (el que termina una pantalla o un formulario: EMPEZAR, LISTO, SUBIR, CREAR CUENTA…): en móvil, en la barra de abajo (`.screen-actions`), **a todo el ancho y con la misma altura** que los demás botones de esa barra; nunca estrechos ni centrados al ancho del texto. En escritorio, a todo el ancho de su caja, al pie (`margin-top: auto`). Varios botones en una fila: partes iguales, sin huecos.

- **Batería en móvil**: el fondo de puntos se mueve salvo que el jugador elija QUIETO en «MI USUARIO» › AJUSTES (`utils/backgroundMotion.ts`, `html.still-bg`, solo en el dispositivo). Las dos capas del fondo (`body::before` / `::after`) se paran, se mueven y vuelven a empezar siempre juntas: desfasadas se ven como puntos dobles (por eso, en MODO LEXIO la de arriba cambia a `bg-drift-b`, para que al acabar las dos reinicien a la vez). Animaciones infinitas nuevas: solo `transform` / `opacity` (salvo las de las cartas de BABEL, que van sin capa propia a propósito por iOS). Contadores de segundos con `useSecondTicks`, no con `setInterval` rápidos. `public/sw.js` (PWA offline): al instalarse descarga todo el build (la lista de `/assets/` y el id del build los mete `precacheServiceWorker` en `vite.config.ts`; en un despliegue nuevo solo baja lo que cambia y borra lo viejo) y la página y los iconos; la página va primero a la red (3,5 s máximo) y si no hay, la guardada; la API nunca pasa por él. `vercel.json`: `/assets/` con caché de un año (`immutable`) y fuera de la reescritura a `/` (un archivo que ya no existe da 404). Los rankings no se vuelven a pedir si se pidieron hace poco y no ha llegado ninguna puntuación (`rankingCache.ts`).

- **Sin conexión**: `utils/online.ts` (`useOnline`, `isNetworkError`). Las puntuaciones que no llegan por falta de red (CLÁSICO, INFINITO/BABEL, reto diario) se guardan en `woses-pending-scores` (`services/pendingScores.ts`) y `services/scoreUpload.ts` las sube al arrancar, al volver la red o la app (las que el servidor rechaza se tiran; las de `run_scores` llevan `details.playedAt`, porque su fecha es la de llegada). Sin red: aviso SIN CONEXIÓN en inicio y final (`atoms/OfflineBadge`), sin salas (crear ni unirse), sin FIESTA ni reto diario no cargado (NECESITA CONEXIÓN), y GUARDAR Y SALIR avisa de que no puede.

## Errores en producción
- `utils/errorReporting.ts` (instalado en `main.tsx`, solo en producción): errores sin capturar y promesas rechazadas van a `client_errors` con la RPC `log_client_error` (migración `20261230120000_client_errors`; mismo error del mismo dispositivo en un día = `count + 1`, tope de filas al día, se guarda un mes). Leer desde el SQL Editor: `select created_at, kind, count, message, url, build from public.client_errors order by created_at desc limit 100;`. `build` = commit de Vercel (`__BUILD_ID__`, `vite.config.ts`).
- `atoms/ErrorBoundary.tsx` envuelve la app: una pantalla que revienta muestra «ALGO HA FALLADO» y VOLVER AL INICIO. Si falta un archivo de una pantalla perezosa tras un despliegue (`vite:preloadError`), recarga una vez.
- Código que solo usa un modo, cargado solo en ese modo: FIESTA en sala carga `modes/fiesta/controller` (motor y juegos) con `import()`; la sala de espera usa `modes/fiesta/catalog.ts` (un test comprueba que coincide con `registry.ts`).

## Problemas conocidos
- Antes, al terminar el reto diario salía en consola "Maximum update depth exceeded" (sin efecto visible). En diciembre de 2026 no se reprodujo (rindiéndose, con el tiempo agotado, con puntos y con la fila propia en el ranking). Si vuelve, apuntar en qué caso.

## Ideas
- `IDEAS.md`: lo aparcado o sin decidir (teclado propio en móvil, definiciones propias, inicio para nuevos, propuestas de modos).
