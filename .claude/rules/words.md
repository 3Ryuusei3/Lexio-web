---
paths:
  - "src/data/**"
  - "src/scripts/**"
  - "src/hooks/useLanguageWords.tsx"
  - "src/atoms/DifficultySelector.tsx"
  - "src/atoms/DifficultyTag.tsx"
  - "src/services/wordRequests.ts"
---
# Dificultades y diccionarios

## Dificultades (en todos los modos con dificultad)
- `kids` = FÁCIL (verde de la app, `--clr-still`), `easy` = ESTÁNDAR, `medium` = DIFÍCIL, `hard` = EXPERTO. Solo cambian el diccionario; las reglas de cada modo son las de Estándar en FÁCIL.
- FÁCIL está en CLÁSICO (`infinite`), INFINITO (`arcade`) y BABEL (`floors.ts`: misma tabla que Estándar). No en el reto diario (`daily.md`: easy/medium/hard, la del reto) ni en FIESTA (siempre `easy`; ¿EXISTE?, `hard`).
- Las primeras rondas (calentamiento) siempre se apoyan en Estándar (`easyWords` de `useLanguageWords`), también en FÁCIL.
- Selector (`atoms/DifficultySelector.tsx`, `difficulty-selector--four`): 4 tarjetas en una fila en escritorio (2 + 2 en móvil o en paneles estrechos); la elegida lleva el aro crema pegado (`outline-offset` pequeño) y se inclina −1°. Pestañas de ranking por dificultad en `TopScores` y en el móvil de `GameStart`; `rankingCache` precarga las cuatro. Toque de madera al cambiar (`DIFFICULTY_RATE`, FÁCIL el más grave).
- BD: `run_scores.difficulty` admite `kids` y `stats_for()` la cuenta (migración `20261229120000_kids_difficulty`); `rooms.difficulty` no tiene check.

## Diccionarios (`src/data/`)
- `kids` / `easy` / `medium` / `hard` (ES) y `en-*` (EN), palabras de 4–9 letras sin tildes (la ñ sí). Cargados bajo demanda (`data/wordLists.ts`). El orden del archivo no importa: lo nuevo se añade al final.
- Palabras vistas hace poco (`utils/recentWords.ts`): una sola lista para **todos los modos** (pedido por el usuario: lo jugado en BABEL no sale luego en INFINITO). La leen `pickBoard` (si ningún tablero está fresco, el menos visto), el Cartógrafo de BABEL y FIESTA; la escriben todos al empezar cada tablero, también el reto diario y los móviles de una sala. Un modo nuevo: `rememberBoard` al empezar la ronda.
- Tablero (`BoardSpec.wordCount`, `utils/pickBoard.ts`): todos los modos 12–24 palabras (`BOARD_WORDS` en `modes/infinite.ts`); CLÁSICO e INFINITO: el nivel 1 exactamente 12 y los niveles 2–3 como mucho 14 (`boardWordCount` en `modes/infinite.ts`, para que los primeros animen); BABEL por piso (`floorWordCount` en `babel/floors.ts`): piso 1 exactamente 12, pisos 2–7 12–24 (el 2, con al menos la mitad de las letras de la palabra en A, S o E, `strict.easyLetters`), 8+ 14–24; se calcula en vivo con el diccionario de la dificultad. Muchas palabras comunes (dinero, camisa…) no están en ningún diccionario porque ningún tablero las cabía cuando se filtró el diccionario completo (`words1.json`). **Nunca cambiar las reglas del tablero ni el motor** en una tarea de palabras: solo la lista que se pide.
- FÁCIL lo genera `src/scripts/generateKidsWords.py` (wordfreq, con el venv de `node_modules/.cache/wf-venv`): palabras de Estándar con Zipf ≥ 3 (ES; 3,5 EN), sus plurales / femeninos, todas las formas de los tiempos de todos los días de sus verbos, también con cambio de raíz (cuento, pienso, pido, durmió, huyo; `STEM_CHANGES`, falsos en `NOT_FORMS`; palabras correctas pero raras para FÁCIL en `NOT_KIDS_ES`: bato, tamaña), y las de vosotros (vivís, coméis; sin -se ni -re), una lista a mano (`COMMON_ES`: palabras comunes, verbos conocidos que no llegan al Zipf —calar, tachar, pirar…— e irregulares sueltos —fuisteis, vendré—) y `BOARD_EXTRA_ES`: ~1.150 palabras comunes que no están en ningún otro diccionario y que solo los tableros de FÁCIL juegan (no añadirlas en bloque a Estándar; las ~150 que sí se podían formar en sus tableros y se rechazaban —veneno, cuchara, actuen— se añadieron en diciembre de 2026, con las peticiones 231–245, midiendo antes los tableros). Fuera solo palabrotas (`BLOCK`); dobles sentidos, nombres comunes, cerveza, etc. se quedan. Al tocar Estándar, volver a generarlo.
- Votos de palabras: Woting (`../voting-app`). Ambos fáciles → Estándar; fácil + difícil → Difícil; ambos difíciles → Experto.

## Peticiones de los jugadores (`requests`, `type = 'word'`)
- La ventana (`atoms/WordFeedbackModal`) no se cierra al enviar (pedido por el usuario): el campo se vacía sin perder el foco (nunca `disabled`, cierra el teclado), la palabra pasa a la lista de recibidas («¡RECIBIDA! LA REVISAREMOS» y «✓ AÑADIR: PATATA»; «ENVIADAS: 2» con «+ PATATA» no se entendía, diciembre de 2026) y la que falla vuelve al campo. La cierra el jugador.
- `action = add`: a su dificultad y a las más difíciles (y a FÁCIL si es muy conocida). `remove` de Estándar → sale de Estándar y FÁCIL, queda en Difícil y Experto; `remove` de Difícil → solo Experto (si no está en Experto, fuera). No se aplican nombres propios, palabras inexistentes, formas con pronombre pegado (irte) ni comentarios.
- También desde «MI USUARIO» › ADMIN › PALABRAS (ver `accounts.md`): COPIAR da la lista en JSON y HECHA / MARCAR TODAS HECHAS las marca (`admin_set_requests`).
- La tabla no se lee con la clave anónima (RLS): el usuario la exporta desde el SQL Editor (`select json_agg(r order by r.created_at) from public.requests r where r.type = 'word';`, una fila → CSV) o se leen con la CLI enlazada, solo lectura (`npx supabase@latest db query --linked --read-only "…" --output json`) y, aplicadas, las marca: `update public.requests set state = 'done', status = 'done', updated_at = now() where type = 'word' and id <= N;`.
