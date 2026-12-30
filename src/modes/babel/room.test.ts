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

import useGameStore from "../../store/useGameStore";
import useBabelStore, { INITIAL_RUN } from "../../store/useBabelStore";
import {
  PATH_COINS,
  buy,
  chooseCard,
  chooseEvent,
  closeVote,
  leaveShop,
  startNextFloor,
  completeFloor,
  continueAfterScore,
  continueAfterSummary,
  failFloor,
  rerollShop,
  shopExclusions,
  retryFloor,
  roomVoters,
  setElitePath,
  voteWinner,
} from "./controller";
import { sendBabelAction } from "./room";
import { CARDS, CARD_BY_ID, canUpgrade, computeEffects, SKIP_CARD, type OwnedCard } from "./cards";
import { BONUS_FLOOR_TIME, ELITE_TIME } from "./floors";
import { floorBasePoints, floorsPassed, legacyScore } from "./economy";

const outcome = {
  words: [],
  points: 50,
  timeLeft: 10,
  wordsFound: 5,
  wordsBeyondGoal: 1,
  perfect: false,
  errors: 0,
};

describe("BABEL rooms", () => {
  beforeEach(() => {
    useGameStore.setState({
      players: "multi",
      role: "host",
      gameMode: "babel",
      roomCode: "ABC123",
      playerId: 1,
      hostPlays: false,
    });
    useBabelStore.setState({
      ...INITIAL_RUN,
      multi: true,
      captainId: 2,
      floor: 3,
    });
  });

  it("the vote has no countdown: the captain closes it only after a while", () => {
    completeFloor({ ...outcome, goal: 40 });
    continueAfterScore();
    continueAfterSummary();
    const choice = useBabelStore.getState().choice!;
    // A card that goes to the hand (not an instant one, e.g. an extra life)
    const voted = choice.find((id) => !CARD_BY_ID[id]?.instant) ?? choice[0];
    // ANA (captain) voted, LUIS didn't: too soon to close it
    useBabelStore.setState({ votes: { "2": voted } });
    sendBabelAction({ type: "closeVote" });
    expect(useBabelStore.getState().phase).toBe("choice");
    // After the wait the host (or the captain) can close it
    useBabelStore.setState({ voteEndsAt: Date.now() - 1 });
    sendBabelAction({ type: "closeVote" });
    // Floor 3: the shop comes after the card
    expect(useBabelStore.getState().phase).toBe("shop");
    const card = CARD_BY_ID[voted];
    if (card?.instant) {
      // Every offered card was instant: it was applied, not kept
      expect(useBabelStore.getState().cards.some((c) => c.id === voted)).toBe(false);
    } else {
      expect(useBabelStore.getState().cards.some((c) => c.id === voted)).toBe(true);
    }
  });

  it("the chest and the blacksmith leave a reveal everyone sees", () => {
    const upgradable = Object.values(CARD_BY_ID).find(
      (c) => c.kind === "advantage" && !c.instant && canUpgrade({ id: c.id, upgraded: false }),
    )!;
    useBabelStore.setState({
      phase: "shop",
      coins: 100,
      cards: [{ id: upgradable.id, upgraded: false }],
      shop: [
        { key: "chest", item: "chest", price: 5 },
        { key: "blacksmith", item: "blacksmith", price: 5 },
      ],
    });
    sendBabelAction({ type: "buy", key: "chest" });
    const chest = useBabelStore.getState().reveal;
    expect(chest).toMatchObject({ n: 1, kind: "chest" });
    sendBabelAction({ type: "buy", key: "blacksmith" });
    sendBabelAction({ type: "pick", cardId: upgradable.id });
    expect(useBabelStore.getState().reveal).toEqual({
      n: 2,
      kind: "upgrade",
      card: upgradable.id,
    });
    // The host (or the captain) closes it: closed for every screen; an old
    // one (another n) changes nothing
    sendBabelAction({ type: "closeReveal", n: 1 });
    expect(useBabelStore.getState().reveal?.closed).toBeUndefined();
    sendBabelAction({ type: "closeReveal", n: 2 });
    expect(useBabelStore.getState().reveal).toMatchObject({ n: 2, closed: true });
  });

  it("in the shop anyone votes what they would buy (null takes it back)", () => {
    useBabelStore.setState({
      phase: "shop",
      shop: [{ key: "freeze", item: "freeze", price: 4 }],
    });
    useBabelStore.setState({ shopVotes: { "3": "freeze" } });
    expect(useBabelStore.getState().shopVotes).toEqual({ "3": "freeze" });
    sendBabelAction({ type: "shopVote", key: "freeze" }); // the host (id 1)
    expect(useBabelStore.getState().shopVotes).toEqual({
      "3": "freeze",
      "1": "freeze",
    });
    // The same vote again (a message that arrives twice) changes nothing
    sendBabelAction({ type: "shopVote", key: "freeze" });
    expect(useBabelStore.getState().shopVotes).toEqual({ "3": "freeze", "1": "freeze" });
    sendBabelAction({ type: "shopVote", key: null });
    expect(useBabelStore.getState().shopVotes).toEqual({ "3": "freeze" });
  });

  it("the seconds left count in the run's points; a failed floor's don't", () => {
    completeFloor({ ...outcome, goal: 40 });
    const run = useBabelStore.getState();
    // 50 letters + 10 s × 2
    expect(run.totalPoints).toBe(70);
    expect(run.results[0].goal).toBe(40);
    useBabelStore.setState({ lives: 1 });
    failFloor({ ...outcome, points: 20 });
    expect(useBabelStore.getState().totalPoints).toBe(90);
  });

  it("Ladrón: a covered word written again on a phone comes back for everyone", () => {
    useBabelStore.setState({ phase: "floor", stolenWords: ["casa", "saco"] });
    sendBabelAction({ type: "recover", word: "casa" });
    expect(useBabelStore.getState().stolenWords).toEqual(["saco"]);
    // Between floors nothing changes
    useBabelStore.setState({ phase: "choice" });
    sendBabelAction({ type: "recover", word: "saco" });
    expect(useBabelStore.getState().stolenWords).toEqual(["saco"]);
  });

  it("one-use cards stay in the hand: ×2 lives, crossed out when used", async () => {
    const { addCard } = await import("./controller");
    useBabelStore.setState({ cards: [], lives: 0 });
    addCard("secondLife");
    addCard("secondLife");
    let life = useBabelStore.getState().cards.find((c) => c.id === "secondLife");
    expect(useBabelStore.getState().lives).toBe(2);
    expect(life).toMatchObject({ count: 2, spent: 0 });
    failFloor({ ...outcome, points: 10 });
    life = useBabelStore.getState().cards.find((c) => c.id === "secondLife");
    expect(life).toMatchObject({ count: 2, spent: 1 });
    // Tijeras: kept, used with the next pact that can be cut
    addCard("scissors");
    addCard("thiefPact");
    const cards = useBabelStore.getState().cards;
    expect(cards.find((c) => c.id === "scissors")).toMatchObject({ count: 1, spent: 1 });
    expect(cards.find((c) => c.id === "thiefPact")?.power).toBe(0.5);
  });

  it("two Ecos: each doubles one advantage, the second still waits", async () => {
    const { addCard } = await import("./controller");
    useBabelStore.setState({ cards: [], echoPending: false });
    addCard("echo");
    addCard("echo");
    addCard("hourglass");
    let echo = useBabelStore.getState().cards.find((c) => c.id === "echo");
    expect(echo).toMatchObject({ count: 2, spent: 1 });
    expect(useBabelStore.getState().echoPending).toBe(true);
    addCard("hourglass");
    echo = useBabelStore.getState().cards.find((c) => c.id === "echo");
    expect(echo).toMatchObject({ count: 2, spent: 2 });
    expect(useBabelStore.getState().echoPending).toBe(false);
  });

  it("Eco doubles a strategy card too, and is used up", async () => {
    const { addCard } = await import("./controller");
    useBabelStore.setState({ cards: [], echoPending: false, scissorsPending: false });
    addCard("echo");
    addCard("fate");
    const run = useBabelStore.getState();
    expect(run.cards.find((c) => c.id === "fate")?.power).toBe(2);
    expect([run.echoPending, run.scissorsPending]).toEqual([false, false]);
  });

  it("an elite floor won: everyone votes a relic, then the rare card", () => {
    useBabelStore.setState({ elite: true, cards: [], coins: 0 });
    completeFloor(outcome);
    sendBabelAction({ type: "continue" });
    sendBabelAction({ type: "continue" });
    const relics = useBabelStore.getState().choice!;
    expect(relics).toHaveLength(3);
    expect(relics.every((id) => CARD_BY_ID[id].kind === "relic")).toBe(true);
    // (nothing to improve: no forge)
    expect(relics).not.toContain("relicForge");
    const pick = relics.includes("relicGold") ? "relicGold" : relics[0];
    useBabelStore.setState({ votes: { "2": pick } });
    const before = useBabelStore.getState().coins;
    useBabelStore.setState({ voteEndsAt: Date.now() - 1 });
    sendBabelAction({ type: "closeVote" });
    const run = useBabelStore.getState();
    if (pick === "relicGold") expect(run.coins).toBe(before + 20);
    // Then the elite's card: rare or epic, a new vote
    expect(run.phase).toBe("choice");
    expect(run.choice!.every((id) => CARD_BY_ID[id].kind !== "relic")).toBe(true);
    expect(run.choice!.every((id) => CARD_BY_ID[id].rarity !== "common")).toBe(true);
    expect(run.voteEndsAt).toBeGreaterThan(Date.now());
  });

  it("the crown stays in the hand and adds to the multiplier", () => {
    useBabelStore.setState({ cards: [], phase: "choice", choice: ["relicCrown"] });
    useBabelStore.setState({ votes: { "2": "relicCrown" }, voteEndsAt: Date.now() - 1 });
    sendBabelAction({ type: "closeVote" });
    const cards = useBabelStore.getState().cards;
    expect(computeEffects(cards).scoreMultiplier).toBeCloseTo(1.25);
  });

  it("new relics: Corona de espinas stays, Cáliz, Reloj de bronce, Tótem", () => {
    useBabelStore.setState({ cards: [], phase: "choice", choice: ["relicThorns"] });
    useBabelStore.setState({ votes: { "2": "relicThorns" }, voteEndsAt: Date.now() - 1 });
    sendBabelAction({ type: "closeVote" });
    const e = computeEffects(useBabelStore.getState().cards);
    expect(e.scoreMultiplier).toBeCloseTo(1.75);
    expect(e.objectiveDelta).toBe(5);
    for (const [id, check] of [
      ["relicChalice", () => expect(useBabelStore.getState().coins).toBe(40)],
      ["relicCrown", () => expect(useBabelStore.getState().coins).toBe(30)],
      ["relicTotem", () => expect(useBabelStore.getState().totem).toBe(true)],
    ] as const) {
      useBabelStore.setState({ coins: 20, freezes: 0, phase: "choice", choice: [id] });
      useBabelStore.setState({ votes: { "2": id }, voteEndsAt: Date.now() - 1 });
      sendBabelAction({ type: "closeVote" });
      check();
    }
  });

  it("Llave maestra: one thing of the next shop for free", () => {
    useBabelStore.setState({
      phase: "shop",
      coins: 0,
      freeItem: true,
      shop: [{ key: "f", item: "freeze", price: 6 }],
    });
    sendBabelAction({ type: "buy", key: "f" });
    const run = useBabelStore.getState();
    expect(run.freezes).toBe(1);
    expect(run.coins).toBe(0);
    expect(run.freeItem).toBe(false);
  });

  it("strategy cards: the captain chooses before the floor, and it is cleared after", () => {
    useBabelStore.setState({
      cards: [
        { id: "fate", upgraded: false },
        { id: "rightSize", upgraded: false },
      ],
      floor: 4,
    });
    completeFloor(outcome);
    useBabelStore.setState({ phase: "summary", choice: null });
    // (straight to the antesala)
    useBabelStore.getState().patch({ phase: "next", plan: { floor: 5, fate: ["dark", "fake+still"] } });
    startNextFloor();
    // Destino has to be chosen first
    expect(useBabelStore.getState().phase).toBe("next");
    sendBabelAction({ type: "plan", cardId: "fate", pick: "fake+still" });
    sendBabelAction({ type: "plan", cardId: "rightSize", pick: "more" });
    const cards = useBabelStore.getState().cards;
    expect(cards.find((c) => c.id === "fate")?.pick).toBe("fake+still");
    expect(computeEffects(cards).extraLetters).toBe(1);
    startNextFloor();
    expect(useGameStore.getState().gameMechanics.fake).toBe(true);
    expect(useGameStore.getState().gameMechanics.dark).toBe(false);
    completeFloor(outcome);
    const after = useBabelStore.getState().cards;
    // Destino's was for that floor; Medida justa's stays
    expect(after.find((c) => c.id === "fate")?.pick).toBeUndefined();
    expect(after.find((c) => c.id === "rightSize")?.pick).toBe("more");
  });

  it("Eco improved: one more use", () => {
    useBabelStore.setState({
      cards: [{ id: "echo", upgraded: false, count: 1, spent: 1 }],
      echoPending: false,
      phase: "shop",
      pendingPick: "blacksmith",
    });
    sendBabelAction({ type: "pick", cardId: "echo" });
    const run = useBabelStore.getState();
    expect(run.echoPending).toBe(true);
    expect(run.cards[0]).toMatchObject({ upgraded: true, count: 2, spent: 1 });
  });

  it("Apuesta counts floor by floor, from when it was taken", () => {
    completeFloor({ ...outcome, perfect: true });
    expect(useBabelStore.getState().results[0].bet).toBe(0);
    // (a strategy: the bet is chosen before each floor and cleared after it)
    const bet85 = () =>
      useBabelStore.setState({ cards: [{ id: "bet", upgraded: false, pick: "b85" }], floor: 2 });
    // (85 % of the floor's words: 9 of 10 wins, 8 loses)
    const ten = Array.from({ length: 10 }, (_, i) => ({ word: `w${i}`, guessed: i < 9 }));
    bet85();
    completeFloor({ ...outcome, words: ten, wordsFound: 9, perfect: false });
    expect(useBabelStore.getState().cards[0].pick).toBeUndefined();
    bet85();
    completeFloor({ ...outcome, words: ten, wordsFound: 8, perfect: false });
    // No bet: nothing
    useBabelStore.setState({ cards: [{ id: "bet", upgraded: false, pick: "pass" }], floor: 2 });
    completeFloor({ ...outcome, words: ten, wordsFound: 8, perfect: false });
    const [, won, lost, passed] = useBabelStore.getState().results;
    expect(passed.bet).toBe(0);
    const e = computeEffects([{ id: "bet", upgraded: false, pick: "b85" }]);
    expect([e.betShare, e.betWin]).toEqual([0.85, 0.5]);
    expect(computeEffects([{ id: "bet", upgraded: false, pick: "b70" }]).betWin).toBe(0.25);
    expect(computeEffects([{ id: "bet", upgraded: false, pick: "b100" }]).betWin).toBe(1);
    // The whole floor (words, climbing, time, coins, perfect bonus) ×1,5…
    expect(won.bet).toBe(Math.round(floorBasePoints(won, e) * 0.5));
    // …or ÷1,35 (85 %)
    expect(lost.bet).toBe(Math.round(floorBasePoints(lost, e) * -(1 - 1 / 1.35)));
  });

  it("a passed floor: its points (with its words), then a vote for everyone", () => {
    completeFloor(outcome);
    // Where the points come from, words and all: no summary after it
    expect(useBabelStore.getState().phase).toBe("score");
    sendBabelAction({ type: "continue" }); // the host
    const run = useBabelStore.getState();
    expect(run.phase).toBe("choice");
    expect(run.choice).toHaveLength(3);
    expect(run.voteEndsAt).toBeGreaterThan(Date.now() + 14000);
    expect(useGameStore.getState().mode).toBe("lobby");
  });

  it("most voted wins; a tie goes to the host's vote", () => {
    useBabelStore.setState({ floor: 4 });
    completeFloor(outcome);
    continueAfterScore();
    continueAfterSummary();
    const [a, b] = useBabelStore.getState().choice!;
    useBabelStore.getState().patch({ votes: { "2": a, "3": b, "1": b } });
    closeVote();
    expect(useBabelStore.getState().picked).toBe(b);
    // No stop after floor 4: the antesala, then the floor
    expect(useBabelStore.getState().phase).toBe("next");
    sendBabelAction({ type: "continue" });
    expect(useBabelStore.getState().phase).toBe("starting");
    expect(useBabelStore.getState().floor).toBe(5);
  });

  it("none of the cards: its votes count like a card's", () => {
    const vote = () => {
      useBabelStore.setState({ floor: 5, phase: "floor", coins: 0, votes: {}, picked: null });
      completeFloor(outcome);
      continueAfterScore();
      continueAfterSummary();
      return useBabelStore.getState();
    };
    const run = vote();
    const before = { coins: run.coins, cards: run.cards.length };
    expect(run.canSkip).toBe(true);
    as(2, { type: "vote", cardId: SKIP_CARD });
    as(3, { type: "vote", cardId: SKIP_CARD });
    as(1, { type: "vote", cardId: run.choice![0] });
    closeVote();
    const after = useBabelStore.getState();
    expect(after.phase).toBe("next");
    expect(after.coins).toBe(before.coins);
    expect(after.cards).toHaveLength(before.cards);
    // Written down as a choice with nothing picked
    const picks = after.log.filter((e) => e.type === "pick");
    expect(picks[picks.length - 1]).toMatchObject({ offered: run.choice });
    expect(picks[picks.length - 1].id).toBeUndefined();
    // Nobody voted: a card, never none
    for (let i = 0; i < 20; i++) {
      vote();
      closeVote();
      expect(useBabelStore.getState().picked).not.toBeNull();
    }
    // Relics, or a host with an older app: it can't be voted
    vote();
    useBabelStore.setState({ canSkip: false });
    as(2, { type: "vote", cardId: SKIP_CARD });
    expect(useBabelStore.getState().votes).toEqual({});
  });

  it("voteWinner: the most voted; a tie is the host's vote, else random or none", () => {
    const opts = ["a", "b", "c"];
    expect(voteWinner({ "2": "a", "3": "a", "1": "b" }, opts, 1)).toBe("a");
    expect(voteWinner({ "2": "a", "1": "b" }, opts, 1)).toBe("b");
    // A tie the host is not in: none (live), at random (closing)
    expect(voteWinner({ "2": "a", "3": "b" }, opts, 1)).toBeNull();
    expect(voteWinner({ "2": "a", "3": "b" }, opts, 1, () => 0.99)).toBe("b");
    expect(voteWinner({}, opts, 1)).toBeNull();
    expect(["a", "b", "c"]).toContain(voteWinner({}, opts, 1, Math.random));
  });

  /** An action as if a phone (this player) had sent it */
  const as = (id: number, action: Parameters<typeof sendBabelAction>[0]) => {
    useGameStore.setState({ playerId: id });
    sendBabelAction(action);
    useGameStore.setState({ playerId: 1 });
  };

  it("the event: everyone votes (the captain too), the most voted is taken", () => {
    useBabelStore.setState({
      floor: 6,
      phase: "event",
      eventOptions: ["hotFloor", "alchemy", "tailwind"],
      eventVotes: {},
      voteEndsAt: Date.now() + 20000,
    });
    as(2, { type: "eventVote", option: "alchemy" });
    // Only one voted, too soon: the captain can't close it yet
    as(2, { type: "closeEventVote" });
    expect(useBabelStore.getState().phase).toBe("event");
    as(3, { type: "eventVote", option: "hotFloor" });
    // A tie: the host's vote decides
    sendBabelAction({ type: "eventVote", option: "hotFloor" });
    as(2, { type: "closeEventVote" });
    const run = useBabelStore.getState();
    expect(run.phase).toBe("next");
    expect(run.hotFloor).toBe(true);
  });

  it("the crossroads: everyone votes a path, the most voted is taken", () => {
    useBabelStore.setState({ floor: 3, phase: "next", eliteNext: null, pathVotes: {} });
    as(2, { type: "pathVote", elite: true });
    expect(useBabelStore.getState().eliteNext).toBe(true);
    // A tie without the host: no path yet
    as(3, { type: "pathVote", elite: false });
    expect(useBabelStore.getState().eliteNext).toBeNull();
    // The host breaks it
    sendBabelAction({ type: "pathVote", elite: false });
    expect(useBabelStore.getState().eliteNext).toBe(false);
    // Taken back: the tie again
    sendBabelAction({ type: "pathVote", elite: null });
    expect(useBabelStore.getState().eliteNext).toBeNull();
  });

  it("votes arrive as actions; only the captain uses the powers", () => {
    completeFloor(outcome);
    continueAfterScore();
    continueAfterSummary();
    const [a] = useBabelStore.getState().choice!;
    sendBabelAction({ type: "vote", cardId: a });
    expect(useBabelStore.getState().votes["1"]).toBe(a);
    expect(roomVoters().map((p) => p.id)).toEqual([2, 3]);
  });
});

