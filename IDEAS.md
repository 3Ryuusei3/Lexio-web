# Ideas aparcadas

Cosas que queremos hacer más adelante o que están sin decidir. No son tareas en curso.

## Móvil: todo más grande y teclado propio
- Que el tablero (fichas y palabras) se pueda ver más grande en el móvil.
- Para ganar espacio, volver a probar un **teclado nuestro** en vez del del sistema: las letras de la palabra (o un QWERTY / ABC propio) dentro de la página, con el campo en `inputmode="none"` para que no salga el teclado del móvil. Ventajas: el alto es fijo y conocido (adiós a `KeyboardReserve` y a los saltos cuando el teclado abre o cierra), las fichas pueden ocupar el hueco que deja y se puede pintar como el juego. A vigilar: escribir rápido (pulsación sin retraso, varias teclas a la vez), borrar y enviar a mano, el caso de quien prefiere su teclado (dejar elegirlo en AJUSTES), y las salas, donde los móviles escriben mucho.
- Ya se forzó el teclado en móvil antes; antes de empezar, mirar en el historial de git cómo se hizo y por qué se quitó.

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
- FIESTA: más minijuegos (definiciones, relevos por equipos…).
- Alto contraste / daltónicos: varios retos dependen del color (oscura, falsa).
- Compartir el resultado del reto diario (texto con emojis y enlace).
- BABEL: familia LEXIO (aparcada en diciembre de 2026). Una carta de entrada (CHISPA LEXIO) trae la barra LEXIO a los pisos: palabras encadenadas (menos de 5 s entre una y otra) la llenan y llena da MODO LEXIO ×1,5 durante 8 s; las demás solo se ofrecen con ella: SÚPER LEXIO (×3, rara), CARGA RÁPIDA (barra −25 %), SEGUNDO ALIENTO (+1 s al modo por palabra, con APOYO), LEXIO DORADO (+1 moneda por palabra en el modo, con AVARO), pacto FIEBRE LEXIO (×1,4: fuera del modo las palabras valen la mitad) y remate CORONA LEXIO. Sin HIPER LEXIO. Distinta de CADENA (aquella suma palabra a palabra y se rompe al fallar; esta enciende un estado). Reutilizar `modes/arcade/lexio.ts` y su interfaz; tiene que ir en salas.
