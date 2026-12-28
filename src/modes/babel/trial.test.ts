import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../services/multiplayer", () => ({
  finishRoundToLobby: vi.fn(async () => ({ data: {}, error: null })),
  finishRoundToLost: vi.fn(async () => ({ data: {}, error: null })),
  withRetry: (fn: () => unknown) => fn(),
}));
vi.mock("../../services/runScores", () => ({
  insertRunScore: vi.fn(async () => ({ error: null })),
}));
vi.mock("../../realtime/roomRealtime", async () => {
  const { create } = await import("zustand");
  return {
    roomRealtime: {
      resync: vi.fn(async () => true),
      sendEvent: vi.fn(),
      onEvent: vi.fn(() => () => {}),
    },
    useRoomRealtimeStore: create(() => ({
      players: [
        { id: 1, name: "HOST", role: "host" },
        { id: 2, name: "ANA", role: "player" },
        { id: 3, name: "LUIS", role: "player" },
      ],
      online: { "host:1": true, "player:2": true, "player:3": true },
      room: { name: "GRUPO" },
    })),
  };
});
vi.mock("i18next", () => ({ default: { language: "es" } }));
vi.mock("../../i18n/config", () => ({
  default: { language: "es", t: (k: string) => k },
  loadLanguage: async () => {},
  savedLanguage: () => "es",
}));

import { loadFullWords } from "../../data/fullWords";
import { loadWordList } from "../../data/wordLists";
import useGameStore from "../../store/useGameStore";
import useBabelStore, { INITIAL_RUN, type BabelTrial, type BabelTrialRound, type EventOption, type EventTier } from "../../store/useBabelStore";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { correcta, desorden, existe, intrusa } from "../fiesta/games";
import { seededRng } from "../fiesta/words";
import { CARD_BY_ID } from "./cards";
import { EVENT_POOL, answerTrial, armTrial, chooseEvent, finishTrial, readyTrial, startTrial } from "./controller";
import babelMode from "./index";
import { inLocalTime, sendBabelAction } from "./room";
import { EVENT_POWER } from "./eventRewards";
import { TRIAL_EXAMPLES, TRIAL_HOWTO_MS, TRIAL_LEAD_MS, TRIAL_OPTIONS, TRIAL_ROUNDS, TRIAL_TIERS, makeTrial, trialMs, trialPlayMs, trialTier, trialTotal } from "./trial";
import { BOSS_FLOOR } from "./floors";

const SLOW_TEST_MS = 60_000;

const trial = (over: Partial<BabelTrial> = {}): BabelTrial => ({
  state: "intro",
  rounds: Array.from({ length: TRIAL_ROUNDS }, () => ({ game: "intrusa" as const, letters: ["a"], options: ["x", "y"], right: 0 })),
  hits: {},
  total: 0,
  ...over,
});
const run = () => useBabelStore.getState();
const makes = (word: string, letters: string[]) => {
  const left = [...letters];
  return word.split("").every((c) => {
    const i = left.indexOf(c);
    if (i < 0) return false;
    left.splice(i, 1);
    return true;
  });
};

