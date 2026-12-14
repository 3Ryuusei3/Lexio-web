---
paths:
  - "src/modes/*.ts"
  - "src/modes/arcade/**"
  - "src/hooks/**"
  - "src/domain/**"
  - "src/constant/**"
  - "src/components/Game*.tsx"
  - "src/components/game/**"
  - "src/components/arcade/**"
  - "src/scripts/**"
---
# Reglas del juego (modo infinito) y registro de modos

## Infinito
- Dificultades: `kids` = FÁCIL, `easy` = Estándar, `medium` = Difícil, `hard` = Experto (cambian el diccionario; detalle en `words.md`). `daily` = reto diario.
- Puntos por letra (`POINTS_PER_LETTER`); objetivo de la ronda = 45 % de los puntos del nivel. No llegar = fin de la partida.
- Estrellas por % conseguido: 45 → +1 nivel, 70 → +2, 90 → +3, 100 (perfecta) → +5 y la ronda acaba al instante.
- Tiempo: empieza en 90 s; tras ronda no perfecta se quitan 0–3 s al azar según estrellas (nunca por debajo de 5 s); perfecta +1 s.
- Retos (letras): enredada `still` (niv. 6–22 de 0 a 100 %), oscura `dark` (10–26), falsa `fake` (14–30), oculta `hidden` (18–34), espejo `mirrored` (30–62), primera letra `first` (42–70). Las letras se muestran tal cual al quedar un % de tiempo (60 % en niv. 6 → 40 % en niv. 60). Barajado cada 10 s.
- Tablero: 12–24 palabras (el mismo máximo en todos los modos); nivel 1 exactamente 12, niveles 2–3 como mucho 14 (`boardWordCount`). Niveles 1–5: base de 5–6 letras sin letras raras y ≥70 % de palabras de Estándar; hasta el 15: ≤7 letras y ≤1 rara; niveles 1–10 y 11–30 exigen ciertas combinaciones de letras.
- Tras 3+ estrellas se resaltan las letras más usadas en el nivel siguiente.
- Reto diario: una sola ronda, palabra y retos fijados por el reto, ranking propio por número de reto.
- Ideas aparcadas: rampa más suave al principio (objetivo 35 → 45 %, sin retos antes del nivel 8, máximo +2 niveles por ronda hasta el 10) y presión sin techo a partir del 30 (objetivo hasta 70 %, más tiempo quitado, retos dobles).

## INFINITO (`arcade`, `src/modes/arcade/`)
- Antes del nivel 1, una bienvenida (`ArcadeIntro` en `ArcadeBetween.tsx`, piezas comunes en `components/ModeWelcome.tsx`, textos `arcade.welcome.*`): ficha del modo, «¡BIENVENIDO A INFINITO!» y qué son las eras, lo que trae la era 1 en tarjetas grandes y el nivel 1 en una fila (letras, objetivo, tiempo, retos si hay); botón EMPEZAR ERA 1; la dificultad bajo el título; en escritorio, dos cajas con el ancho y el alto del menú del modo (`WelcomePair`, 1,15 : 1, 38rem): a la izquierda la bienvenida con el botón, a la derecha lo que trae la era y el nivel 1 (la cabecera no cambia respecto al menú: logo pequeño, botón del jugador a la izquierda —en solitario vuelve al inicio y abre MI USUARIO; en sala no hace nada— y ¿falta algo? / pantalla completa / sonido a la derecha; sin atrás ni ficha del modo). En solitario, la flecha ‹ del menú en la esquina de la caja (vuelve al menú del modo sin confirmar: no se ha jugado nada); en sala no hay. EMPEZAR a todo el ancho como el del menú (`WelcomeActions`). En solitario la monta `GameLoading`; en sala, el botón de empezar del anfitrión pone `useArcadeStore.welcome` (va en el mensaje `arcade`) y todos la ven en `GameRoom` (los móviles esperan); EMPEZAR del anfitrión arranca la ronda y la quita; luego la cuenta atrás con ese mismo tablero (`keepWord`). La cuenta atrás no lleva reglas: las de cada era nueva salen en la pantalla de fin de la era anterior.
- Eras de 3 niveles; el 3.º es el umbral. Retos nuevos hasta el nivel 15; desde la era 6, «era infinita» (mezcla los retos).
- Reglas de era (`eraRules.ts`), iguales en solitario y en sala: eras 1–10 fijas (`FIXED_ERA_RULES`, ajustadas a mano con el editor de eras); desde la 11 se sortean (semilla de la partida o código de la sala), sin repetir la era anterior ni reglas que se anulen, y siempre con RELOJ VORAZ y CRISTAL (salvo en las eras acabadas en 3 o 7; `forcedBad`, cuentan en el número de reglas en contra). Desde la 10 no se ganan segundos, salvo los de una regla fija de la era (LARGUITAS en la 10). RED ya no existe (el efecto `safetyNet` queda siempre en falso). RETOS TERCOS: las letras se destapan con la mitad del tiempo habitual (`lateReveal`), no nunca.
- Vidas al acabar las eras 5, 15, 25… (máx. 1). Retos por nivel: 1 hasta el 7, 2 desde el 8, 3 en los niveles 13 y 15 (traen reto nuevo), 3 en la era infinita y 4 desde la era 9.
- Objetivo según cuántos juegan (`modes/groupGoal.ts`, también BABEL): solo −5, dos igual, tres +2, cuatro o más +5 (puntos de %). En sala se cuenta la lista de jugadores (y el anfitrión si juega), fija durante la ronda.

