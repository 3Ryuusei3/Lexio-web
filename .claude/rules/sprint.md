---
paths:
  - "src/modes/sprint/**"
  - "src/components/sprint/**"
  - "src/store/useSprintStore.ts"
  - "src/atoms/SprintKindPicker.tsx"
  - "src/sprint.scss"
---
# SPRINT (`sprint`, el azul de ESTÁNDAR, `--clr-sprint` = `--clr-win`, diciembre de 2026)
Modo rápido, solo y en sala. Motor, store, sincronización y pantallas propias (como FIESTA): no pasa por `GameScreen`; reutiliza sus piezas (`WordList`, `SelectedWord`, `RoundTimer`, `WordInput`, `ScreenSign`).

## Reglas (elegidas por el usuario; los números son para ajustar jugando: `engine.ts`)
- 2 min 30 s para toda la partida (`SPRINT_MS`); el reloj solo corre con un tablero delante.
- Al encontrar las palabras que pide el nivel **salta solo**: 5 (niveles 1–3), 6 (4–5), 7 (6–7), 8 (desde el 8); vale cualquiera del tablero. El tablero crece con el nivel (`sprintBoardSpec`).
- Respiro de 5 s (`BREATHER_MS`; eran 3, el usuario pidió uno más dos veces) con el reloj parado: lo que pide el siguiente (sin puntos ni bonus: al usuario no le gustaban). El campo de texto se vacía al superar el nivel y otra vez al empezar el siguiente. Si pide más, la tarjeta sale con el número de antes y a los 0,85 s salta al nuevo (`MORE_AT_MS`): borde, número y etiqueta en amarillo, «¡1 PALABRA MÁS!», una casilla amarilla más y el sonido `speedUp`. Está hecho con las piezas del juego (pedido por el usuario): `BabelPanel` oscuro con su etiqueta para el siguiente nivel, la ficha del cartel y casillas como las del tablero; «¡NIVEL N SUPERADO!» es el cartel de la caja. Las letras nuevas no se ven hasta que el reloj vuelve a correr.
- **Letra dorada** (una por tablero, marcada ×2 en su ficha): las palabras que la llevan valen el doble; ni segundos ni más pistas que las demás. Sustituye a las palabras doradas (pedido por el usuario: en tan poco tiempo costaban). La elige `goldenLetterOf`: está en entre un cuarto y la mitad de las palabras y, si se puede, en una sola ficha. En la lista solo se marcan las ya encontradas.
- Pistas (`hintFactor`; subidas tres veces por el usuario): letras de regalo al empezar el tablero, el cuádruple de las de siempre en el nivel 1 y 0,25 menos en cada nivel hasta el 9; desde ahí, siempre el doble. Primero una por palabra y luego una segunda, nunca más (`giftOf`). Además, otra letra con cada acierto, menos el que supera el nivel (pedido por el usuario; en COOPERATIVO la elige el anfitrión y el móvil la enseña cuando llega: `phoneWord`), y otra cada rato sin acertar: cada 2,4 s en los niveles 1–7, 2,7 s en el 8 y 3 s desde el 9 (`idleHintMs`, sobre los 6 s de `IDLE_HINT_MS`).
- Bonus: superar el nivel N suma N×10 % de los puntos de sus palabras. Las del último tablero sin acabar puntúan sin bonus.
- Fuera a propósito: combo, dobles del final, retos de letras y GUARDAR Y SALIR.
- Un ranking por dificultad e idioma, **por puntos** (`get_run_top_scores_by_score`), con el nivel al lado. Récord propio en el dispositivo (`lexio-sprint-best`).

## Salas (`room.ts`, `useSprint.ts`, `controller.ts`)
- El anfitrión elige VERSUS o COOPERATIVO al crear la sala y puede cambiarlo en la sala de espera (`SprintKindPicker`, recordado en `lexio-sprint-room`); los móviles lo ven.
- COOPERATIVO: mismo tablero y reloj, el del anfitrión; las palabras que pide crecen con los jugadores (`wordsNeeded(level, players)`); va al ranking con el nombre del grupo.
- COOPERATIVO con mala red (`phone.ts`, `room.ts`): el móvil va por delante del anfitrión con las mismas reglas. Su palabra cuenta en su pantalla al momento y se reenvía cada 0,8 s hasta que el anfitrión la tiene (`pending`, `settle`); el nivel siguiente empieza solo a su hora aunque no llegue nada (antes el segundo jugador se quedaba pillado en el respiro); las pistas y el final los dice el anfitrión. El reloj del anfitrión se calcula con el mensaje más rápido de los últimos (`hostClock`), no con cada uno: antes saltaba. Las letras se barajan con semilla (`tilesOf`): mismo orden en todas las pantallas. Se reenvía cada 1,5 s y al recuperar la conexión.
- VERSUS: los mismos tableros en el mismo orden, **cada uno a su ritmo con su reloj**; clasificación en directo; quien acaba mira el directo (`SprintStandings`); podio al acabar todos (o irse). No va al ranking.
- Con pantalla principal, en VERSUS enseña el directo.
- Llegar tarde (`admitLate`, sin `lateJoin`): en COOPERATIVO se entra al momento; en VERSUS solo en los primeros 30 s (`LATE_MS`), después se mira y se juega la siguiente.
- Mensajes: `sprint` (la partida, del anfitrión; tiempos como «hace cuánto»), `sprint_request`, `sprint_action`. En la sala de espera los tableros no se mandan. La recarga sigue la partida, también en el móvil de VERSUS, con su reloj corriendo (`sessionStorage`, `lexio-sprint:<código>`).