describe("the event's game: its questions", () => {
  const sorted = (w: string) => [...w].sort().join("");
  const check = (r: BabelTrialRound, every: Set<string>, choices = TRIAL_OPTIONS) => {
    const others = r.options.map((_, i) => i !== r.right);
    const same = r.options.map((o) => sorted(o) === sorted(r.letters?.join("") ?? ""));
    if (r.game === "desorden") {
      // (any word with exactly its letters counts; never given made)
      expect(same).not.toContain(false);
      expect(r.options).not.toContain(r.letters!.join(""));
      return;
    }
    // Four to choose from: luck alone is worth little
    expect(new Set(r.options).size).toBe(choices);
    // The made-up one, the only one that doesn't exist
    const real = r.options.map((o) => every.has(o.toLowerCase()));
    if (r.game === "existe") return expect(real).toEqual(others);
    expect(real).not.toContain(false);
    // INTRUSA: only the right one can't be made; CORRECTA, only it can; the
    // same letters: only it uses them all
    const fits = r.options.map((o) => makes(o, r.letters!));
    expect(fits).toEqual(r.game === "intrusa" ? others : others.map((o) => !o));
    if (r.game === "parejas") {
      expect(same).toEqual(others.map((o) => !o));
      expect(r.options).not.toContain(r.letters!.join(""));
    }
  };
  for (const language of ["es", "en"] as const)
    it(`the rules' examples are right (${language})`, async () => {
      const lists = await Promise.all(["kids", "easy", "medium", "hard"].map((l) => loadWordList(`${language}-${l}` as "es-easy")));
      const every = new Set([...lists.flat(), ...(await loadFullWords(language))]);
      expect(TRIAL_EXAMPLES[language].map((r) => r.game).sort()).toEqual(["correcta", "desorden", "existe", "intrusa", "parejas"]);
      for (const r of TRIAL_EXAMPLES[language]) check(r, every);
    }, SLOW_TEST_MS);
  for (const language of ["es", "en"] as const)
    for (const kids of [false, true])
      it(
        `five different ones, with one right answer (${language}${kids ? ", FÁCIL" : ""})`,
        async () => {
          const lists = await Promise.all(["kids", "easy", "medium", "hard"].map((l) => loadWordList(`${language}-${l}` as "es-easy")));
          const every = new Set([...lists.flat(), ...(await loadFullWords(language))]);
          for (let seed = 1; seed <= 16; seed++) {
            const made = (await makeTrial(language, { kids, rand: seededRng(seed) }))!;
            // One of each game
            expect(made.rounds.map((r) => r.game).sort()).toEqual(["correcta", "desorden", "existe", "intrusa", "parejas"]);
            expect(new Set(made.rounds.map((r) => r.options[r.right])).size).toBe(TRIAL_ROUNDS);
            for (const r of made.rounds) check(r, every);
          }
        },
        SLOW_TEST_MS,
      );

  it("less time than in a FIESTA, a bit more in FÁCIL", () => {
    expect(trialMs("intrusa")).toBeLessThan(intrusa.playMs({} as never, 1));
    expect(trialMs("correcta")).toBeLessThan(correcta.playMs({} as never, 1));
    expect(trialMs("existe")).toBeLessThan(existe.playMs({} as never, 1));
    expect(trialMs("desorden")).toBeLessThan(desorden.playMs({ letters: ["a", "b", "c", "d", "e"] } as never, 1));
    expect(trialMs("intrusa", true)).toBeGreaterThan(trialMs("intrusa"));
  });

  it("answering at random, silver is almost impossible and bronze one in four", () => {
    // (DESORDEN can't be guessed: four games of luck)
    const odds = (from: number) => {
      const p = 1 / TRIAL_OPTIONS;
      return [1, 4, 6, 4, 1].reduce((sum, n, k) => (k >= from ? sum + n * p ** k * (1 - p) ** (4 - k) : sum), 0);
    };
    expect(odds(TRIAL_TIERS[1])).toBeLessThan(0.27);
    expect(odds(TRIAL_TIERS[2])).toBeLessThan(0.005);
  });

  it("medals, and a room's average", () => {
    expect([0, 1, 2, 3, 4, 5].map(trialTier)).toEqual([0, 0, 1, 1, 2, 3]);
    expect(trialTotal({ hits: {} })).toBe(0);
    expect(trialTotal({ hits: { a: 5, b: 2 } })).toBe(4);
    const [y, n] = [true, false];
    expect(trialTotal({ hits: {}, answers: { a: [y, y, y, y, y], b: [y, y, n, n, n] } })).toBe(4);
    // (who left after two games counts for those two)
    expect(trialTotal({ hits: {}, answers: { a: [y, y, y, y, n], b: [y, y, null, null, null] } })).toBe(4);
    // (and one with an older app, by how many it got)
    expect(trialTotal({ hits: { b: 0 }, answers: { a: [y, y, y, y, y] } })).toBe(3);
  });
});