- Un nivel que se repite (vida gastada o RED) no puntúa (`zeroScore` en `run.ts`); en la tabla de la era no es columna, sale como nota debajo.
- Desglose de la ronda: LETRAS sin lo de MODO LEXIO / SÚPER LEXIO ni FICHA DE ORO, que van en filas propias (`RoundScore.lexio` / `gold`, partes de `letters`).
- Reto nuevo (primera vez en la partida): EMPEZAR abre antes su ficha (obligatoria) y su botón empieza el nivel (`usePendingNewChallenge`, en memoria por semilla + nivel). Solo cuenta como vista con ese botón (ENTENDIDO, ¡A JUGAR!): cerrarla con ✕ o abrir la ficha desde la lista de retos no la marca.
- Lo nuevo de una era (reglas que salen por primera vez en la partida, `newRulesAt`; en la era 1 ninguna): en «LA ERA N TRAE» llevan la etiqueta NUEVO y entran con rebote, un aro amarillo que destella tres veces y la etiqueta meneándose (`.arcade-reto.is-new`, igual que los retos nuevos; animaciones finitas). Reglas con explicación larga (`RULE_EXAMPLES` en `ArcadeParts.tsx`, de momento FICHA DE ORO): la fila es un botón con «?» que abre una ficha con un ejemplo con fichas en el idioma de juego y `arcade.rules.<id>.more`.
- Cada palabra acertada en MODO LEXIO o SÚPER LEXIO alarga su reloj 1 s (`LEXIO_WORD_MS` en `lexio.ts`; en sala los móviles lo ven por `arcade_round`). SÚPER LEXIO: además de sus 3 palabras empezadas, cada palabra acertada mientras dura da una letra de pista (`pickHint`, en `useArcadeRound`).
- Etiquetas ×2 / ×3 de las palabras (`.word__lexio-tag`): algo más pequeñas en móvil.
- CLÁSICO desde el menú del INFINITO: en escritorio es una pestaña más (SOLO · CREAR SALA · CLÁSICO) con lo que es (`ClassicModeInfo`, tres fichas) y el botón JUGAR CLÁSICO; ahí no salen CÓMO JUGAR ni UNIRSE, y el ranking de la derecha es el del CLÁSICO, solo totales, con las dificultades como pestañas (`TopScores.difficultyTabs`); dentro del CLÁSICO no hay botón para volver al nuevo (flecha atrás); en móvil, el botón CLÁSICO abre `ClassicModeModal`.
- HUD: la era como «ERA N» y dos chips con el número de reglas a favor / en contra (sin ∞). Pantallas de fin en móvil: modo · dificultad encima del diagrama (sin la etiqueta de la esquina).

## Registro de modos (`src/modes/`)
- `types.ts`: `GameModeDefinition` (startTime, `levelConfig(level, ctx)` → objetivo, revelado, probabilidad de cada reto, `BoardSpec`, barajado; `levelsToAdvance`, `secondsAfterRound`, `generatesMechanics`, `singleRound`, `endsOnGoal`, `ranking: rooms | daily | run_scores`, `modifiers`).
- `infinite.ts`, `daily.ts`, `babel/`, `fiesta/`, `arcade/`; `index.ts`: `getMode`, `resolveMode`, `dbDifficulty`, `useActiveMode`, `useLevelConfig`, `SUPPORTED_MODES`.
- El diario es `gameMode = "daily"` con `gameDifficulty` = dificultad del reto. En BD se guarda como `difficulty = 'daily'`: la traducción está solo en `dbDifficulty`. Arriba a la izquierda muestra RETO DIARIO y la dificultad.
- Para añadir un modo: archivo en `modes/`, registrarlo en `MODES`, añadirlo a `VALID_GAME_MODES` del store y al `check` de `run_scores.mode` / `create_room_with_host` en una migración nueva.

## Teclado entre rondas (escritorio)
- `hooks/useLobbyKeys` (montado en `GamePage`, solo escritorio y entre rondas: INFINITO, CLÁSICO, BABEL): Intro pulsa el botón principal de la pantalla y ← → van atrás y adelante. Pulsa los botones que hay en pantalla: el principal es un `.babel-climb-btn` (o la confirmación de carta / tienda, o un `[data-key-next]`), las flechas `.babel-nav-arrow--back/--fwd` y `.arcade-actions__back`. Nada si se escribe, hay una ventana abierta o es móvil. En «cómo se juega», Intro también avanza.

## Pendiente
- Modo RELÁMPAGO (rondas que acaban al llegar al objetivo, reloj global con segundos por palabra).
- Letra de regalo (TODOS los modos, también salas y reto diario): cada ronda empieza con una letra del tablero ya puesta en 4 palabras (`utils/giftHints.ts`, `useGiftHints` en `HostGameView` / `PlayerGameView`, se suma a las pistas del INFINITO, p. ej. las de la era 1). Elegida con semilla de las palabras (igual en todos los dispositivos): la letra que está en más palabras, nunca la oculta, la oscura, la falsa ni la de RELÁMPAGO (ni otra igual a ellas).
- `useFitScreen` vigila también lo que rodea la caja (el logo entra creciendo): si no, la caja de las pantallas entre niveles quedaba medida sin logo y se salía de la pantalla un segundo.