## Base de datos
- Migración `20270111120000_sprint_mode`: `sprint` en `run_scores` y `games`, `create_room_with_host`, `start_game` y `archive_room`; nueva `save_sprint_result(p_code, p_kind, p_scores, p_rounds, p_duration_ms)` (VERSUS crea la partida con puestos, duración y hora de inicio; COOPERATIVO añade los jugadores, sin puesto, a la que creó la puntuación; las dos, los niveles jugados). Una sala sin resultado (el anfitrión se fue) queda como abandonada y sin puestos. Sin la migración no se pueden crear salas ni guardar puntuaciones de SPRINT: aplicada en producción el 22-12-2026.
- **Qué se guarda de cada nivel** (`games.data.rounds`, un elemento por nivel; ver `history.md`). Solo: el grabador de siempre (`f`, `t`, `x`, `r`, `h`, `e`, `d` = reloj que quedaba al empezar el nivel, `p`) más `g` = palabras que pedía el nivel (`n` es el tablero entero). Salas (`modes/sprint/history.ts`): `{w, n, g, p, ts, x}` por asiento (palabras, cuándo, lo que probaron y no estaba, máx. 10 por jugador y nivel) y, en COOPERATIVO, `e` / `s` (lo que duró y los puntos del grupo) o, en VERSUS, `es` / `ps` por asiento (solo quien llegó a ese nivel). Quien lleva el carril apunta sus niveles (`logs` del store; en solitario también, bajo el 0, solo para la pantalla final): el anfitrión en COOPERATIVO (los móviles le mandan también los fallos, `miss`); en VERSUS cada uno los suyos, y los manda enteros al anfitrión al acabar cada nivel (`log`), así que de quien se va a mitad queda lo jugado. `games.data.sprint` = `{kind, levels}` (nivel de cada asiento). `run_scores.details`: `levels` (palabras, puntos y bonus de cada nivel), `bonus` y `left` (ms de reloj al acabar: más de 0 = se rindió).
- `rounds` de la sala (la tabla) lleva una palabra que no se juega: los tableros van entre los dispositivos. `admin.word_rounds` no incluye SPRINT (el nivel acaba antes que el tablero: lo no encontrado no dice nada).
- Historial: COOPERATIVO enseña los puntos del grupo (como BABEL); VERSUS, los propios y el puesto.

## Pantallas
- Cartel en el borde de la caja (`FindSign`): «ENCUENTRA X PALABRAS», las que **quedan**; el número va en una ficha que salta con cada acierto (amarilla en la última) y al acabar dice «¡NIVEL N SUPERADO!». Sustituye a la fila de puntitos.
- Las palabras del tablero, a la derecha de su casilla, como en los demás modos (no centrarlas).
- Final en solitario y COOPERATIVO, dos pantallas como INFINITO (`SprintEnd`, `SprintLevels.tsx`): primero los puntos nivel a nivel (palabras, puntos, bonus, total); luego puntos, nivel, palabras y récord (sin BONUS, pedido por el usuario), la lista de niveles (el último arriba; cada uno abre sus palabras) y el ranking; en móvil, en tres pestañas: RESUMEN (y lo que sumó cada uno), NIVELES y RANKING. En móvil las palabras salen en la ventana del historial (`atoms/BoardModal`: `BoardModal` y `WordsBoard`); en ordenador, en la misma caja de la izquierda, con el ranking al lado (`SprintLevelWords`, pedido por el usuario; ni ventana ni pantalla completa): VOLVER arriba, los niveles anterior y siguiente abajo, y las flechas y Esc del teclado. En COOPERATIVO los móviles reciben los `logs` con la partida acabada. VERSUS: podio, sin niveles.
- Móvil: jugando, la caja tiene la altura que deja el teclado (`kb-reserve`); el respiro tiene que caber en ella (medir en 375×553) o el campo se mueve.
- Ranking del final en ordenador (también el de INFINITO): las filas se reparten el alto de la caja, hasta 2,75 rem; las diez caben, y si no se deslizan dentro (`index.scss`, `.sprint-end__ranking`).
- `WordList` con `names={false}` en VERSUS (tablero propio: puntos en vez de nombres).
- «Crear sala» es el menú más lleno: en 375×667 cabe justo (final de `sprint.scss`); al añadir algo, medir.
