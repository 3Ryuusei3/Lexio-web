---
paths:
  - "scripts/sounds/**"
  - "src/assets/sounds/**"
  - "src/utils/sfx.ts"
  - "src/utils/sound.ts"
  - "src/hooks/useGameMusic.ts"
  - "src/hooks/useTallySound.ts"
  - "src/hooks/useBackgroundAudio.tsx"
  - "src/modes/**/use*Sound*.ts"
  - "src/atoms/GameSound.tsx"
---
# Sonidos
- Todos son sintéticos (estilo «caramelo»: marimba, campanillas, madera): `scripts/sounds/synth.cjs` los calcula y `node scripts/sounds/render.cjs [nombres]` escribe los mp3 mono en `src/assets/sounds/` (necesita `lame`). La tabla de archivos está en `render.cjs`. En `synth.cjs` las notas van como texto («C5») o en Hz; un número de nota MIDI se pasa con `mtof()`.
- `utils/sfx.ts`: `sfx("nombre", { volume, rate })` y `preloadSfx(...)`. Suenan solo con el sonido activado y nunca en los móviles de una sala (`isSoundOn`). Los sonidos de siempre (acierto, objetivo…) siguen con `playSound(audio)`.
- La música de inicio (LO-FI, `bg1` en `synth.cjs`, 80 BPM) va en bucle por Web Audio (`createLoop` en `utils/sound.ts`): sin el corte de `<audio loop>`.
- Música de partida (`hooks/useGameMusic.ts`, montado en `GamePage`): bajita en partida, cuenta atrás, lobby y pantallas de BABEL (no en FIESTA, inicio, sala ni final). Dos capas del mismo largo en paralelo (`createLayeredLoop`): `music-play` (base) y `music-lexio`, que entra con el MODO LEXIO (`setMusicBoost` desde `GameScreen`).
- Puntos de la ronda (INFINITO arcade `ArcadeRoundScore`, BABEL `BabelFloorScore`): un tic por línea, cada uno más agudo y algo más fuerte, y otro al total (`hooks/useTallySound.ts`). Suena solo la primera vez que se ve el desglose de esa ronda (al volver, en silencio) y la primera línea espera a que pase la fanfarria (`afterFanfare` / `msUntilQuiet`; el lobby avisa con `noteWin`).
- Tablero completo: la fanfarria (`win`) suena al encontrar la última palabra (`playPerfect`), no al abrir el lobby; el lobby no la repite (`perfectJustPlayed`).
- Dónde suenan: palabra no válida / repetida (`useInputResponse`), tic suave de 10 a 4 s que crece y sube de tono y a los 3 s el final (`GameScreen`), racha y fin de era (arcade), un sonido por modo al elegirlo en el inicio, un toque de madera al cambiar de dificultad (más agudo cuanto más difícil) y en «Cómo jugar» uno al abrirlo (no si se ofrece solo), uno pequeño por paso y otro al acabar con ¡A JUGAR! (saltar no suena), BABEL (subir, carta, monedas, comprar, élite, jefe: aparece, golpe, fase, derrotado; `useBabelFloor`, `controller`, `BabelFloorScore`), FIESTA (`modes/fiesta/useFiestaSounds.ts` según la fase; clics de la ruleta en el carrete de `FiestaTv`), alguien entra en la sala (`GameRoom`).