describe("the event's game: alone", () => {
  const at = (option: EventOption, tier: EventTier) => {
    useBabelStore.setState({
      ...INITIAL_RUN,
      phase: "event",
      floor: 6,
      coins: 20,
      eventOptions: [option],
      eventTrial: trial({ state: "over", total: TRIAL_TIERS[tier] }),
      eventTier: tier,
    });
    chooseEvent(option);
    return run();
  };
  beforeEach(() => {
    useGameStore.setState({ players: "single", role: null, gameMode: "babel", gameDifficulty: "easy", roomCode: null } as never);
  });

  it("played, its medal is kept and the rewards open", () => {
    useBabelStore.setState({ ...INITIAL_RUN, phase: "event", floor: 6, eventOptions: ["push"], eventTrial: trial() });
    finishTrial(5); // (not started yet)
    expect(run().eventTrial!.state).toBe("intro");
    startTrial();
    finishTrial(4);
    expect(run()).toMatchObject({ eventTier: 2, eventTrial: { state: "over", total: 4 } });
    chooseEvent("push");
    expect(run().push).toBe(true);
    expect(run().log[run().log.length - 1]).toMatchObject({ item: "push", tier: 2, hits: 4 });
  });

  it("normal is worse than what they gave before the test, silver the same, gold better", () => {
    const tiers = [0, 1, 2, 3] as EventTier[];
    // (what they gave before)
    expect([45, 20, 8, 1.5, 50]).toEqual(
      (["bonus", "bossWeak", "alchemy", "hotFloor", "discount"] as const).map((r) => EVENT_POWER[r][2]),
    );
    for (const [name, list] of Object.entries(EVENT_POWER))
      if (!name.startsWith("push")) for (const t of [1, 2, 3]) expect(list[t]).toBeGreaterThan(list[t - 1]);
    const letters = tiers.map((t) => EVENT_POWER.push[t] * EVENT_POWER.pushLetters[t]);
    expect(letters).toEqual([2, 3, 4, 8]);
    const life = tiers.map((tier) => {
      at("bossWeak", tier);
      return babelMode.levelConfig(BOSS_FLOOR, { difficulty: "easy" } as never).objectivePct;
    });
    for (const t of [1, 2, 3]) expect(life[t]).toBeLessThan(life[t - 1]);
    const wind = tiers.map((tier) => at("tailwind", tier));
    expect(wind.map((r) => r.cards[0].upgraded)).toEqual([false, false, false, true]);
    expect(wind.map((r) => r.coins)).toEqual([10, 15, 20, 30]);
    const deal = tiers.map((tier) => at("devilDeal", tier).cards);
    expect(deal.map((c) => c.length)).toEqual([2, 2, 2, 2]);
    expect(CARD_BY_ID[deal[0][0].id].rarity).toBe("rare");
    for (const t of [2, 3]) expect(CARD_BY_ID[deal[t][0].id].rarity).toBe("epic");
    for (const cards of deal.slice(0, 3)) expect(cards.some((c) => c.upgraded)).toBe(false);
    if (CARD_BY_ID[deal[3][0].id].upgradable) expect(deal[3][0].upgraded).toBe(true);
  });

  it("every reward it can bring is taken with every medal", () => {
    for (const option of EVENT_POOL) for (const tier of [0, 1, 2, 3] as EventTier[]) expect(at(option, tier).phase).not.toBe("event");
  });
});