describe("BABEL alone: extra life and the event", () => {
  beforeEach(() => {
    useGameStore.setState({
      players: "single",
      role: null,
      gameMode: "babel",
      playerId: null,
    });
    useBabelStore.setState({ ...INITIAL_RUN, floor: 4, lives: 1, coins: 3 });
  });

  it("a failed floor with a life shows its screen, then the same floor", () => {
    failFloor(outcome);
    expect(useBabelStore.getState().phase).toBe("life");
    expect(useBabelStore.getState().lives).toBe(0);
    expect(useGameStore.getState().mode).toBe("life");
    retryFloor();
    expect(useBabelStore.getState().phase).toBe("floor");
    expect(useBabelStore.getState().floor).toBe(4);
    expect(useGameStore.getState().mode).toBe("loading");
  });

  it("after floor 6: card, event (coins added), antesala, floor 7", () => {
    useBabelStore.setState({ phase: "summary", floor: 6 });
    continueAfterSummary();
    expect(useBabelStore.getState().phase).toBe("choice");
    chooseCard(useBabelStore.getState().choice![0]);
    expect(useBabelStore.getState().phase).toBe("event");
    // Three of the ten rewards, all different
    const offered = useBabelStore.getState().eventOptions!;
    expect(offered).toHaveLength(3);
    expect(new Set(offered).size).toBe(3);
    // Its game first: no reward while it's still to be played
    expect(useBabelStore.getState().eventTrial?.state).toBe("loading");
    useBabelStore.setState({ eventOptions: ["devilDeal", "grace", "bonus"], coins: 12 });
    chooseEvent("devilDeal");
    expect(useBabelStore.getState().phase).toBe("event");
    useBabelStore.setState({ eventTrial: null });
    // Not one it didn't offer
    chooseEvent("discount");
    expect(useBabelStore.getState().phase).toBe("event");
    const before = useBabelStore.getState().cards.length;
    chooseEvent("devilDeal");
    // Trato del diablo: an epic advantage and a pact
    const got = useBabelStore.getState().cards.slice(before).map((c) => CARD_BY_ID[c.id]);
    expect(got.map((c) => c.kind)).toEqual(["advantage", "pact"]);
    expect(got[0].rarity).toBe("epic");
    // Its window, on every screen: the two that came out
    expect(useBabelStore.getState().reveal).toMatchObject({ kind: "pick", card: got[0].id, pact: got[1].id });
    // It costs nothing (a pact that gives coins when taken, Hipoteca, adds them)
    const onPick = got.reduce((n, c) => n + (c.coinsOnPick ?? 0), 0);
    expect(useBabelStore.getState().coins).toBe(12 + onPick);
    expect(useBabelStore.getState().phase).toBe("next");
    expect(useGameStore.getState().mode).toBe("next");
    startNextFloor();
    expect(useBabelStore.getState().floor).toBe(7);
  });

  it("the event's extra floor: same floor number, short, no card after it", () => {
    useBabelStore.setState({ phase: "event", floor: 6, eventOptions: ["bonus", "grace", "golden"] });
    chooseEvent("bonus");
    const run = useBabelStore.getState();
    expect(run.bonusFloor).toBe(true);
    expect(run.floor).toBe(6);
    expect(run.phase).toBe("floor");
    expect(useGameStore.getState().gameTime).toBe(BONUS_FLOOR_TIME);
    // Failing it costs nothing: no life used, on to the antesala
    failFloor(outcome);
    expect(useBabelStore.getState().lives).toBe(1);
    expect(useBabelStore.getState().phase).toBe("next");
    expect(useBabelStore.getState().bonusFloor).toBe(false);
    // It doesn't count as a floor climbed
    expect(floorsPassed(useBabelStore.getState().results)).toBe(0);
    startNextFloor();
    expect(useBabelStore.getState().floor).toBe(7);
  });

  it("event trades: Alquimia (coins → points), Sacrificio (lives → multiplier)", () => {
    const last = { floor: 6, points: 100, timeLeft: 10, wordsFound: 8, wordsBeyondGoal: 0, perfect: false, boss: false, coins: 3, passed: true };
    useBabelStore.setState({
      phase: "event",
      floor: 6,
      coins: 10,
      lives: 2,
      results: [last],
      eventOptions: ["alchemy", "sacrifice", "golden"],
    });
    chooseEvent("alchemy");
    expect(useBabelStore.getState().coins).toBe(0);
    expect(useBabelStore.getState().results[0].points).toBe(100 + 10 * 8);
    useBabelStore.setState({ phase: "event", eventOptions: ["alchemy", "sacrifice", "golden"] });
    chooseEvent("sacrifice");
    const run = useBabelStore.getState();
    expect(run.lives).toBe(0);
    // (2 lives × 0,75)
    expect(computeEffects(run.cards).scoreMultiplier).toBeCloseTo(2.5);
  });

  it("the shop opens after floor 3's card, then the antesala", () => {
    useBabelStore.setState({ phase: "summary", floor: 3 });
    continueAfterSummary();
    chooseCard(useBabelStore.getState().choice![0]);
    expect(useBabelStore.getState().phase).toBe("shop");
    leaveShop();
    expect(useBabelStore.getState().phase).toBe("next");
  });

  it("Comodín: two cards from the same choice", () => {
    useBabelStore.setState({
      phase: "summary",
      floor: 4,
      wildcardPending: true,
    });
    continueAfterSummary();
    const [a, b] = useBabelStore.getState().choice!;
    chooseCard(a);
    expect(useBabelStore.getState().phase).toBe("choice");
    expect(useBabelStore.getState().choice).not.toContain(a);
    chooseCard(b);
    expect(useBabelStore.getState().phase).toBe("next");
    expect(useBabelStore.getState().cards.map((c) => c.id)).toEqual(expect.arrayContaining([a, b]));
  });

  it("Sin red: the extra lives don't save the floor", () => {
    useBabelStore.setState({ cards: [{ id: "noLives", upgraded: false }] });
    failFloor(outcome);
    expect(useBabelStore.getState().phase).toBe("finished");
  });
});

