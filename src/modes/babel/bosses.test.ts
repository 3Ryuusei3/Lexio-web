import { describe, expect, it } from "vitest";

import en from "../../i18n/locales/en.json";
import es from "../../i18n/locales/es.json";
import { BABEL_SKIES, nearSky } from "../../scenes/babelSkies";
import { sceneOf } from "../../scenes/scenes";
import { seededRng } from "../fiesta/words";
import { BAT_OFF_MS, BAT_WARN_MS, BOSSES, ELITE_RULES, GUARD_GRACE_MS, drawMinions, minionOf, dimOne, relight, tileKeys, guardedLengths, guardedShare, hydraGrowth, pickEye, type BossGuard } from "./bosses";

const guard = (g: Partial<BossGuard>): BossGuard => ({ letters: [], lengths: [], share: 1, at: 0, ...g });
const later = GUARD_GRACE_MS + 1;

describe("what a boss doesn't take damage from", () => {
  it("El Remolino's eye: the words with its letter", () => {
    const eye = guard({ letters: ["a"] });
    expect(guardedShare("casa", eye, later)).toBe(1);
    expect(guardedShare("leño", eye, later)).toBe(0);
    expect(guardedShare("casa", null, later)).toBe(0);
  });

  it("El Camaleón: the words as long as the last one, half of it in its elite", () => {
    expect(guardedShare("casa", guard({ lengths: [4] }), later)).toBe(1);
    expect(guardedShare("casas", guard({ lengths: [4] }), later)).toBe(0);
    expect(guardedShare("casa", guard({ lengths: [4], share: 0.5 }), later)).toBe(0.5);
  });

  it("a word already on its way when it changes still counts", () => {
    const g = guard({ lengths: [4], before: { letters: [], lengths: [] } });
    expect(guardedShare("casa", g, GUARD_GRACE_MS - 1)).toBe(0);
    expect(guardedShare("casa", g, later)).toBe(1);
  });
});

describe("there is always a word that counts", () => {
  it("the eye never opens on a letter that every word has, nor twice on the same, nor on a hidden one", () => {
    const words = ["casa", "cosa", "saco", "toca", "leño", "piel", "reino"];
    for (let i = 0; i < 50; i++) {
      const letter = pickEye(words, "", () => i / 50);
      expect(letter).not.toBe("");
      expect(words.some((w) => !w.includes(letter))).toBe(true);
      expect(pickEye(words, letter, () => i / 50)).not.toBe(letter);
      expect(pickEye(words, "", () => i / 50, letter)).not.toBe(letter);
    }
    expect(pickEye(["casa"], "")).toBe("");
    expect(pickEye([], "")).toBe("");
  });

  it("El Camaleón gets used to a length after so many in a row, and lets go when only that one is left", () => {
    expect(guardedLengths(["casa"], ["cosa", "reino"], 1)).toEqual([4]);
    expect(guardedLengths(["casa"], ["cosa", "saco"], 1)).toEqual([]);
    // (two in a row: one short word after a long one is free)
    expect(guardedLengths(["casa"], ["cosa", "reino"], 2)).toEqual([]);
    expect(guardedLengths(["reino", "casa"], ["cosa", "reina"], 2)).toEqual([]);
    expect(guardedLengths(["casa", "saco"], ["cosa", "reina"], 2)).toEqual([4]);
  });

  it("El Camaleón never takes a whole word", () => {
    const chameleon = BOSSES.find((b) => b.id === "chameleon")!;
    for (const rules of [...chameleon.phases, ...ELITE_RULES.chameleon]) expect(rules.guardShare).toBe(0.5);
  });
});

describe("a tower's minions", () => {
  it("two other bosses', never the same twice", () => {
    for (const { id } of BOSSES)
      for (let i = 0; i < 40; i++) {
        const two = drawMinions(id, seededRng(i + 1));
        expect(new Set([id, ...two]).size).toBe(3);
        expect(minionOf(id, two, 0)).toBe(two[0]);
        expect(minionOf(id, two, 1)).toBe(two[1]);
      }
  });

  it("an old run: its own boss's", () => {
    expect(minionOf("echo", null, 1)).toBe("echo");
  });
});

describe("La Hidra", () => {
  it("grows a share of its life, never past what it had lost", () => {
    expect(hydraGrowth(100, 5, 0, 60)).toBe(5);
    expect(hydraGrowth(100, 5, 0, 0)).toBe(0);
    expect(hydraGrowth(100, 5, 58, 60)).toBeLessThanOrEqual(2);
  });
});

