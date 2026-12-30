---
paths:
  - "src/modes/daily/**"
  - "src/hooks/useDailyChallenge.tsx"
  - "src/services/dailyChallenge.ts"
  - "src/types/DailyChallenge.ts"
  - "src/atoms/DailyChallengeInfo.tsx"
  - "scripts/generate-daily-boards.ts"
  - "supabase/migrations/20270113120000_daily_boards.sql"
---

# RETO DIARIO (`daily`, rehecho en diciembre de 2026)
**Uno al día** (pedido por el usuario; tres al día, descartado) por idioma, en español e inglés, de dificultad al azar entre ESTÁNDAR, DIFÍCIL y EXPERTO (nunca la misma tres días seguidos; FÁCIL no). Todos juegan **exactamente el mismo tablero**.

## El tablero (`src/modes/daily/board.ts`)
- Va entero en la base de datos (`DailyBoard`): palabra, palabras a encontrar (congeladas: cambiar un diccionario no toca los tableros hechos), dorada, retos y su ficha, letra falsa, el orden de las fichas en cada barajado (`turns`, uno cada 10 s), la ficha oscura en cada uno, letras de regalo y la lista de pistas. En el dispositivo **no se sortea nada**: si se añade algo al reto, tiene que ir en el tablero (o salir de una semilla suya).
- Lo pinta `useDailyRound` por el reloj de la ronda. Pistas a los 15 s y cada 10 s (`hintsDue`), por el reloj y no por cómo va el jugador: la primera de la lista cuya palabra falta. Ninguna enseña la letra oculta.
- Palabra dorada y sus dos pistas doradas, con los premios de INFINITO; tablero completo, +15 % (`dailyPerfectBonus`). Sin MODO LEXIO ni segundos ganados. Las letras con trampa se destapan a la mitad del tiempo.
- 12–24 palabras; 60–90 s según cuántas (`dailySeconds`). Retos: ESTÁNDAR 1, DIFÍCIL 1–2, EXPERTO 2. La palabra del día es siempre conocida (de la lista FÁCIL); en DIFÍCIL y EXPERTO, al menos 3 palabras que la dificultad de abajo no tiene.

## Hacer más tableros
- `npm run daily:boards -- [--days 400] [--from AAAA-MM-DD] [--lang es]` → `daily-boards/<idioma>-<primero>-<último>.sql`, para cargar en la base de datos (SQL Editor). Sin `--from`, sigue donde acaban los ya hechos. **Guardar esos archivos**: el generador los lee para no repetir la palabra del día (pedido por el usuario) ni parecerse a los 30 tableros anteriores; sin ellos no sabe cuáles hubo (están también en la tabla `daily_boards`). Hechos: #328–#727 (hasta el 26-1-2028). **Nunca al repositorio** (es público y llevan las palabras de los próximos días; `daily-boards/` está en `.gitignore`). Solo sustituye los días que no han llegado.
- Si se acaban, `get_daily_board` repite uno antiguo.

## Reglas de la partida
- **Solo puntúa la primera partida** de cada jugador (cuenta, clan, o invitado en ese dispositivo con ese nombre); las demás son de práctica. Desempata el segundo de la última palabra; en el ranking solo sale (ÚLT. PAL., con una nota debajo) en las filas empatadas a puntos: en todas parecía lo que habían tardado y no se entendía.
- Salir a mitad no sirve para ver el tablero: la ventana de salir solo ofrece RENDIRSE, y si se cierra o recarga la página, cuenta con lo que llevaba (`live.ts`, `lexio-daily-live`: va a la cola de puntuaciones al acabar su reloj o al empezar otra).
- Final: ¡TABLERO COMPLETO! o RETO TERMINADO (nunca «perdido»), con el puesto o que era de práctica. Las palabras, con el mismo aspecto que en INFINITO y BABEL (pedido por el usuario): fichas con sus puntos, la dorada en oro, y al tocarlas de dónde salen (`atoms/PlainWords`, `plainWordScores` en `domain/wordReasons.ts`; el premio lo lleva cada palabra en `bonus`). Suman el total salvo el extra de tablero completo, que va aparte. El lobby y el final de CLÁSICO, igual. En escritorio, las palabras al 60 % y el ranking al 40 % (pedido por el usuario).

## Base de datos (migración `20270113120000_daily_boards`)
- `daily_boards` (idioma + número; sin lectura pública), `get_daily_board(idioma)` (solo el de hoy; cambia a las 0:00 UTC), `insert_daily_board_score` (→ `{first, place, players}`), `get_daily_result`, `get_daily_board_ranking(número, idioma)`.
- Las puntuaciones siguen en `rooms` (`difficulty = 'daily'`), con `daily_first`: `true` puntúa, `false` práctica, `null` reto antiguo. `daily_challenges` y sus funciones quedan para las apps viejas: rankings aparte. Las puntuaciones en cola sin `board: true` son del reto antiguo.
- Aplicar la migración **y cargar los dos SQL de tableros** antes de desplegar: sin ellos no hay reto diario.