describe("the event's game: in a room", () => {
  beforeEach(() => {
    useGameStore.setState({ players: "multi", role: "host", gameMode: "babel", roomCode: "ABC123", playerId: 1, hostPlays: true });
    useRoomRealtimeStore.setState({
      players: [
        { id: 1, room_id: 1, role: "host", name: "EVA", score: 0 },
        { id: 2, room_id: 1, role: "player", name: "ANA", score: 0 },
      ],
      online: { "host:1": true, "player:2": true },
    } as never);
    useBabelStore.setState({
      ...INITIAL_RUN,
      multi: true,
      captainId: 2,
      phase: "event",
      floor: 6,
      eventOptions: ["push", "discount", "bossWeak"],
      eventTrial: trial(),
    });
  });

  const answer = (right: boolean, at = run().eventTrial!.at!) => sendBabelAction({ type: "trialAnswer", at, right });

  it("game by game: everyone answers, all see the result, and whoever steers goes on", () => {
    sendBabelAction({ type: "eventVote", option: "push" });
    expect(run().eventVotes).toEqual({}); // (no votes before it ends)
    sendBabelAction({ type: "trialStart" });
    expect(run().eventTrial).toMatchObject({ state: "play", at: 0, shown: false });
    for (let i = 0; i < TRIAL_ROUNDS; i++) {
      answer(true);
      answer(false); // (only the first counts)
      expect(run().eventTrial).toMatchObject({ at: i, shown: false });
      sendBabelAction({ type: "trialNext" }); // (not before the result)
      expect(run().eventTrial!.at).toBe(i);
      answerTrial(i, i < 2, 2);
      expect(run().eventTrial).toMatchObject({ state: "play", at: i, shown: true });
      sendBabelAction({ type: "trialNext" });
    }
    expect(run()).toMatchObject({ eventTier: 2, eventTrial: { state: "over", total: 4 } });
    expect(run().voteEndsAt).toBeGreaterThan(Date.now());
    sendBabelAction({ type: "eventVote", option: "push" });
    expect(run().eventVotes).toEqual({ "1": "push" });
  });

  it("who steers can stop waiting; an answer on its way still counts, one to an earlier game doesn't", () => {
    sendBabelAction({ type: "trialStart" });
    answer(true);
    sendBabelAction({ type: "trialClose" });
    expect(run().eventTrial).toMatchObject({ at: 0, shown: true });
    answerTrial(0, true, 2);
    expect(run().eventTrial!.answers!["2"][0]).toBe(true);
    sendBabelAction({ type: "trialNext" });
    answerTrial(0, false, 2);
    expect(run().eventTrial).toMatchObject({ at: 1, shown: false });
    expect(run().eventTrial!.answers!["2"]).toEqual([true, null, null, null, null]);
  });

  it("nobody is waited for more than a while", () => {
    vi.useFakeTimers();
    sendBabelAction({ type: "trialStart" });
    vi.advanceTimersByTime(40_000);
    expect(run().eventTrial).toMatchObject({ at: 0, shown: true });
    vi.useRealTimers();
  });

  it("starts on every screen at once: when all are ready, and not before", () => {
    vi.useFakeTimers();
    sendBabelAction({ type: "trialStart" });
    expect(run().eventTrial).toMatchObject({ ready: {}, startsAt: null, goAt: Date.now() + TRIAL_HOWTO_MS });
    vi.advanceTimersByTime(3000);
    sendBabelAction({ type: "trialReady", at: 0 });
    readyTrial(1, 2); // (another game's)
    expect(run().eventTrial).toMatchObject({ ready: { "1": true }, startsAt: null });
    readyTrial(0, 2);
    const startsAt = Date.now() + TRIAL_LEAD_MS;
    expect(run().eventTrial).toMatchObject({ startsAt, shown: false });
    // …its time ends for all of them at once too, answers on their way in time
    const plays = TRIAL_LEAD_MS + trialPlayMs(run().eventTrial!.rounds[0]);
    vi.advanceTimersByTime(plays);
    expect(run().eventTrial!.shown).toBe(false);
    vi.advanceTimersByTime(2000);
    expect(run().eventTrial!.shown).toBe(true);
    // …and the next one, its rules again
    sendBabelAction({ type: "trialNext" });
    expect(run().eventTrial).toMatchObject({ at: 1, shown: false, ready: {}, startsAt: null });
    vi.useRealTimers();
  });

  it("starts without the one who isn't ready, also if the host reloads meanwhile", () => {
    vi.useFakeTimers();
    sendBabelAction({ type: "trialStart" });
    sendBabelAction({ type: "trialReady", at: 0 });
    vi.advanceTimersByTime(TRIAL_HOWTO_MS - 1000);
    armTrial(); // (what the screen does when it comes up)
    expect(vi.getTimerCount()).toBe(1);
    expect(run().eventTrial!.startsAt).toBeNull();
    vi.advanceTimersByTime(1000);
    expect(run().eventTrial!.startsAt).toBe(Date.now() + TRIAL_LEAD_MS);
    vi.useRealTimers();
  });

  it("an older app doesn't say it's ready: its answer does", () => {
    sendBabelAction({ type: "trialStart" });
    sendBabelAction({ type: "trialReady", at: 0 });
    answerTrial(0, true, 2);
    expect(run().eventTrial).toMatchObject({ shown: false });
    expect(run().eventTrial!.startsAt).toBeGreaterThan(Date.now());
  });

  it("each device has the start by its own clock", () => {
    sendBabelAction({ type: "trialStart" });
    const sent = { ...run(), eventTrial: { ...run().eventTrial!, startsAt: 5000 } };
    expect(inLocalTime(sent, 700).eventTrial).toMatchObject({ goAt: sent.eventTrial.goAt! + 700, startsAt: 5700 });
    expect(inLocalTime({ ...sent, eventTrial: { ...sent.eventTrial, startsAt: null } }, 700).eventTrial!.startsAt).toBeNull();
  });

  it("a phone with an older app plays the five on its own and says how many", () => {
    sendBabelAction({ type: "trialStart" });
    finishTrial(0, 2);
    for (let i = 0; i < TRIAL_ROUNDS; i++) {
      answer(true);
      expect(run().eventTrial!.shown).toBe(true); // (it isn't waited for)
      sendBabelAction({ type: "trialNext" });
    }
    expect(run().eventTrial).toMatchObject({ state: "over", total: 3 });
  });
});
