import { describe, expect, it } from "vitest";

import { INITIAL_RUN, type BabelLexio } from "../../store/useBabelStore";
import { inLocalTime } from "./room";

describe("the host's times on a phone", () => {
  it("move by the difference between both clocks; what's not set stays so", () => {
    const lexio = { lastWordAt: 5000, mode: { multiplier: 2, until: 9000, since: 4000 } } as unknown as BabelLexio;
    const run = inLocalTime({ ...INITIAL_RUN, frozenUntil: 8000, crescendoAt: 0, lexio }, -300);
    expect(run.frozenUntil).toBe(7700);
    expect(run.crescendoAt).toBe(0);
    expect(run.lexio?.lastWordAt).toBe(4700);
    expect(run.lexio?.mode).toEqual({ multiplier: 2, until: 8700, since: 4000 });
    expect(inLocalTime({ ...INITIAL_RUN, lexio: null }, 50).lexio).toBeNull();
  });
});
