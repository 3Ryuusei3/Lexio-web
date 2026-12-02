# LEXIO · ¡Demuestra tu vocabulario!

Juego web de anagramas en español (y en inglés): con las letras de una palabra desordenada, encuentra todas las palabras de 4 a 9 letras que puedas antes de que se acabe el tiempo. Solo, con amigos o con tu clan.

👉 **Juega en [lexio-game.vercel.app](https://lexio-game.vercel.app)**. Se puede instalar como app (PWA) en el móvil y en el ordenador.

*[English below](#lexio--show-off-your-vocabulary)*

## Modos de juego

### ♾️ Infinito
- Cada letra suma puntos. Llega al **45 %** de los puntos del tablero para pasar de ronda; si no llegas, se acaba la partida.
- Cuanto mejor lo hagas, más niveles subes: 45 % → +1, 70 % → +2, 90 % → +3 y una **ronda perfecta** (100 %) → +5.
- Empiezas con 90 segundos y cada ronda te quita algunos (una perfecta te da uno de más).
- Según subes, aparecen **retos** en las letras: enredada, oscura, falsa, oculta, espejada y primera letra.
- Tres dificultades, cada una con su diccionario y su ranking: **Estándar**, **Difícil** y **Experto**.

### 📅 Reto diario
Una sola ronda al día, con la misma palabra y los mismos retos para todo el mundo. Tiene su propio ranking para cada día.

### 🗼 BABEL
Un roguelike de 10 pisos:
- Cada piso tiene un objetivo. Al llegar aparece **SUBIR**, pero puedes seguir buscando palabras para ganar monedas.
- Tras cada piso eliges 1 de 3 **cartas**: las **ventajas** te ayudan y los **pactos** te lo ponen difícil a cambio de multiplicar los puntos.
- Hay **tiendas**, **eventos**, pisos élite y objetos (vida extra, lupa, escalera, amuleto…).
- El piso 10 es un **jefe** con barra de vida y tres fases de reglas que cambian.
- Ranking por piso alcanzado y por puntos.

## Multijugador
- Crea una sala e invita con un código, un enlace o un **QR**. Se puede entrar aunque la partida ya haya empezado.
- Hay dos formas de jugar: con una **pantalla principal** (la tele o el ordenador muestran el tablero y cada uno juega en su móvil) o **cada uno en su dispositivo**, como un grupo con nombre propio en el ranking.
- **BABEL en sala**: las cartas se votan y un **capitán** decide en la tienda, en los eventos y cuándo subir.

## Cuentas, clanes y amigos
- Puedes jugar como **invitado** sin registrarte, o crear una **cuenta** con usuario y contraseña o con Google. Las cuentas tienen nombre único y aparecen con ✓ en los rankings.
- **Clanes**: créalos, invita con código, enlace o QR, elige emblema y color, y jugad juntos en salas de clan.
- **Amigos**: añádelos por nombre o por enlace, mira quién está conectado e invítalos a tu sala.
- **Mi cuenta**: icono personalizable, estadísticas por modo y tus clanes.

## Palabras
Los diccionarios en español salen de [an-array-of-spanish-words](https://github.com/words/an-array-of-spanish-words), limpiados y clasificados por dificultad. Las palabras se votan en [Woting](https://woting.vercel.app/), y desde el juego se pueden proponer palabras que falten.

## Tecnología
- **Frontend**: React 18 + TypeScript + Vite, zustand, react-router, i18next (ES / EN), SCSS y Web Audio.
- **Backend**: Supabase (Postgres, RPC, Realtime Broadcast / Presence y Auth para las cuentas).
- **Despliegue**: Vercel, desde `main`.

```bash
npm install
npm run dev     # servidor de desarrollo (necesita VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env)
npm test        # tests (Vitest)
npm run build   # compilación de producción
```

*Inspirado en [Words on Stream](https://wos.gg/).*

---

# LEXIO · Show off your vocabulary!

A web anagram game in Spanish (and English). Using the letters of a scrambled word, find as many 4 to 9-letter words as you can before time runs out. Play solo, with friends or with your clan.

👉 **Play at [lexio-game.vercel.app](https://lexio-game.vercel.app)**. You can install it as an app (PWA) on your phone or computer.

## Game modes

### ♾️ Infinite
- Every letter scores points. Reach **45 %** of the board's points to clear the round; miss it and the game is over.
- The better you do, the more levels you climb: 45 % → +1, 70 % → +2, 90 % → +3 and a **perfect round** (100 %) → +5.
- You start with 90 seconds and each round takes some away (a perfect round gives you one back).
- As you climb, **challenges** show up on the letters: tangled, dark, fake, hidden, mirrored and first letter.
- Three difficulties, each with its own dictionary and ranking: **Standard**, **Hard** and **Expert**.

### 📅 Daily challenge
One round a day, with the same word and challenges for everyone. Each day has its own ranking.

### 🗼 BABEL
A 10-floor roguelike:
- Every floor has a goal. Once you reach it, **CLIMB** appears, but you can keep finding words to earn coins.
- After each floor you pick 1 of 3 **cards**: **perks** help you, while **pacts** make things harder in exchange for a points multiplier.
- There are **shops**, **events**, elite floors and items (extra life, magnifier, ladder, amulet…).
- Floor 10 is a **boss** with a health bar and three phases of shifting rules.
- Ranked by highest floor reached, then by points.

## Multiplayer
- Create a room and invite people with a code, a link or a **QR code**. Players can join even after the game has started.
- There are two ways to play: with a **main screen** (a TV or computer shows the board while everyone plays on their phone) or **everyone on their own device**, as a group with its own name in the ranking.
- **BABEL rooms**: cards are voted on, and a **captain** decides in the shop, at events and when to climb.

## Accounts, clans and friends
- Play as a **guest** without signing up, or create an **account** with a username and password or with Google. Accounts have unique names and get a ✓ in the rankings.
- **Clans**: create one, invite with a code, link or QR code, pick an emblem and colour, and play together in clan rooms.
- **Friends**: add them by name or link, see who is online and invite them to your room.
- **My account**: a customisable icon, stats per mode and your clans.

## Words
The Spanish dictionaries come from [an-array-of-spanish-words](https://github.com/words/an-array-of-spanish-words), cleaned up and sorted by difficulty. Words are voted on at [Woting](https://woting.vercel.app/), and players can suggest missing words from inside the game.

## Tech
- **Frontend**: React 18 + TypeScript + Vite, zustand, react-router, i18next (ES / EN), SCSS and Web Audio.
- **Backend**: Supabase (Postgres, RPC, Realtime Broadcast / Presence and Auth for accounts).
- **Deployment**: Vercel, from `main`.

```bash
npm install
npm run dev     # dev server (needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env)
npm test        # tests (Vitest)
npm run build   # production build
```

*Inspired by [Words on Stream](https://wos.gg/).*
