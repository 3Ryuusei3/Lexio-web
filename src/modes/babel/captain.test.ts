import { describe, expect, it } from "vitest";

import { nextCaptain } from "./captain";

describe("the captain of a BABEL room", () => {
  it("is the first player, or the host when it plays", () => {
    expect(nextCaptain({ captainId: null, captainAway: null }, [4, 5], null)).toEqual({ captainId: 4, captainAway: null });
    expect(nextCaptain({ captainId: null, captainAway: null }, [4, 5], 5)).toEqual({ captainId: 5, captainAway: null });
    expect(nextCaptain({ captainId: 4, captainAway: null }, [4, 5], null)).toBeNull();
    expect(nextCaptain({ captainId: 4, captainAway: null }, [], null)).toBeNull();
  });

  it("gets it back after losing the connection", () => {
    const gone = nextCaptain({ captainId: 5, captainAway: null }, [4, 6], null);
    expect(gone).toEqual({ captainId: 4, captainAway: 5 });
    // (the substitute leaves too: still the first one's)
    expect(nextCaptain(gone!, [6], null)).toEqual({ captainId: 6, captainAway: 5 });
    expect(nextCaptain(gone!, [4, 5, 6], null)).toEqual({ captainId: 5, captainAway: null });
  });

  it("stays with whoever it was given to by hand", () => {
    expect(nextCaptain({ captainId: 6, captainAway: null }, [4, 5, 6], null)).toBeNull();
  });
});
