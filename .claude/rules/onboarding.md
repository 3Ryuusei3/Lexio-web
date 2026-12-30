---
paths:
  - "src/atoms/ModeOnboarding.tsx"
  - "src/atoms/onboarding/**"
  - "src/atoms/HowtoPicker.tsx"
  - "src/atoms/ModeHowtoButton.tsx"
  - "src/atoms/MechanicsModal.tsx"
  - "src/atoms/MechanicItem.tsx"
  - "src/utils/howtoSeen.ts"
  - "src/onboarding.scss"
  - "src/constant/mechanics.tsx"
---
# «Cómo se juega» (onboarding a pantalla completa)
- `atoms/ModeOnboarding.tsx` (perezoso en `lazyScreens`): carrusel a pantalla completa de cada modo (`lexio`, `arcade`, `infinite`, `babel`, `sprint`, `daily`, `fiesta`). Móvil: progreso, SALTAR, la ilustración, el texto y los botones abajo (nunca se mueven: la nota del último paso tiene su hueco reservado); se desliza. Escritorio: la ilustración y el texto centrados en la caja de la izquierda, el índice clicable a la derecha; ↑ ↓ (también ← →) y Esc.
- Ilustraciones en `atoms/onboarding/slides.tsx` con piezas reales (`parts.tsx`: fichas que se ajustan al ancho, palabras del tablero, chips, podio con oro, plata y bronce). En el paso 1 de INFINITO una palabra sale dorada y en el de SPRINT, las que llevan la letra dorada (`MiniWords golden`, como en la partida; pedido por el usuario). En los móviles más bajos (hasta 690 px, y más hasta 600) la ilustración va encogida para que quepa el texto. Textos en `onboarding.<modo>.s<n>.{h,p,note}` (es y en). Títulos cortos (caben en una línea en el móvil) y poco número: se explica cómo se juega, no cómo puntuar al máximo. El primer paso de todos es «FORMA ANAGRAMAS»; los modos con ranking acaban en el podio.
- Visto: `utils/howtoSeen.ts` (`woses-howto-seen` en localStorage y, con cuenta, `user_metadata.howto_seen`, que se mezcla al iniciar sesión). Cada modo tiene versión (`HOWTO_VERSION`): si sus reglas cambian mucho, súbela y vuelve a salir una vez.
- Se ofrece sola, con una portada que pregunta primero («¡PRIMERA VEZ EN BABEL!», VER CÓMO SE JUEGA / AHORA NO; hoja desde abajo en el móvil, tarjeta en el centro en escritorio), 0,6 s después de mostrarse la pantalla: cada modo la primera vez que se entra en su menú; LEXIO («¡ES TU PRIMERA VEZ!») la primera vez en el selector de modos, ya con jugador y sin ventanas abiertas (tras el acceso), y nunca a quien entra por el enlace o el QR de una sala (`markArrivedByLink` en `GamePage`). VER la hace crecer hasta el carrusel; AHORA NO la cierra y no vuelve a salir sola (`woses-howto-later`). En las salas no sale nada solo: el botón «CÓMO JUGAR» de la sala de espera (`GameRoom`) abre `atoms/HowtoPicker` para elegir LEXIO o el modo de la sala. Mientras no se haya visto ni pospuesto, cada botón va destacado (amarillo, estrella y un aro que late, sin escalar: `howto-btn--new`). Todo entra y sale animado y los pasos se deslizan. El botón «CÓMO JUGAR A …» la abre siempre desde el paso 1. Estilos en `src/onboarding.scss` (también la ficha de reto). Diseño: lienzo «LEXIO · Cómo jugar».
- Ficha de reto (`MechanicsModal`; como las reglas de la era, con `atoms/RuleWindow`: en móvil, un cajón desde abajo, sin botón si solo se consulta y con el suyo si empieza el nivel; pedido por el usuario): qué hace, cómo se reconoce y cuándo se destapa (`mechanicInfo.<reto>` en i18n; `constant/mechanics.tsx` solo guarda los ejemplos). Todos los retos menos la enredada se destapan a la vez, con el aviso de mitad de ronda. Los que se destapan tienen un botón REVELAR / OCULTAR que cambia el ejemplo por su aspecto destapado (`revealed` en `constant/mechanics.tsx`).
- Las etiquetas de los retos (OCULTA, FALSA…) son siempre una píldora, también aquí y en su ventana (`MechanicsModal`), como `.mechanic-chip` en el resto del juego (pedido por el usuario).
