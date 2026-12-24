import { describe, expect, it } from "vitest";

import enEasyJson from "../../data/en-easy.json";
import easyJson from "../../data/easy.json";
import { keepsKeyboard } from "../../components/fiesta/WordEntry";
import type { FiestaRunState } from "../../store/useFiestaStore";
import type { GameContext, PlayState } from "./games";
import {
  DERRUMBE_GRACE_MS,
  DERRUMBE_ROWS,
  DERRUMBE_STUCK_MS,
  TICTAC_LATE_MS,
  TICTAC_ORDERS,
  TICTAC_ORDER_MS,
  TICTAC_POINTS,
  TICTAC_SHOW_MS,
  derrumbe,
  derrumbePoints,
  makeOrders,
  obeys,
  orderExamples,
  tictac,
  tictacRun,
  wallWords,
  type DerrumbeRound,
  type DerrumbeX,
  type TictacRound,
  type TictacX,
} from "./games7";
import type { FiestaPlayer } from "./types";
import { seededRng } from "./words";

const LISTS = { es: (easyJson as { words: string[] }).words, en: (enEasyJson as { words: string[] }).words };
const people = (n: number): FiestaPlayer[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i + 1}` }));
const three = people(3);
const ctx = (seed: number, language: "es" | "en" = "es", players = three): GameContext => ({
  easy: LISTS[language],
  rare: [],
  dict: new Set(),
  rng: seededRng(seed),
  players,
});
const lastOf = (s: PlayState | null, id: number) => (s!.x as TictacX).last[id];

describe.each(["es", "en"] as const)("DERRUMBE (%s)", (language) => {
  const start = (seed: number, players = three) => {
    const round = derrumbe.create(ctx(seed, language, players)) as DerrumbeRound;
    return { round, s: derrumbe.initState!(round, players, seededRng(1)) };
  };

  it("the letters of a word break, the rest fall and new ones come in on top", () => {
    const { round, s } = start(3);
    const x = s.x as DerrumbeX;
    const w = wallWords(x.wall).find((k) => k.length === 5)!;
    const after = derrumbe.act(round, s, 1, w, 1000)!;
    const y = after.x as DerrumbeX;
    expect(y.wall).toHaveLength(9);
    expect(y.down).toBe(5);
    const kept = y.wall.filter((b) => b.id < 9);
    expect(kept).toHaveLength(4);
    // What broke is exactly the word
    const gone = x.wall.filter((b) => !kept.some((k) => k.id === b.id)).map((b) => b.c);
    expect(gone.sort().join("")).toBe([...w.toUpperCase()].sort().join(""));
    // Every one that stays is in its column, never higher; new ones above
    for (const b of kept) {
      const before = x.wall.findIndex((k) => k.id === b.id);
      const now = y.wall.findIndex((k) => k.id === b.id);
      expect(now % round.cols).toBe(before % round.cols);
      expect(now).toBeGreaterThanOrEqual(before);
    }
    for (let i = round.cols; i < 9; i++) if (y.wall[i].id >= 9) expect(y.wall[i - round.cols].id).toBeGreaterThanOrEqual(9);
    // Nobody can use it again
    expect((derrumbe.act(round, after, 2, w, 1100)!.x as DerrumbeX).last[2].reason).toBe("repeat");
  });

  it("the wall never runs out of words, however long it's played (3 and 8 players)", () => {
    for (const n of [3, 8]) {
      for (let seed = 1; seed <= 4; seed++) {
        const { round, s: first } = start(seed, people(n));
        expect(round.letters).toHaveLength((n >= 6 ? 4 : 3) * DERRUMBE_ROWS);
        let s = first;
        const rng = seededRng(seed);
        for (let k = 0; k < 40; k++) {
          const x = s.x as DerrumbeX;
          const words = wallWords(x.wall, x.words);
          expect(words.length, `${n} players, seed ${seed}, word ${k}`).toBeGreaterThanOrEqual(5);
          s = derrumbe.act(round, s, 1, words[Math.floor(rng() * words.length)], k * 1000)!;
          expect((s.x as DerrumbeX).last[1].ok).toBe(true);
        }
      }
    }
  });
});

describe("DERRUMBE", () => {
  const round = derrumbe.create(ctx(5)) as DerrumbeRound;
  const s = derrumbe.initState!(round, three, seededRng(1));
  const x = s.x as DerrumbeX;

  it("a word of letters that have just gone still counts for a moment, and breaks nothing", () => {
    // Two words that share letters: the second can't be made once the first goes
    let found = false;
    for (const a of wallWords(x.wall).slice(0, 40)) {
      const after = derrumbe.act(round, s, 1, a, 1000)!;
      const y = after.x as DerrumbeX;
      const now = new Set(wallWords(y.wall));
      const b = wallWords(x.wall).find((w) => w !== a && !now.has(w));
      if (!b) continue;
      found = true;
      const soon = derrumbe.act(round, after, 2, b, 1000 + DERRUMBE_GRACE_MS)!.x as DerrumbeX;
      expect(soon.last[2].ok).toBe(true);
      expect(soon.wall).toEqual(y.wall);
      const late = derrumbe.act(round, after, 2, b, 1001 + DERRUMBE_GRACE_MS)!.x as DerrumbeX;
      expect(late.last[2].reason).toBe("letters");
      // (bad luck, not a mistake)
      expect(late.wrong?.[2]).toBeUndefined();
      break;
    }
    expect(found).toBe(true);
    expect((derrumbe.act(round, s, 1, "zzzz", 10)!.x as DerrumbeX).last[1].reason).toBe("notWord");
  });

  it("nobody finds one: three blocks fall by themselves", () => {
    expect(derrumbe.onTick!(round, s, DERRUMBE_STUCK_MS - 1, three, seededRng(1))).toBeNull();
    const y = derrumbe.onTick!(round, s, DERRUMBE_STUCK_MS, three, seededRng(1))!.x as DerrumbeX;
    expect(y.wall.filter((b) => b.id >= 9)).toHaveLength(3);
    expect(y.down).toBe(0);
  });

  it("long words are worth much more than the same letters in short ones", () => {
    expect(derrumbePoints("CAMINOSA")).toBeGreaterThan(1.5 * (derrumbePoints("CAMI") + derrumbePoints("NOSA")));
  });
});

describe.each(["es", "en"] as const)("TIC TAC (%s)", (language) => {
  it("every order can be obeyed, whatever each one wrote before", () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 150; seed++) {
      const r = tictac.create(ctx(seed, language)) as TictacRound;
      expect(r.orders).toHaveLength(TICTAC_ORDERS);
      expect(new Set(r.orders.map((o) => `${o.k}${o.v}`)).size).toBe(TICTAC_ORDERS);
      r.orders.forEach((o, i) => {
        kinds.add(o.k);
        const n = r.valid.filter((w) => obeys(o, w)).length;
        // The worst case: every word used so far would have done here too
        expect(n - i, `${seed}: ${o.k} ${o.v}`).toBeGreaterThanOrEqual(3);
        // …and not nearly any word does
        expect(n).toBeLessThanOrEqual(r.valid.length * 0.6);
        expect(orderExamples(r, i).every((w) => obeys(o, w))).toBe(true);
      });
    }
    expect(kinds.size).toBe(8);
  });
});

describe("TIC TAC", () => {
  const round: TictacRound = {
    letters: [..."CAMINOS"],
    valid: ["MINA", "CASO", "MANO", "MANOS", "CINAS", "SACO"],
    orders: [{ k: "len", v: 4 }, { k: "end", v: "O" }, { k: "without", v: "N" }],
    board: [],
  };
  const start = () => tictac.initState!(round, three, seededRng(1));
  const tick = (s: PlayState, ms: number) => tictac.onTick!(round, s, ms, three, seededRng(1)) ?? s;

  it("says why a word doesn't do, and takes one for each order", () => {
    const s = start();
    expect(lastOf(tictac.act(round, s, 1, "zzzz", 10), 1).reason).toBe("notWord");
    expect(lastOf(tictac.act(round, s, 1, "manos", 10), 1).reason).toBe("order");
    const done = tictac.act(round, s, 1, "caso", 10)!;
    expect(lastOf(tictac.act(round, done, 1, "mina", 20), 1).reason).toBe("wait");
    // The others may write the same one
    expect(lastOf(tictac.act(round, done, 2, "caso", 20), 2).ok).toBe(true);
  });

  it("what was on its way at the TAC still counts; then it's late", () => {
    const tac = tick(start(), TICTAC_ORDER_MS);
    expect((tac.x as TictacX).phase).toBe("tac");
    expect(lastOf(tictac.act(round, tac, 1, "caso", TICTAC_ORDER_MS + TICTAC_LATE_MS), 1).ok).toBe(true);
    expect(lastOf(tictac.act(round, tac, 1, "caso", TICTAC_ORDER_MS + TICTAC_LATE_MS + 1), 1).reason).toBe("wait");
  });

  it("orders in a row multiply, a miss starts over, nobody reuses a word; all done, the TAC comes at once", () => {
    let s = start();
    s = tictac.act(round, s, 1, "caso", 100)!;
    s = tictac.act(round, s, 2, "mina", 100)!;
    expect((tick(s, 200).x as TictacX).phase).toBe("tic");
    s = tick(tictac.act(round, s, 3, "saco", 100)!, 200);
    expect((s.x as TictacX).phase).toBe("tac");
    s = tick(s, 200 + TICTAC_SHOW_MS);
    expect(s.x).toMatchObject({ t: 1, phase: "tic" });
    expect(lastOf(tictac.act(round, s, 1, "caso", 4000), 1).reason).toBe("repeat");
    s = tictac.act(round, s, 1, "mano", 4000)!;
    s = tick(s, 20000);
    s = tick(s, 30000);
    s = tictac.act(round, s, 1, "saco", 31000)!;
    s = tictac.act(round, s, 2, "caso", 31000)!;
    expect(tictacRun(s.x as TictacX, 1, 2)).toBe(3);
    expect(tictacRun(s.x as TictacX, 2, 2)).toBe(1);
    s = tick(tick(s, 50000), 60000);
    expect(tictac.done(round, s, three)).toBe(true);
    const r = tictac.resolve(round, s, three, "juntos");
    expect(r.players[1]).toMatchObject({ points: TICTAC_POINTS * (1 + 2 + 3), label: "3 / 3", misses: 0 });
    expect(r.players[2].points).toBe(TICTAC_POINTS * 2);
    // 6 of 9
    expect(r).toMatchObject({ teamOk: true, revealWord: "6 / 9" });
  });

  it("no orders for a list that can't give them", () => {
    expect(makeOrders(["MINA", "CASO"], seededRng(1))).toBeNull();
  });

  it("the keyboard stays up between orders", () => {
    const s = { game: "tictac", round, phase: "play", roundNo: 1, rounds: 1, practice: false, play: tick(start(), TICTAC_ORDER_MS) };
    expect(keepsKeyboard(s as unknown as FiestaRunState, 1)).toBe(true);
  });
});