describe("BABEL crossroads: elite floors", () => {
  beforeEach(() => {
    useGameStore.setState({
      players: "single",
      role: null,
      gameMode: "babel",
      playerId: null,
      gameDifficulty: "medium",
    });
    useBabelStore.setState({ ...INITIAL_RUN, floor: 3, phase: "next", lives: 0, coins: 0 });
  });

  it("Escalera: the floor skipped counts as passed, with your best one's points", () => {
    const played = (floor: number, points: number) => ({
      floor, points, timeLeft: 5, wordsFound: 9, wordsBeyondGoal: 0, perfect: false, boss: false, coins: 2, passed: true, pactMultiplier: 1,
    });
    useBabelStore.setState({ skipNext: true, results: [played(1, 80), played(2, 210), played(3, 120)] });
    startNextFloor();
    const run = useBabelStore.getState();
    expect(run.floor).toBe(5);
    expect(run.results.at(-1)).toMatchObject({ floor: 4, points: 210, passed: true, pactMultiplier: 1 });
    // (without its multiplier the whole run counted the old way)
    expect(legacyScore(run.results)).toBe(false);
  });

  it("the elite path: less time; passed, a bonus (it stacks) and rare cards", () => {
    // A crossroads doesn't start until a path is chosen
    startNextFloor();
    expect(useBabelStore.getState().phase).toBe("next");
    setElitePath(false);
    startNextFloor();
    const normalTime = useGameStore.getState().gameTime;
    useBabelStore.setState({ floor: 3, phase: "next" });
    // Only on a crossroads floor
    setElitePath(true);
    expect(useBabelStore.getState().eliteNext).toBe(true);
    // First the elite's screen (what it does), then the floor
    startNextFloor();
    expect(useBabelStore.getState().floorIntro).toBe(true);
    expect(useBabelStore.getState().phase).toBe("next");
    startNextFloor();
    expect(useBabelStore.getState().floorIntro).toBe(false);
    expect(useBabelStore.getState().elite).toBe(true);
    expect(useGameStore.getState().gameTime).toBe(Math.round(normalTime * ELITE_TIME));
    completeFloor(outcome);
    const run = useBabelStore.getState();
    expect(run.elite).toBe(false);
    expect(run.relicPending).toBe(true);
    continueAfterScore();
    continueAfterSummary();
    // First the relics (a solo run picks straight away)
    expect(useBabelStore.getState().choice!.every((id) => CARD_BY_ID[id].kind === "relic")).toBe(
      true,
    );
    chooseCard(useBabelStore.getState().choice![0]);
    const choice = useBabelStore.getState().choice!;
    expect(choice.every((id) => CARD_BY_ID[id].rarity !== "common")).toBe(true);
    // A normal floor after it: no elite, a normal choice again possible
    expect(useBabelStore.getState().eliteReward).toBe(false);
  });

  const passNormal = (cards: OwnedCard[], floor = 4) => {
    useBabelStore.setState({ floor, phase: "floor", cards, elite: false, coins: 0, results: [], log: [] });
    completeFloor(outcome);
    useBabelStore.setState({ coins: 0 });
    continueAfterScore();
    return useBabelStore.getState();
  };

  it("the normal path: one of your cards improved for free, then the card choice", () => {
    // (a card that already is improved can't be again)
    const run = passNormal([
      { id: "hourglass", upgraded: false },
      { id: "greed", upgraded: false },
      { id: "fate", upgraded: false },
      { id: "shorties", upgraded: true },
    ]);
    expect([run.phase, run.forging, run.canSkip]).toEqual(["choice", true, false]);
    expect(run.choice).toEqual(["hourglass", "greed", "fate"]);
    chooseCard("greed");
    const after = useBabelStore.getState();
    expect(after.cards.find((c) => c.id === "greed")?.upgraded).toBe(true);
    expect(after.cards.find((c) => c.id === "hourglass")?.upgraded).toBe(false);
    expect(after.cards).toHaveLength(4);
    expect(after.reveal).toMatchObject({ kind: "upgrade", card: "greed" });
    expect(after.log.at(-1)).toMatchObject({ type: "upgrade", item: "path", id: "greed", floor: 4 });
    // Now the usual three cards, which can be turned down
    expect([after.phase, after.forging, after.canSkip]).toEqual(["choice", false, true]);
    expect(after.choice).toHaveLength(3);
    expect(after.choice).not.toContain("greed");
  });

  it("the normal path with nothing to improve: coins; other floors, nothing", () => {
    const run = passNormal([{ id: "fate", upgraded: true }]);
    expect([run.phase, run.forging, run.coins]).toEqual(["choice", false, PATH_COINS]);
    const other = passNormal([{ id: "hourglass", upgraded: false }], 5);
    expect([other.phase, other.forging, other.coins]).toEqual(["choice", false, 0]);
  });

  it("Destino's harder set: its words +25 %, on their own line", () => {
    useBabelStore.setState({
      floor: 5,
      phase: "floor",
      results: [],
      cards: [{ id: "fate", upgraded: false, pick: "dark+still!" }],
    });
    completeFloor(outcome);
    const last = useBabelStore.getState().results.at(-1)!;
    expect(last.points).toBe(63);
    expect(last.pointsFrom?.extra.fate).toBe(13);
    // (chosen again before the next floor)
    expect(useBabelStore.getState().cards[0].pick).toBeUndefined();
  });

  it("one extra life a shop, also after a reroll; the second of the run at 30", () => {
    const life = () => useBabelStore.getState().shop?.find((o) => o.item === "extraLife");
    useBabelStore.setState({
      floor: 3,
      phase: "shop",
      coins: 500,
      log: [],
      cards: [],
      shop: [{ key: "extraLife", item: "extraLife", price: 16 }],
    });
    buy("extraLife");
    expect(useBabelStore.getState().lives).toBe(1);
    for (let i = 0; i < 30; i++) {
      rerollShop();
      expect(life()).toBeUndefined();
      useBabelStore.setState({ coins: 500 });
    }
    // The last shop: it comes again (not always), dearer
    useBabelStore.setState({ floor: 9 });
    let seen = 0;
    for (let i = 0; i < 40; i++) {
      rerollShop();
      if (life()) {
        seen++;
        expect(life()).toMatchObject({ price: 30, again: true });
      }
      useBabelStore.setState({ coins: 500 });
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("Purista never in the last shop, nor from its Trueque: it would be a ×2 for nothing", () => {
    expect(shopExclusions(3)).not.toContain("purist");
    expect(shopExclusions(9)).toContain("purist");
    // Every other pact seen: still not Purista
    const seen = CARDS.filter((c) => c.id !== "purist").map((c) => `card:${c.id}`);
    for (let i = 0; i < 60; i++) {
      useBabelStore.setState({ floor: 9, phase: "shop", coins: 500, cards: [], shop: [], seenShop: seen });
      rerollShop();
      expect(useBabelStore.getState().shop!.some((o) => o.cardId === "purist")).toBe(false);
    }
  });

  it("no crossroads on other floors; an elite's points ×1,5", () => {
    useBabelStore.setState({ floor: 4 });
    setElitePath(true);
    expect(useBabelStore.getState().eliteNext).toBe(null);
    useBabelStore.setState({
      floor: 7,
      phase: "next",
      eliteNext: true,
      cards: [{ id: "bonusTime", upgraded: false, power: 1 }],
    });
    startNextFloor();
    useBabelStore.setState({ elite: true, results: [] });
    completeFloor(outcome);
    // A passed elite floor: its points ×1,5, on their own line
    const last = useBabelStore.getState().results.at(-1)!;
    expect(last.points).toBe(75);
    expect(last.pointsFrom?.extra.eliteFloor).toBe(25);
    // (a bonus from an older run still counts)
    expect(computeEffects(useBabelStore.getState().cards).timeBonus).toBe(3);
  });
});
