# Ideas aparcadas

Cosas que queremos hacer más adelante o que están sin decidir. No son tareas en curso.

## Deuda técnica: los grupos sacan más puntos que uno solo
- Las salas que juegan juntas van al mismo ranking que las partidas en solitario y encuentran más palabras, así que puntúan más. Medido en SPRINT (diciembre de 2026): una pareja encuentra 1,5 veces lo de uno (no el doble: buscan las mismas) y según la simulación le gana siempre. Pasará también en INFINITO y BABEL (sin medir).
- SPRINT, resuelto en parte (diciembre de 2026): en cada nivel puntúan las mejores palabras del grupo, tantas como se le piden a uno solo (ver `sprint.md`). Si el ranking se sigue llenando de grupos: pestañas SOLO y GRUPO. INFINITO y BABEL siguen pendientes.
- Pedir más palabras al grupo, descartado por el usuario: cuesta mucho avanzar. Si se retoma: que cada palabra valga menos según cuántos juegan, o rankings aparte para grupos, igual en todos los modos. Decidir también qué hacer con las puntuaciones ya guardadas.

## INFINITO: pendiente de revisar, de la era 21 en adelante
- Las eras 11–20 son las diez tierras «BAJO EL ECLIPSE»; de la 21 en adelante se repiten con el mismo nombre y el mismo aspecto (la 21 es igual que la 11, la 31 también). Hacen falta más de 60 niveles para verlo.
- Propuesta sin decidir: una tercera vuelta con otro nombre y otro cielo («LAS COLINAS DEL FIN DEL MUNDO», cielo rojo oscuro y brasas en vez del eclipse) y, desde la 31, alternar las dos. Se toca en `modes/arcade/landscape.ts` (`isDarkEra`), `scenes/scenes.ts` y `arcade.landNight`.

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
- BABEL, carta archivada (diciembre de 2026, por si hace falta otra de CADENA): RELEVO, una palabra más larga que la anterior da +2 s.
- FIESTA: más minijuegos (definiciones, relevos por equipos…).
- Alto contraste / daltónicos: varios retos dependen del color (oscura, falsa).
- Compartir el resultado del reto diario (texto con emojis y enlace).
