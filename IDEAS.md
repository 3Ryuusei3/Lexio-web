# Ideas aparcadas

Cosas que queremos hacer más adelante o que están sin decidir. No son tareas en curso.

## Móvil: todo más grande y teclado propio
- Que el tablero (fichas y palabras) se pueda ver más grande en el móvil.
- **Teclado propio: probado en diciembre de 2026, aparcado** (rama `teclado-propio`, sin fusionar). Hecho: `atoms/LexioKeyboard.tsx` (3 filas al estilo Wordle, teclas de 60 px, ⌫ al final de la 2.ª fila, ENVIAR de dos teclas al final de la 3.ª, la letra entra al tocar, cada toque va a la tecla más cercana), `domain/keyboardLetters.ts` (se encienden solo las letras del tablero, nunca más de lo que enseña la pantalla: con retos sin destapar, todas; la misma regla filtra el teclado físico en solitario), ajuste TECLADO: LEXIO / DEL MÓVIL en MI USUARIO (`utils/ownKeyboard.ts`), solo en solitario. Gana unos 135 px en iPhone (Safari). Por qué se aparcó: escribiendo rápido no se siente como el del sistema y cansa los dedos (una web no puede agrandar sin verse la zona de la letra que viene, ni vibrar en iOS). Lo que no funcionó: copiar las medidas exactas del iPhone (teclas de 42 px, muy finas), ENVIAR a todo el ancho o en la barra espaciadora (doble toque = terminar ronda), letra al levantar el dedo (se pierden letras: el móvil cancela toques al escribir rápido), las teclas que se apagan al gastar su letra (desconcierta), el truco del interruptor oculto para vibrar en iOS.
- Investigado: la barra ↑ ↓ ✓ del teclado de iPhone no se puede quitar desde una web ni desde la PWA (solo en una app nativa: Capacitor `setAccessoryBarVisible`); en Safari tampoco se puede ocultar su barra ni poner pantalla completa (solo vídeos). Sin barras, solo la PWA instalada.

## Definiciones y tildes propias
- Ahora las palabras del final llevan enlace a la RAE (o a Merriam-Webster en inglés). La idea: guardar nosotros una definición corta y la forma con tilde (cancion → canción) para enseñarlas sin salir del juego.
- Es mucho trabajo por el tamaño de los diccionarios: habría que sacarlas de una fuente con licencia que lo permita (p. ej. Wiktionary, CC BY-SA, con su aviso como `data/en-LICENSE.txt`), en archivos aparte que se carguen solo al abrir la palabra, y rellenar a mano las que falten.

## Inicio para quien entra la primera vez
- Hay muchos modos para elegir (INFINITO, BABEL, RETO DIARIO, FIESTA, CLÁSICO). Sin decidir: un «JUGAR» grande que lleve directo al reto diario o al clásico, u otra forma de que alguien nuevo no tenga que escoger entre todo.

## Propuestas sin decidir
- Racha del reto diario y calendario de días jugados.
- Archivo de retos pasados (fuera de ranking o con ranking aparte).
- Logros e insignias en el perfil (primera perfecta, piso 10 de BABEL, palabra de 9 letras, 30 días de racha…).
- Duelo asíncrono entre amigos: mismo tablero (semilla) y cada uno juega cuando puede.
- Ligas semanales de clanes.
- Modo ZEN / práctica: sin tiempo ni ranking, con pistas.
- BABEL: torre de la semana con semilla fija y ranking propio; jefes y cartas nuevas de vez en cuando.
- BABEL, carta archivada (diciembre de 2026, por si hace falta otra de CADENA): RELEVO, una palabra más larga que la anterior da +2 s.
- FIESTA: más minijuegos (definiciones, relevos por equipos…).
- Alto contraste / daltónicos: varios retos dependen del color (oscura, falsa).
- Compartir el resultado del reto diario (texto con emojis y enlace).
