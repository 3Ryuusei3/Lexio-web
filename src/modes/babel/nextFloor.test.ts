import { describe, expect, it } from "vitest";

import en from "../../i18n/locales/en.json";
import es from "../../i18n/locales/es.json";
import { CARD_BY_ID, CARDS, type OwnedCard } from "./cards";
import { nextFloorNumbers, type NextFloorContext } from "./nextFloor";

const ctx = (more: Partial<NextFloorContext> = {}) => ({
  difficulty: "easy" as const,
  groupSize: 1,
  cards: [] as OwnedCard[],
  extraTime: 0,
  carriedSeconds: 0,
  tide: 0,
  umbrella: false,
  bossWeak: false,
  ...more,
});

describe("BABEL: the next floor's numbers", () => {
  it("the cards in hand change them", () => {
    const now = nextFloorNumbers(6, ctx());
    const withCard = (id: string) => nextFloorNumbers(6, ctx({ cards: [{ id, upgraded: false }] }));
    expect(withCard("hourglass").time).toBe(now.time + 10);
    expect(withCard("greed").goal).toBe(now.goal + 10);
    // Elite: more to reach in less time
    const elite = nextFloorNumbers(8, ctx(), true);
    expect(elite.goal).toBeGreaterThan(nextFloorNumbers(8, ctx()).goal);
    expect(elite.time).toBeLessThan(nextFloorNumbers(8, ctx()).time);
  });
});

describe("BABEL: the cards' texts are short", () => {
  it.each([
    ["es", es],
    ["en", en],
  ] as const)("%s: no description over 75 characters", (_, texts) => {
    const cards = texts.babel.cards as Record<string, Record<string, string>>;
    const long = CARDS.filter((c) => !c.eventOnly || c.kind === "relic").flatMap((c) =>
      Object.entries(cards[c.id] ?? {})
        .filter(([k, v]) => k !== "name" && v.length > 75)
        .map(([k, v]) => `${c.id}.${k} (${v.length})`),
    );
    expect(long).toEqual([]);
    expect(CARD_BY_ID.surprise).toBeDefined();
  });
});
