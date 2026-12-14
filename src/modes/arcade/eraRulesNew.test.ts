import { describe, expect, it } from "vitest";

import { FIXED_ERA_RULES, newRulesAt, rulesKeyFor } from "./eraRules";

describe("era rules: new in this game", () => {
  const key = rulesKeyFor(false, "", 1234);

  it("era 1 tags nothing (the welcome presents it)", () => {
    expect(newRulesAt(1, key).size).toBe(0);
  });

  it("only rules no earlier era brought", () => {
    // era 3: FICHA DE ORO, RELOJ VORAZ, UMBRAL ALTO new; PISTAS RÁPIDAS from era 1
    expect([...newRulesAt(3, key)].sort()).toEqual(["goldTile", "greedyClock", "highThreshold"]);
    for (let era = 2; era <= 30; era++) {
      const fresh = newRulesAt(era, key);
      for (const id of fresh)
        for (let n = 1; n < era && n <= FIXED_ERA_RULES.length; n++) {
          const r = FIXED_ERA_RULES[n - 1];
          expect([...r.good, ...r.bad]).not.toContain(id);
        }
    }
  });
});
