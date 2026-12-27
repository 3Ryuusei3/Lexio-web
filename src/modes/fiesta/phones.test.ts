import { describe, expect, it } from "vitest";

import en from "../../i18n/locales/en.json";
import es from "../../i18n/locales/es.json";
import { INITIAL_FIESTA, type FiestaRunState } from "../../store/useFiestaStore";
import { GAME_INFO, PLAYABLE_GAMES, gamesFor, partySize } from "./catalog";
import { goToGame, startParty } from "./engine";
import { buildPlan } from "./plan";
import { fiestaCaptain } from "./room";
import useGameStore from "../../store/useGameStore";
import { ALL_GAMES, FIESTA_COUNTS, type FiestaPlayer } from "./types";
import { seededRng } from "./words";

const NEED_TV = PLAYABLE_GAMES.filter((g) => GAME_INFO[g].tv);
const people = (n: number): FiestaPlayer[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i + 1}` }));
const state = (): FiestaRunState => structuredClone(INITIAL_FIESTA);

describe("a party without a main screen", () => {
  it("only SOPA GIGANTE needs one: it doesn't fit on a phone", () => {
    expect([...NEED_TV].sort()).toEqual(["sopa"]);
  });

  it("they never come out: list, plan, «ALL» and a game picked by hand", () => {
    for (const list of ["juntos", "todos", "mezcla"] as const) {
      expect(gamesFor(list, undefined, [], 4, true).some((g) => GAME_INFO[g].tv)).toBe(false);
      expect(gamesFor(list, "long", [], 4, true).length).toBeGreaterThan(3);
      for (const count of FIESTA_COUNTS)
        for (let seed = 1; seed < 20; seed++)
          expect(buildPlan(count, list, seededRng(seed), {}, [], 4, true).some((g) => GAME_INFO[g].tv)).toBe(false);
      expect(partySize(ALL_GAMES, list, [], 4, true)).toBe(gamesFor(list, undefined, [], 4, true).length);
    }
    expect(gamesFor("custom", undefined, ["sopa", "patata", "existe"], 4, true)).toEqual(["existe", "patata"]);
    // (picked only games that need it: a mix)
    expect(gamesFor("custom", undefined, NEED_TV, 4, true)).toEqual(gamesFor("mezcla", undefined, [], 4, true));
  });

  it("the party remembers it, on the reel and on the grid", () => {
    for (const choose of ["reel", "hand"] as const) {
      const ctx = { rng: seededRng(3), now: 1000 } as Parameters<typeof startParty>[2];
      const s = startParty({ ...state(), choose }, { list: "mezcla", count: 10, players: people(4), phones: true }, ctx);
      expect(s.phones).toBe(true);
      const on = s.roulette ? s : goToGame(s, 0, ctx);
      expect(on.roulette!.options.some((g) => GAME_INFO[g].tv)).toBe(false);
    }
  });

  it("with one, everything as always", () => {
    expect(gamesFor("mezcla", undefined, [], 4)).toEqual(expect.arrayContaining(NEED_TV));
  });

  it("whoever creates it is one more, and has the remote", () => {
    const players = [{ id: 1, role: "host" }, { id: 2, role: "player" }];
    useGameStore.setState({ role: "host", hostPlays: true });
    expect(fiestaCaptain(state(), players)).toBe(1);
    useGameStore.setState({ role: "host", hostPlays: false });
    expect(fiestaCaptain(state(), players)).toBe(2);
  });

  it("no text its games show talks about the TV", () => {
    for (const [file, tv] of [[es, /\bTELE\b/], [en, /\bTV\b/]] as const) {
      const games = file.fiesta.games as unknown as Record<string, Record<string, Record<string, string>>>;
      for (const g of gamesFor("mezcla", undefined, [], 4, true))
        for (const part of ["explain", "role"])
          for (const [k, text] of Object.entries(games[g][part]))
            if (!k.endsWith("_phones") && typeof text === "string" && tv.test(text))
              expect(games[g][part][`${k}_phones`] ?? text, `${g}.${part}.${k}`).not.toMatch(tv);
    }
  });

  it("a rule with the round's goal has a text without it, for the preview (no round yet)", () => {
    for (const file of [es, en]) {
      const games = file.fiesta.games as unknown as Record<string, { explain?: Record<string, string> }>;
      for (const [g, { explain }] of Object.entries(games))
        for (const [k, text] of Object.entries(explain ?? {}))
          if (text.includes("{{goal}}")) expect(explain![`${k}_open`], `${g}.${k}`).toBeTruthy();
    }
  });
});