describe("El Murciélago", () => {
  it("the letters, then the list too, then everything until it is beaten", () => {
    const { phases } = BOSSES.find((b) => b.id === "bat")!;
    expect(phases[0].hangRows).toBeFalsy();
    expect(phases[1].hangRows).toBe(true);
    expect(phases[2]).toEqual({ hangAlways: true, hangRows: true });
  });
  it("is always gone before it is seen coming again", () => {
    const all = [...BOSSES.flatMap((b) => b.phases), ...Object.values(ELITE_RULES).flat()].filter((r) => r.hangEveryMs);
    expect(all.length).toBe(4);
    for (const r of all) expect(r.hangForMs! + BAT_OFF_MS + BAT_WARN_MS).toBeLessThan(r.hangEveryMs!);
  });
});

describe("El Apagón", () => {
  it("puts the letters out one by one, never the last ones", () => {
    let dark: string[] = [];
    const seen: number[] = [];
    for (let i = 0; i < 9; i++) {
      dark = dimOne("casaca", dark, 2, seededRng(i + 1));
      seen.push(dark.length);
    }
    expect(seen).toEqual([1, 2, 3, 4, 4, 4, 4, 4, 4]);
    expect(new Set(dark).size).toBe(4);
    expect(dark.every((k) => tileKeys("casaca").includes(k))).toBe(true);
  });
  it("a shuffle leaves the same ones dark; a word lights its own", () => {
    expect(tileKeys("casa").sort()).toEqual(tileKeys("saca").sort());
    expect(relight(["a#1", "a#2", "s#1", "r#1"], "saco")).toEqual(["r#1"]);
  });
});

describe("El Remolino", () => {
  it("nobody shuffles faster than it", () => {
    const whirl = BOSSES.find((b) => b.id === "whirl")!.phases.map((p) => p.shuffleEveryMs!);
    expect(whirl).toEqual([6000, 5000, 4000]);
    for (const b of BOSSES) b.phases.forEach((p, i) => p.shuffleEveryMs && expect(p.shuffleEveryMs, b.id).toBeGreaterThanOrEqual(whirl[i]));
  });
});

describe("every boss is whole", () => {
  it("name, power, elites and sky, in both languages", () => {
    expect(Object.keys(BABEL_SKIES).sort()).toEqual(BOSSES.map((b) => b.id).sort());
    for (const { id, phases } of BOSSES) {
      expect(phases, id).toHaveLength(3);
      expect(ELITE_RULES[id], id).toHaveLength(2);
      for (const texts of [es, en]) {
        const babel = texts.babel as unknown as {
          bosses: Record<string, { name: string; desc: string }>;
          elite: Record<"names" | "powers" | "short", Record<string, unknown>>;
        };
        expect(babel.bosses[id]?.name, id).toBeTruthy();
        expect(babel.bosses[id]?.desc, id).toBeTruthy();
        for (const part of ["names", "powers", "short"] as const) expect(babel.elite[part][id], `${part} ${id}`).toBeTruthy();
      }
    }
  });

  it("the elites' texts say the seconds they really take", () => {
    for (const texts of [es, en]) {
      const powers = texts.babel.elite.powers as unknown as Record<string, { p1: string; p2: string }>;
      for (const { id } of BOSSES)
        ELITE_RULES[id].forEach((r, i) => {
          const said = [powers[id].p1, powers[id].p2][i];
          for (const ms of [r.shuffleEveryMs, r.eyeEveryMs, r.eyeForMs, r.growEveryMs, r.cooldownMs, r.stealEveryMs, r.stealWordMs, r.dimEveryMs, r.hangEveryMs])
            if (ms) expect(said, `${id} ${i + 1}`).toMatch(new RegExp(`(^|\\D)${String(ms / 1000).replace(".", "[.,]")}(\\D|$)`));
        });
    }
  });

  // (asked for by the user: each tower's background says whose it is)
  it("no two skies alike, near the tower and on the page", () => {
    const pages = BOSSES.map((b) => sceneOf(`babel-${b.id}`));
    expect(new Set(pages.map((p) => p.top)).size).toBe(BOSSES.length);
    for (const { id } of BOSSES)
      for (const [w, h] of [[256, 800], [1440, 900], [390, 844]])
        expect(nearSky(id, w, h, "x"), id).not.toMatch(/<text|NaN|undefined/);
  });
});
