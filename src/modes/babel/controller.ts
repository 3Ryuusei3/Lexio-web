/**
 * BABEL flow: floor → card choice → (shop after 5 and 9) → next floor …
 * → boss (10) → end. Moves both stores (the game's and the run's) and the
 * screen. Screens call these functions; they hold no rules themselves.
 */
import { soloPlayName } from "../../utils/soloName";

import { groupSize } from "../groupGoal";
import useGameStore from "../../store/useGameStore";
import useBabelStore, {
  INITIAL_RUN,
  type BabelRunState,
  type BabelFx,
  type BabelLogEntry,
  type BabelTrial,
  type EventOption,
} from "../../store/useBabelStore";
import { insertRunScore } from "../../services/runScores";
import { finishRoundToLobby, finishRoundToLost, withRetry } from "../../services/multiplayer";
import { pickLeader } from "../../realtime/roomLeader";
import { roomRealtime, useRoomRealtimeStore } from "../../realtime/roomRealtime";
import type Word from "../../types/Word";
import { VOTE_MS, isRoomHost, isRoomRun, setBabelActionHandler, type BabelAction } from "./room";

import {
  BET_PICKS,
  CARD_BY_ID,
  CARDS,
  canUpgrade,
  computeEffects,
  floorEffects,
  PLAN_CARDS,
  PLAN_PER_FLOOR,
  RELIC_CHALICE_MAX,
  RELIC_CHALICE_MIN,
  RELIC_CROWN_COINS,
  RETIRED_CARDS,
  RELIC_CLOCK,
  conflictsWith,
  drawCard,
  drawChoice,
  needsFamily,
  isInstant,
  RELIC_CHOICE,
  RELIC_GOLD,
  RELIC_IDS,
  SKIP_CARD,
  unspent,
  type OwnedCard,
  type Rarity,
  sourceCard,
  tamerChallenges,
} from "./cards";
import { PLAIN_TIER, eventPower } from "./eventRewards";
import { TRIAL_HOWTO_MS, TRIAL_LEAD_MS, TRIAL_ROUNDS, hasAnswered, makeTrial, trialEndsAt, trialTier, trialTotal } from "./trial";
import { drawMinions, minionOf, randomBossId, type BossId } from "./bosses";
import { giftKey } from "./gifts";
import type { MechanicKey } from "../types";
import { hostPlaysNow } from "../../hooks/useHostPlays";
import { sfx } from "../../utils/sfx";

/** The run's boss (every one, alone and in rooms) */
const bossFor = (exclude: BossId[] = []) => randomBossId(exclude);
/** A new run's tower: its boss, and whose minions are on the way */
const newTower = () => {
  const bossId = bossFor();
  return { bossId, minions: drawMinions(bossId) };
};
import {
  BONUS_FLOOR_POINTS,
  BOSS_FLOOR,
  canHaveLongWords,
  ELITE_FLOORS,
  ELITE_POINTS,
  ELITE_TIME,
  EVENT_AFTER_FLOORS,
  shopAfter,
  SHOP_AFTER_FLOORS,
  drawFloorMechanics,
  swapCovers,
  eliteTier,
  challengePool,
  fateOptions,
  floorTime,
  NO_MECHANICS,
  takenFloors,
} from "./floors";
import {
  computeScore,
  runPoints,
  floorBasePoints,
  floorBet,
  floorCoinsParts,
  floorPerfection,
  PERFECT_ELITE_SHARE,
  floorTimeBonus,
  generateShop,
  offerSeenKey,
  interestCoins,
  openChest,
  rerollPrice,
  shopLifeChance,
  type FloorPointsFrom,
  type FloorResult,
  type ShopOffer,
} from "./economy";
import { addGains, floorCoinsByCard } from "./cardGains";
import { getPlayLanguage } from "../../i18n/playLanguage";

export const FREEZE_SECONDS = 10;
/** Tragaperras: between 0 and this many coins */
export const JACKPOT_MAX = 15;

/** Pauses the floor's clock for `seconds` (Congelar): its start moves
 *  on and, meanwhile, it shows the time it had */
export const pauseClock = (seconds: number, timeLeftMs: number) => {
  const run = useBabelStore.getState();
  const now = Date.now();
  run.patch({
    freezeShiftMs: run.freezeShiftMs + seconds * 1000,
    frozenUntil: Math.max(now, run.frozenUntil) + seconds * 1000,
    frozenLeftMs: now < run.frozenUntil ? run.frozenLeftMs : timeLeftMs,
  });
};

const effects = () => computeEffects(useBabelStore.getState().cards);
/** The shop's effects: Rebajas (event) cuts its prices */
const shopEffects = () => {
  const e = effects();
  return useBabelStore.getState().shopDiscount
    ? { ...e, shopPriceFactor: e.shopPriceFactor * (1 - eventPower("discount", useBabelStore.getState().eventTier) / 100) }
    : e;
};

/** Lingote: +× this for every few coins a floor starts with */
export const INGOT_STEP = 0.05;
/** Lingote: at most this much a floor · Corazón de piedra: lives counted
 *  at most (holding coins or lives pays, up to a point) */
export const INGOT_MAX = 0.3;
/** Corazón de piedra: no cap since December 2026 */
export const STONEHEART_MAX_LIVES = Infinity;

/** Temerario's seconds a challenge (negative; 0 without it): apart from
 *  Vértigo mejorado's, so each chip shows its own card */
const daredevilSeconds = (cards: OwnedCard[]) => {
  const o = cards.find((c) => c.id === "daredevil");
  return o ? -Math.round(4 * (o.power ?? 1)) : 0;
};

/** Vértigo on the boss's floor: its challenges more (none the cards take
 *  away or force already) */
const bossExtraMechanics = (e: ReturnType<typeof effects>, n: number) => {
  const pool = challengePool(BOSS_FLOOR).filter(
    (m) => !e.removeMechanics.includes(m) && !e.forceMechanics.includes(m),
  );
  const out: MechanicKey[] = [];
  const left = [...pool];
  while (out.length < n && left.length) out.push(left.splice(Math.floor(Math.random() * left.length), 1)[0]);
  return out;
};

/** Sets the floor up (time, challenges, level) without changing screen */
const prepareFloor = (floor: number, fresh = true) => {
  const run = useBabelStore.getState();
  const game = useGameStore.getState();
  // (Tijeras: some pacts only on odd floors)
  const e = floorEffects(effects(), floor);
  // Interés: a share of your coins when a new floor starts
  // (what the cards give or take as the floor starts: shown once the board
  // is in, see BabelFxLayer)
  const startFx: Omit<BabelFx, "id">[] = [];
  if (fresh && floor > 1) {
    const have = useBabelStore.getState().coins;
    const gain = interestCoins(have, e);
    // (old elite bonus: coins every floor, coinsPerFloor < 0)
    const due = e.coinsPerFloor;
    const coins = Math.max(0, have + gain - due);
    if (coins !== have) run.patch({ coins });
    const paid = Math.min(Math.max(0, due), have + gain);
    if (gain > 0) startFx.push({ kind: "coins", amount: gain, card: "interest", start: true });
    // Forjador: a harder letter, coins as its floor starts
    const forged = e.boardLetter ? forgeCoins(e.boardLetter, { up: e.forgeUp, k: e.forgeFactor }) : 0;
    if (forged > 0) {
      useBabelStore.getState().patch({ coins: useBabelStore.getState().coins + forged });
      startFx.push({ kind: "coins", amount: forged, card: "wordForge", start: true });
    }
    if (paid > 0) startFx.push({ kind: "coins", amount: -paid, card: "mortgage", start: true });
  }
  // Paraguas: this floor without challenges (the pacts' ones stay)
  const umbrella = fresh && useBabelStore.getState().umbrellaPending;
  const isBoss = floor >= BOSS_FLOOR;
  const bossId = isBoss && !run.bossId ? bossFor() : run.bossId;
  game.setLevel(floor);
  game.setLevelsToAdvance(0);
  game.setLastLevelWords([]);
  const bonus = run.bonusFloor;
  // Elite floor (crossroads): less time (and its boss's power, see
  // useBabelFloor; it used to be one challenge more)
  const elite = run.elite && !bonus && !isBoss;
  // Cansancio mejorado: not on an elite floor nor the boss
  const time = floorTime(
    floor,
    game.gameDifficulty,
    e.fatigueSparesBig && (elite || isBoss) ? { ...e, fatigueSeconds: 0 } : e,
    run.carriedSeconds + run.extraTime,
    groupSize(),
  );
  // (what each of your cards did to that clock: cardGains.ts)
  const clockCards: Record<string, number> = {};
  if (!bonus) {
    for (const c of run.cards) {
      const without = floorEffects(computeEffects(run.cards.filter((o) => o !== c)), floor);
      const bare = floorTime(floor, game.gameDifficulty, without, run.carriedSeconds + run.extraTime, groupSize());
      const n = Math.round((time - bare) * (elite ? ELITE_TIME : 1));
      if (n) clockCards[c.id] = n;
    }
  }
  const drawn =
    isBoss || umbrella || bonus
      ? {
          ...NO_MECHANICS,
          ...Object.fromEntries(e.forceMechanics.map((m) => [m, true])),
          // Vértigo: the boss gets its challenge more too
          ...(isBoss && e.bossExtraChallenges > 0
            ? Object.fromEntries(
                bossExtraMechanics(e, e.bossExtraChallenges).map((m) => [m, true]),
              )
            : {}),
        }
      : drawFloorMechanics(floor, game.gameDifficulty, e);
  const power = isBoss ? run.bossId : elite ? minionOf(run.bossId, run.minions, eliteTier(floor)) : null;
  const mechanics = power === "blackout" ? swapCovers(drawn, floor, e) : drawn;
  const challenges = Object.values(mechanics).filter((on) => on === true).length;
  // Vértigo mejorado: seconds for each challenge of the floor · Temerario:
  // seconds less for each one (apart: each chip shows its card)
  const daredevilLoss = daredevilSeconds(run.cards) * challenges;
  const vertigoSeconds = (e.secondsPerChallenge - daredevilSeconds(run.cards)) * challenges;
  const challengeSeconds = e.secondsPerChallenge * challenges;
  // Fénix: a failed floor played again, seconds more
  const phoenix = !fresh && run.phoenixRetry ? e.phoenixSeconds : 0;
  game.setGameTime(
    (bonus ? eventPower("bonus", run.eventTier) : elite ? Math.round(time * ELITE_TIME) : time) +
      challengeSeconds +
      phoenix,
  );
  game.setGameMechanics(mechanics);
  if (vertigoSeconds > 0) {
    startFx.push({ kind: "seconds", amount: vertigoSeconds, card: "vertigo", start: true });
  }
  if (daredevilLoss < 0) {
    startFx.push({ kind: "seconds", amount: daredevilLoss, card: "daredevil", start: true });
  }
  if (phoenix > 0) {
    const card = sourceCard(useBabelStore.getState().cards, "phoenix");
    startFx.push({ kind: "seconds", amount: phoenix, card, start: true });
  }
  // Temerario mejorado: coins for each challenge
  const challengeCoins = fresh && !bonus ? e.challengeCoins * challenges : 0;
  if (challengeCoins > 0) {
    const r = useBabelStore.getState();
    r.patch({ coins: r.coins + challengeCoins });
    startFx.push({ kind: "coins", amount: challengeCoins, card: "daredevil", start: true });
  }
  // Lingote, Corazón de piedra: this floor's multiplier, from the coins and
  // lives it starts with · Mecenas: hint letters from the coins
  const startCoins = useBabelStore.getState().coins;
  const livesWork = !e.noLives || e.firstLifeWorks;
  const floorMult =
    Math.round(
      ((e.ingotEvery ? Math.min(INGOT_MAX, Math.floor(startCoins / e.ingotEvery) * INGOT_STEP) : 0) +
        (livesWork
          ? e.livesMultiplier * Math.min(STONEHEART_MAX_LIVES, useBabelStore.getState().lives)
          : 0)) *
        100,
    ) / 100;
  const patronHints = e.patronEvery
    ? Math.min(e.patronMax, Math.floor(startCoins / e.patronEvery))
    : 0;
  if (umbrella) useBabelStore.getState().patch({ umbrellaPending: false });
  useBabelStore.getState().patch({
    floor,
    bossId,
    floorMult,
    patronHints,
    floorWithheld: 0,
    // (LEXIO: a fresh bar every floor)
    lexio: null,
    floorLexio: 0,
    floorLexioBy: {},
    floorFever: 0,
    wordScores: {},
    carriedSeconds: 0,
    floorBonus: 0,
    floorPoints: 0,
    floorPointsBy: {},
    floorSecondsBy: { ...clockCards, ...gainsOf(startFx, "seconds") },
    floorCoinsBy: gainsOf(startFx, "coins"),
    stolenWords: [],
    thiefWarn: null,
    coldWords: [],
    combo: 0,
    lastWord: null,
    streakTimes: [],
    crescendo: 0,
    crescendoAt: 0,
    fx: stampFx(startFx),
    liveCoins: 0,
    bossHeal: 0,
    bossGuard: null,
    guardSettled: [],
    growWarn: false,
    floorErrors: 0,
    freezeShiftMs: 0,
    frozenUntil: 0,
    frozenLeftMs: 0,
    revealedWords: [],
    goldenWord: null,
    targetWords: null,
    goldHints: [],
    lifeline: [],
    gifts: [],
    giftTaps: isRoomRun() ? {} : null,
    pushedWords: null,
    specialTiles: null,
  });
};

/** The seconds or coins of these chips, card by card */
const gainsOf = (fx: Omit<BabelFx, "id">[], kind: BabelFx["kind"]): Record<string, number> => {
  const by: Record<string, number> = {};
  for (const f of fx) if (f.kind === kind && f.card) by[f.card] = (by[f.card] ?? 0) + f.amount;
  return by;
};

/** Next floor. Rooms: the host's "starting" screen picks the word and starts
 *  the round in the database (everyone goes to the countdown from there) */
const goToFloor = (floor: number, fresh = true) => {
  // Escalera: the floor is skipped, never the boss's. It counts as passed,
  // with the points of your best one (none until 30 December 2026: nobody
  // bought it; and, saved without its multiplier, it made the whole run
  // count the old way, legacyScore)
  const run = useBabelStore.getState();
  if (fresh && run.skipNext && floor < BOSS_FLOOR) {
    const points = Math.max(
      0,
      ...run.results.filter((r) => r.passed && !r.bonus).map((r) => r.points),
    );
    const skipped: FloorResult = {
      floor,
      points,
      timeLeft: 0,
      wordsFound: 0,
      wordsBeyondGoal: 0,
      perfect: false,
      boss: false,
      coins: 0,
      passed: true,
      pactMultiplier: effects().scoreMultiplier,
    };
    useGameStore.getState().setTotalPoints((p) => p + points);
    run.patch({
      skipNext: false,
      totalPoints: run.totalPoints + points,
      results: [...run.results, skipped],
      notice: `skipped:${floor}`,
    });
    goToFloor(floor + 1);
    return;
  }
  prepareFloor(floor, fresh);
  if (isRoomRun()) {
    useBabelStore.getState().patch({ phase: "starting" });
    useGameStore.getState().setMode("lobby");
    return;
  }
  useBabelStore.getState().patch({ phase: "floor" });
  useGameStore.getState().setMode("loading");
};

/** Room: the floor's round is over in the database (players leave the game
 *  screen); the run's screen comes from its phase */
const endRoomRound = () => {
  const { roomCode } = useGameStore.getState();
  if (!roomCode) return;
  void withRetry(() => finishRoundToLobby(roomCode)).then(() => roomRealtime.resync());
};

/** New run from the start screen */
export const startBabelRun = () => {
  const game = useGameStore.getState();
  useBabelStore.getState().reset();
  // The boss is known from the start (the Sage can change it)
  // (its welcome first, before floor 1's countdown: see GameLoading)
  useBabelStore.getState().patch({ ...newTower(), welcome: true });
  game.setGameMode("babel");
  game.setPlayers("single");
  game.setTotalPoints(0);
  game.setNumberOfRounds(0);
  game.setNumberOfPerfectRounds(0);
  game.setPreviousRoundsWords([]);
  goToFloor(1);
};

/**
 * Room host, from the waiting room: a new shared run on floor 1 (the room
 * screen then starts the round with the word it already picked).
 */
export const prepareBabelRoomRun = () => {
  const game = useGameStore.getState();
  const { captainId, captainAway } = useBabelStore.getState();
  useBabelStore.getState().reset();
  useBabelStore.getState().patch({
    multi: true,
    captainId,
    captainAway,
    ...newTower(),
    phase: "floor",
  });
  game.setTotalPoints(0);
  game.setNumberOfRounds(0);
  game.setNumberOfPerfectRounds(0);
  game.setPreviousRoundsWords([]);
  prepareFloor(1);
};

/** Ladrón: a covered word written again (host / solo; phones ask) */
export const recoverStolenWord = (word: string) => {
  const run = useBabelStore.getState();
  if (!run.stolenWords.includes(word)) return;
  run.patch({ stolenWords: run.stolenWords.filter((w) => w !== word) });
  // Ladrón mejorado: seconds and a coin for writing it again
  const e = effects();
  if (e.recoverSeconds || e.recoverCoins) {
    const now = useBabelStore.getState();
    now.patch({
      floorBonus: now.floorBonus + e.recoverSeconds,
      coins: now.coins + e.recoverCoins,
      floorSecondsBy: addGains(now.floorSecondsBy, { thiefPact: e.recoverSeconds }),
      floorCoinsBy: addGains(now.floorCoinsBy, { thiefPact: e.recoverCoins }),
    });
    pushFx([
      ...(e.recoverSeconds
        ? [{ kind: "seconds" as const, amount: e.recoverSeconds, word, card: "thiefPact" }]
        : []),
      ...(e.recoverCoins
        ? [{ kind: "coins" as const, amount: e.recoverCoins, word, card: "thiefPact" }]
        : []),
    ]);
  }
};

/** Something to show flying on every screen (host / solo) */
const FX_KEPT = 12;
let fxSeq = 0;
/** (the id says when: its first digits are Date.now()) */
function stampFx(items: Omit<BabelFx, "id">[]): BabelFx[] {
  return items.map((it) => ({ ...it, id: Date.now() * 100 + (fxSeq++ % 100) }));
}
export const pushFx = (items: Omit<BabelFx, "id">[]) => {
  if (items.length === 0) return;
  const run = useBabelStore.getState();
  run.patch({ fx: [...run.fx, ...stampFx(items)].slice(-FX_KEPT) });
};

export interface FloorOutcome {
  /** The floor's words (found or not), for the summary */
  words: Word[];
  points: number;
  timeLeft: number;
  wordsFound: number;
  wordsBeyondGoal: number;
  perfect: boolean;
  errors: number;
  /** Points needed to pass the floor */
  goal?: number;
  /** Words of 6+ letters found (Cosecha) */
  longWordsFound?: number;
  /** Where the points came from (letters, each card) */
  pointsFrom?: FloorPointsFrom;
}

const recordFloor = (o: FloorOutcome, passed: boolean): FloorResult => {
  const run = useBabelStore.getState();
  const game = useGameStore.getState();
  const e = effects();
  const isBoss = run.floor >= BOSS_FLOOR;
  // (Coleccionista: the floor's challenges)
  const challenges = Object.values(game.gameMechanics ?? {}).filter((on) => on === true).length;
  // (Domador mejorado's coins: the boss counts as challenges too)
  const paidChallenges = e.tamerPerChallenge ? tamerChallenges(challenges, isBoss) : challenges;
  const coinParts = floorCoinsParts({ ...o, challenges: paidChallenges }, e);
  const coins = passed ? coinParts.total : 0;
  // Austero: the words past its first ones counted for the goal, not here
  const withheld = run.floorWithheld ?? 0;
  // The event's extra floor: its word points count double · Piso en
  // llamas: the next floor's ×1,5 · a passed elite floor: ×1,5 too
  const hot = run.hotFloor && !run.bonusFloor;
  const eliteWin = passed && run.elite && !run.bonusFloor && !isBoss;
  const extras: Record<string, number> = {};
  if (run.bonusFloor) extras.bonusFloor = o.points * (BONUS_FLOOR_POINTS - 1);
  else if (hot) extras.hotFloor = Math.round(o.points * (eventPower("hotFloor", run.eventTier) - 1));
  if (eliteWin) extras.eliteFloor = Math.round(o.points * (ELITE_POINTS - 1));
  // Destino's harder set: its words +25 %
  if (passed && !run.bonusFloor && e.fateBonus) extras.fate = Math.round(o.points * e.fateBonus);
  if (withheld) extras.austere = -withheld;
  // LEXIO: what it added to the words (not in the goal)
  if (run.floorLexio) extras.lexio = run.floorLexio;
  Object.assign(extras, run.floorLexioBy);
  // Fiebre LEXIO: what it took (the goal had it whole)
  if (run.floorFever) extras.fever = -run.floorFever;
  const bonusPoints = Object.values(extras).reduce((a, b) => a + b, 0);
  if (hot) run.patch({ hotFloor: false });
  const pointsFrom = bonusPoints
    ? {
        ...(o.pointsFrom ?? { base: o.points, cards: {}, extra: {} }),
        extra: { ...(o.pointsFrom?.extra ?? {}), ...extras },
      }
    : o.pointsFrom;
  const result: FloorResult = {
    floor: run.floor,
    // (Austero's withheld points are in bonusPoints, negative)
    points: o.points + bonusPoints,
    timeLeft: passed ? o.timeLeft : 0,
    wordsFound: o.wordsFound,
    wordsBeyondGoal: o.wordsBeyondGoal,
    perfect: o.perfect,
    boss: isBoss && passed,
    coins,
    goal: o.goal,
    longWordsFound: o.longWordsFound ?? 0,
    challenges,
    pointsFrom,
    passed,
    // (its points count with the pacts it was played with; Lingote and
    // Corazón de piedra add to this floor's)
    pactMultiplier: Math.round((e.scoreMultiplier + (run.floorMult ?? 0)) * 100) / 100,
    ...(run.bonusFloor ? { bonus: true } : {}),
  };
  // What each card gave in seconds and coins, during the floor and now
  const coinsBy = passed
    ? addGains(run.floorCoinsBy ?? {}, floorCoinsByCard(coinParts, run.cards))
    : (run.floorCoinsBy ?? {});
  // (empty too: it says that they were counted, nothingLabel)
  result.coinsBy = coinsBy;
  result.secondsBy = run.floorSecondsBy ?? {};
  // Perfeccionista (a perfect floor ×1,25) and Apuesta (the whole floor
  // ×2 if perfect, ÷2 if not; from the floor it was taken on, passed
  // floors only), on the floor's points
  if (passed) {
    result.perfection = floorPerfection(result, e);
    // A perfect elite or boss floor: half its points again
    if (o.perfect && (isBoss || run.elite)) {
      result.perfectElite = Math.round(floorBasePoints(result, e) * PERFECT_ELITE_SHARE);
    }
    const before = floorBasePoints(result, e) + result.perfection + (result.perfectElite ?? 0);
    // The cards that multiply a whole floor (Rayo, Justo, Equilibrista,
    // Fénix) and A toda prisa's seconds
    const by = floorCardBonus(o, e, before, {
      boss: isBoss,
      bonus: run.bonusFloor,
      retry: !!run.phoenixRetry,
    });
    const cardTotal = Object.values(by).reduce((a, b) => a + b, 0);
    if (cardTotal) {
      result.cardBonus = cardTotal;
      result.cardBonusBy = by;
    }
    // Forjador: points for a harder letter
    const forged = e.boardLetter ? forgePoints(e.boardLetter, { up: e.forgeUp, k: e.forgeFactor }) : 0;
    if (forged) {
      result.cardBonus = (result.cardBonus ?? 0) + forged;
      result.cardBonusBy = { ...(result.cardBonusBy ?? {}), wordForge: forged };
    }
    const base = before + cardTotal + forged;
    // (Apuesta: won with the share of the floor's words it bet on)
    const won = betWon(o, e.betShare);
    result.bet = e.perfectBet ? floorBet(base, won, e.betWin, e.betLoss) : 0;
    if (e.perfectBet) result.betX = won ? 1 + e.betWin : 1 / (1 - e.betLoss);
  }
  // The run's score before and after this floor (its score screen; kept,
  // so looking at it again later shows the same)
  result.scoreBefore = runPoints(run.results, e);
  result.scoreAfter = runPoints([...run.results, result], e);
  // The seconds left also count (shown on the floor's summary)
  const timeBonus = passed ? floorTimeBonus({ timeLeft: o.timeLeft, boss: isBoss }, e) : 0;
  game.setTotalPoints((p) => p + o.points + timeBonus);
  game.setLastLevelWords(o.words);
  game.setNumberOfRounds((n) => n + 1);
  if (o.perfect) game.setNumberOfPerfectRounds((n) => n + 1);
  game.setPreviousRoundsWords((w) => [...w, game.randomWord]);
  run.patch({
    results: [...run.results, result],
    coins: run.coins + coins,
    errors: run.errors + o.errors,
    carriedSeconds: run.bonusFloor
      ? run.carriedSeconds
      : passed
        ? Math.floor(o.timeLeft * e.carryOverShare)
        : 0,
    totalPoints: run.totalPoints + o.points + timeBonus,
    stolenWords: [],
    thiefWarn: null,
    coldWords: [],
    combo: 0,
    lastWord: null,
    streakTimes: [],
    crescendo: 0,
    crescendoAt: 0,
    fx: [],
    liveCoins: 0,
    // Marea: floors passed with 20 s left (mejorada 15 s; not the
    // event's); they add up, a floor without them doesn't reset it
    tide:
      !run.bonusFloor && e.tidePct && passed && o.timeLeft >= e.tideSeconds
        ? run.tide + 1
        : run.tide,
    // Destino, Forjador, Cartógrafo: their choice was for this floor ·
    // Jugada maestra: chosen again before the next one (not the same)
    cards: clearFloorPicks(run.cards, passed && !run.bonusFloor),
    plan: null,
    floorWithheld: 0,
    floorLexio: 0,
    floorLexioBy: {},
    floorFever: 0,
    floorMult: 0,
    patronHints: 0,
    phoenixRetry: false,
  });
  return result;
};

/** What the cards that multiply a whole passed floor add to it (Rayo,
 *  Justo, Equilibrista, Fénix: × its points; A toda prisa: its seconds'
 *  points again), card by card */
export const floorCardBonus = (
  o: Pick<FloorOutcome, "timeLeft" | "wordsBeyondGoal" | "points" | "goal">,
  e: ReturnType<typeof effects>,
  points: number,
  floor: { boss: boolean; bonus: boolean; retry: boolean },
): Record<string, number> => {
  const by: Record<string, number> = {};
  const add = (id: string, m: number) => {
    const n = Math.round(points * (m - 1));
    if (n) by[id] = (by[id] ?? 0) + n;
  };
  if (!floor.boss && !floor.bonus) {
    // (Rayo: an old run's)
    if (e.boltSeconds && o.timeLeft >= e.boltSeconds) add(e.boltCard || "bolt", e.boltMultiplier);
    // Justo: climbed with the word that reached the goal (none after it)
    if (e.exactMultiplier > 1 && o.timeLeft > 0 && o.wordsBeyondGoal === 0) {
      add("exact", e.exactMultiplier);
    }
    // Equilibrista: between the goal and a bit more
    if (
      e.tightropeShare &&
      o.goal &&
      o.points >= o.goal &&
      o.points <= Math.floor(o.goal * (1 + e.tightropeShare))
    ) {
      add("tightrope", e.tightropeMultiplier);
    }
    // A toda prisa: what each second left gives over its usual points
    const time = floorTimeBonus({ timeLeft: o.timeLeft, boss: false }, e);
    if (e.timeRewardFactor > 1 && time) by.rush = Math.round(time * (e.timeRewardFactor - 1));
  }
  if (floor.retry && e.phoenixMultiplier > 1) add("phoenix", e.phoenixMultiplier);
  return by;
};

/** Apuesta: enough of the floor's words found (the share it bet on) */
export const betWon = (o: Pick<FloorOutcome, "words" | "wordsFound" | "perfect">, share: number) =>
  o.perfect || o.wordsFound >= Math.ceil(o.words.length * share - 1e-9);

/** Strategy picks made again before every floor */
const perFloorPick = (id: string) => PLAN_PER_FLOOR.includes(id) || id === "bet";

/** The strategy choices made for one floor only, cleared (Jugada
 *  maestra: once the floor is passed, kept as `last`; a floor failed and
 *  played again keeps it) */
const clearFloorPicks = (cards: OwnedCard[], climbed: boolean): OwnedCard[] =>
  cards.some(
    (c) =>
      c.pick !== undefined &&
      (perFloorPick(c.id) || (climbed && c.id === "masterPlay")),
  )
    ? cards.map((c) => {
        if (c.pick === undefined) return c;
        if (c.id === "masterPlay" && climbed) {
          const rest = { ...c, last: c.pick };
          delete rest.pick;
          return rest;
        }
        if (!perFloorPick(c.id)) return c;
        const rest = { ...c };
        delete rest.pick;
        return rest;
      })
    : cards;

/** Floor passed (goal reached and climbed, every word found, or the time
 *  ran out with the goal reached) */
export const completeFloor = (o: FloorOutcome) => {
  const result = recordFloor(o, true);
  // Pleno: a perfect floor gives an extra life (once every 3 floors)
  const e = effects();
  const pleno = useBabelStore.getState();
  let plenoLife = false;
  if (
    e.cleanEvery &&
    o.perfect &&
    !pleno.bonusFloor &&
    (!e.noLives || e.livesToPoints > 0) &&
    (!pleno.cleanLast || pleno.floor - pleno.cleanLast >= e.cleanEvery)
  ) {
    if (e.livesToPoints) addPointsToLastFloor("noLives", e.livesToPoints * e.cleanLives);
    else pleno.patch({ lives: pleno.lives + e.cleanLives });
    useBabelStore.getState().patch({ cleanLast: pleno.floor });
    plenoLife = true;
  }
  // Elite floor passed: its points ×1,5 (see recordFloor), a relic (1 of
  // 3) and then a rare card
  if (useBabelStore.getState().elite) {
    sfx("eliteWin");
    const now = useBabelStore.getState();
    const results = now.results.map((r) => (r === result ? { ...r, elite: true } : r));
    now.patch({ results, elite: false, eliteReward: true, relicPending: true });
  } else if (ELITE_FLOORS.includes(pleno.floor) && !pleno.bonusFloor) {
    // The normal way of a crossroads has its prize too since 28 December
    // 2026 (everyone took the elite one): a card of yours improved
    useBabelStore.getState().patch({ forgePending: true });
  }
  const run = useBabelStore.getState();
  if (run.floor >= BOSS_FLOOR) {
    finishRun(true);
    return;
  }
  // First where the points came from (score), what the floor was
  // (summary), then the card, then what comes
  // (Pleno's life: said when the next floor starts)
  run.patch({ notice: plenoLife ? "cleanLife" : null, phase: "score" });
  if (isRoomRun()) {
    useGameStore.getState().setMode("lobby");
    endRoomRound();
    return;
  }
  useGameStore.getState().setMode("floor");
};

/** Cards that make no sense with this run's boss: Bruma (the list in the
 *  fog) when the final boss is the fog itself, Estático with Remolino,
 *  the pacts that cover letters with El Apagón (floors.COVERS) */
export const bossExclusions = (): string[] => {
  const bossId = useBabelStore.getState().bossId;
  // (Estático with Remolino: a pact that cancels the boss and its elites,
  // nothing against and its multiplier as a gift; December 2026)
  return bossId === "fog" ? ["silence"] : bossId === "whirl" ? ["static"] : bossId === "blackout" ? ["storm", "blind", "mask"] : [];
};

/** Not in the last shop either (nor from its Trueque): Purista, which takes
 *  the shops away, with none left to take (its ×2 for nothing; asked for by
 *  the user) */
export const shopExclusions = (floor: number): string[] => [
  ...bossExclusions(),
  ...(SHOP_AFTER_FLOORS.some((f) => f > floor) ? [] : ["purist"]),
];

/** The relics offered: 3 of them, none that would do nothing (the forge
 *  with nothing to improve, a heart with Corazón roto) */
export const drawRelics = (rand: () => number = Math.random): string[] => {
  const run = useBabelStore.getState();
  const e = effects();
  // (Llave maestra: only with a shop ahead · Oráculo: not if the Sage
  // was bought already)
  const shopAhead = SHOP_AFTER_FLOORS.some((f) => f >= run.floor && shopAfter(f, e));
  const sageBought = run.log.some((l) => l.type === "buy" && l.item === "sage");
  const pool = RELIC_IDS.filter(
    (id) =>
      !(id === "relicForge" && !run.cards.some(canUpgradeCard)) &&
      !(id === "relicHeart" && e.noLives && !e.livesToPoints) &&
      !RETIRED_CARDS.includes(id) &&
      !(id === "relicKey" && (!shopAhead || run.freeItem)) &&
      !(id === "relicTotem" && run.totem) &&
      !(id === "relicBless" && run.blessPending) &&
      // (Amuleto: only after the first elite floor)
      !(id === "relicAmulet" && (run.amuletPending || run.floor !== ELITE_FLOORS[0])) &&
      !(id === "relicOracle" && (sageBought || !run.bossId)),
  );
  return pool
    .map((id) => ({ id, k: rand() }))
    .sort((a, b) => a.k - b.k)
    .slice(0, RELIC_CHOICE)
    .map(({ id }) => id);
};

/** A relic picked: it acts now (only the crown stays in the hand) */
const applyRelic = (id: string) => {
  const run = useBabelStore.getState();
  switch (id) {
    case "relicCrown":
      // (and 10 coins since December 2026)
      run.patch({ cards: keepInstant(run.cards, id, 1, run.floor), coins: run.coins + RELIC_CROWN_COINS });
      return;
    case "relicThorns":
    case "relicBuried":
      run.patch({ cards: keepInstant(run.cards, id, 1, run.floor) });
      return;
    case "relicChalice":
      run.patch({
        coins: run.coins + Math.min(Math.max(run.coins, RELIC_CHALICE_MIN), RELIC_CHALICE_MAX),
      });
      return;
    case "relicKey":
      run.patch({ freeItem: true });
      return;
    case "relicTotem":
      run.patch({ totem: true });
      return;
    case "relicClock":
      run.patch({ freezes: run.freezes + RELIC_CLOCK });
      return;
    case "relicOracle":
      // The boss and another one: chosen in the antesala
      // (the boss and two more since December 2026)
      if (run.bossId) {
        const second = bossFor([run.bossId]);
        run.patch({ bossOptions: [run.bossId, second, bossFor([run.bossId, second])] });
      }
      return;
    case "relicForge": {
      // A card you have, improved at random (everyone sees the hammer)
      const options = run.cards.filter(canUpgradeCard);
      if (options.length === 0) return;
      const cardId = options[Math.floor(Math.random() * options.length)].id;
      run.patch({
        cards: run.cards.map((c): OwnedCard => (c.id === cardId ? { ...c, upgraded: true } : c)),
        reveal: { n: (run.reveal?.n ?? 0) + 1, kind: "upgrade", card: cardId, relic: true },
      });
      upgradedNow(cardId);
      return;
    }
    case "relicHeart":
      if (effects().livesToPoints) addPointsToLastFloor("noLives", effects().livesToPoints);
      else run.patch({ lives: run.lives + 1 });
      return;
    case "relicGold":
      run.patch({ coins: run.coins + RELIC_GOLD });
      return;
    case "relicAmulet":
      run.patch({ amuletPending: true });
      return;
    case "relicBless":
      // It stays in the hand while it waits, crossed out once used
      run.patch({ blessPending: true, cards: keepInstant(run.cards, id, 1, run.floor) });
      return;
  }
};

/** The normal way of a crossroads: what it gives with no card to improve
 *  (the Herrero's price) */
export const PATH_COINS = 10;
/** Can the normal way's prize be a card improved (else, coins)? */
export const pathImproves = (cards: OwnedCard[]) => cards.some(canUpgradeCard);

/** Summary → the card choice (rooms: everyone votes, see closeVote).
 *  After an elite floor, first the relics; after the normal one of a
 *  crossroads, first which of your cards is improved */
const openChoice = () => {
  let run = useBabelStore.getState();
  if (run.forgePending) {
    const options = run.cards.filter(canUpgradeCard).map((c) => c.id);
    run.patch({ forgePending: false });
    if (options.length) {
      run.patch({ choice: options, forging: true, canSkip: false, phase: "choice" });
      if (isRoomRun()) run.patch({ votes: {}, voteEndsAt: Date.now() + VOTE_MS });
      else useGameStore.getState().setMode("choice");
      return;
    }
    run.patch({ coins: run.coins + PATH_COINS, notice: `pathCoins:${PATH_COINS}` });
    run = useBabelStore.getState();
  }
  if (run.relicPending) {
    run.patch({ choice: drawRelics(), relicPending: false, canSkip: false, phase: "choice" });
    if (isRoomRun()) {
      run.patch({ votes: {}, voteEndsAt: Date.now() + VOTE_MS });
      return;
    }
    useGameStore.getState().setMode("choice");
    return;
  }
  const choice = drawChoice(run.cards, Math.random, {
    // After an elite floor: only rare and epic cards
    rareOnly: run.eliteReward,
    // Eco / Tijeras need a card after them: not in the last choice
    allowInstantNext: run.floor < BOSS_FLOOR - 1,
    floor: run.floor,
    exclude: bossExclusions(),
  });
  run.patch({
    choice,
    lastChoice: choice,
    lastPicked: [],
    // (Amuleto: this choice can be drawn again once; the elite's rare
    // card keeps that rule, see rerollChoice)
    choiceRareOnly: run.eliteReward,
    choiceRerolled: false,
    eliteReward: false,
    canSkip: true,
    phase: "choice",
  });
  if (isRoomRun()) {
    run.patch({ votes: {}, voteEndsAt: Date.now() + VOTE_MS });
    return;
  }
  useGameStore.getState().setMode("choice");
};

/** Amuleto: the cards drawn again, once a choice (not the relics;
 *  none of the cards it changes comes back) */
export const canRerollChoice = (): boolean => {
  const run = useBabelStore.getState();
  return (
    run.amuletPending &&
    !run.forging &&
    !run.choiceRerolled &&
    run.phase === "choice" &&
    !!run.choice?.length &&
    !run.choice.some((id) => CARD_BY_ID[id]?.kind === "relic") &&
    // (Comodín's second card: the choice is half taken)
    !run.lastPicked.length
  );
};
export const rerollChoice = () => {
  if (!canRerollChoice()) return;
  const run = useBabelStore.getState();
  const choice = drawChoice(run.cards, Math.random, {
    rareOnly: run.choiceRareOnly,
    allowInstantNext: run.floor < BOSS_FLOOR - 1,
    floor: run.floor,
    exclude: [...(run.choice ?? []), ...bossExclusions()],
  });
  if (choice.length === 0) return;
  log({ type: "reroll", price: 0 });
  run.patch({
    choice,
    lastChoice: choice,
    choiceRerolled: true,
    votes: {},
    ...(isRoomRun() ? { voteEndsAt: Date.now() + VOTE_MS } : {}),
  });
};

/** Before every floor: what it brings and your cards ("antesala") */
const openNext = () => {
  useBabelStore.getState().patch({
    phase: "next",
    floorIntro: false,
    shop: null,
    pendingPick: null,
    ready: {},
    plan: drawPlan(),
    planDone: false,
  });
  if (!isRoomRun()) useGameStore.getState().setMode("next");
};

/** Forjador de palabras: letters it can offer (they repeat in many words) */
/** Forjador: one letter of each group (easy, middle, hard; the hard ones
 *  still come twice in enough boards), and the harder, the more coins as
 *  the floor starts (FORGE_COINS) */
const FORGE_LETTERS: Record<string, [string, string, string]> = {
  es: ["aeiorsnlct", "dubmpvh", "gfz"],
  en: ["aeiorsnlt", "dcmpgbu", "fhvwykz"],
};
export const FORGE_COINS = [0, 4, 8, 12];
/** …and points when its floor is passed. Improved, every letter pays as one
 *  group harder; with Eco, twice */
export const FORGE_POINTS = [0, 25, 50, 75];
type Forge = { up?: boolean; k?: number };
const forged = (table: number[], letter: string, { up, k = 1 }: Forge, lang: string) => {
  const group = forgeGroup(letter, lang);
  return group < 0 ? 0 : table[group + (up ? 1 : 0)] * k;
};
const forgeGroup = (letter: string, lang: string) =>
  (FORGE_LETTERS[lang] ?? FORGE_LETTERS.es).findIndex((g) => g.includes(letter.toLowerCase()));
/** The coins a Forjador letter gives (its group's) */
export const forgeCoins = (letter: string, card: Forge = {}, lang = getPlayLanguage()): number =>
  forged(FORGE_COINS, letter, card, lang);
/** The points a Forjador letter gives (its group's) */
export const forgePoints = (letter: string, card: Forge = {}, lang = getPlayLanguage()): number =>
  forged(FORGE_POINTS, letter, card, lang);

/** The strategy cards' options for the next floor (Destino's challenges,
 *  Forjador's letters; Cartógrafo's boards come from the antesala) */
const drawPlan = (): BabelRunState["plan"] => {
  const run = useBabelStore.getState();
  const next = run.floor + 1;
  const has = (id: string) => run.cards.some((c) => c.id === id);
  if (!has("fate") && !has("wordForge") && !has("mapMaker")) return null;
  const e = floorEffects(effects(), next);
  const fate =
    has("fate") && next < BOSS_FLOOR
      ? fateOptions(next, e, Math.random, useGameStore.getState().gameDifficulty)
      : [];
  // (one of each group, easy to hard)
  const groups = FORGE_LETTERS[getPlayLanguage()] ?? FORGE_LETTERS.es;
  const letters = has("wordForge")
    ? groups.map((g) => g[Math.floor(Math.random() * g.length)].toUpperCase())
    : [];
  return {
    floor: next,
    ...(fate.length ? { fate } : {}),
    ...(letters.length ? { letters } : {}),
  };
};

/** The strategy cards that still need a choice before the next floor */
export const missingPlans = (): string[] => {
  const run = useBabelStore.getState();
  const plan = run.plan;
  return run.cards
    .filter((c) => {
      if (c.pick !== undefined) return false;
      if (c.id === "fate") return !!plan?.fate;
      if (c.id === "wordForge") return !!plan?.letters;
      // (its boards are on the way: it waits for them)
      if (c.id === "mapMaker") return !!plan;
      // Jugada maestra: a group before every floor · Apuesta: bet or not
      if (c.id === "masterPlay" || c.id === "bet") return true;
      return false;
    })
    .map((c) => c.id);
};

/** A strategy card's choice for the next floor (Medida justa: more / less
 *  / none; Jugada maestra: short / mid / long; Destino: a challenge;
 *  Forjador: a letter; Cartógrafo: a board) */
export const setPlan = (cardId: string, pick: string | null) => {
  const run = useBabelStore.getState();
  if (run.phase !== "next") return;
  const owned = run.cards.find((c) => c.id === cardId);
  if (!owned || CARD_BY_ID[cardId]?.kind !== "strategy") return;
  const plan = run.plan;
  let value: string | undefined;
  if (pick === null) value = undefined;
  else if (cardId === "rightSize" && ["more", "less", "none"].includes(pick)) value = pick;
  else if (cardId === "masterPlay" && masterPlayOptions().includes(pick)) value = pick;
  else if (cardId === "bet" && BET_PICKS.includes(pick)) value = pick;
  else if (cardId === "fate" && plan?.fate?.includes(pick)) value = pick;
  else if (cardId === "wordForge" && plan?.letters?.includes(pick)) value = pick;
  else if (cardId === "mapMaker" && plan?.maps?.some((m) => m.word === pick)) value = pick;
  else return;
  run.patch({
    cards: run.cards.map((c): OwnedCard => {
      if (c.id !== cardId) return c;
      const rest = { ...c };
      delete rest.pick;
      return value === undefined ? rest : { ...rest, pick: value };
    }),
  });
  // (Medida justa / Cartógrafo can leave the board too short for LARGAS)
  const now = useBabelStore.getState();
  const master = now.cards.find((c) => c.id === "masterPlay");
  if (master?.pick && !masterPlayOptions().includes(master.pick)) {
    now.patch({
      cards: now.cards.map((c): OwnedCard => {
        if (c.id !== "masterPlay") return c;
        const rest = { ...c };
        delete rest.pick;
        return rest;
      }),
    });
  }
};

/** Jugada maestra: the groups it can choose for the next floor (not the
 *  one of the floor before; LARGAS only if the board can have 7+ letters) */
export const masterPlayOptions = (): string[] => {
  const run = useBabelStore.getState();
  const owned = run.cards.find((c) => c.id === "masterPlay");
  const next = run.floor + 1;
  const e = floorEffects(computeEffects(run.cards), next);
  return ["short", "mid", "long"].filter(
    (g) => g !== owned?.last && (g !== "long" || canHaveLongWords(next, e)),
  );
};

/** Does the next floor have a strategy screen first (strategy cards to
 *  choose with, or the Oráculo's boss)? */
export const hasPlanScreen = (): boolean => {
  const run = useBabelStore.getState();
  return (
    !!run.bossOptions ||
    run.cards.some((c) => PLAN_CARDS.includes(c.id) && (!PLAN_PER_FLOOR.includes(c.id) || !!run.plan))
  );
};

/** The strategy screen done (only once everything is chosen) or reopened */
export const setPlanDone = (value: boolean) => {
  const run = useBabelStore.getState();
  if (run.phase !== "next") return;
  if (value && (run.bossOptions || missingPlans().length > 0)) return;
  run.patch({ planDone: value });
};

/** Cartógrafo: the boards the antesala made (host / solo) */
export const setPlanMaps = (floor: number, maps: { word: string; count: number }[]) => {
  const run = useBabelStore.getState();
  if (run.phase !== "next" || run.floor + 1 !== floor || run.plan?.maps) return;
  run.patch({ plan: { ...(run.plan ?? { floor }), floor, maps } });
};

/** From the antesala: the floor starts (a crossroads: the path chosen) */
export const startNextFloor = () => {
  const run = useBabelStore.getState();
  if (run.phase !== "next") return;
  // Oráculo: the boss first · the strategy cards' choices
  if (run.bossOptions || missingPlans().length > 0) return;
  const next = run.floor + 1;
  const fork = ELITE_FLOORS.includes(next) && !run.skipNext;
  // A crossroads: a path has to be chosen first
  if (fork && run.eliteNext === null) return;
  // The boss and the elite floors: first a screen with what they do
  const elite = fork && run.eliteNext === true;
  if ((next >= BOSS_FLOOR || elite) && !run.floorIntro) {
    run.patch({ floorIntro: true });
    return;
  }
  // (the path taken, in the run's log: to balance the elite floors)
  if (fork) log({ type: "event", item: run.eliteNext ? "elite" : "normal" });
  // (the strategy cards' choices for this floor)
  for (const c of run.cards) {
    if (c.pick != null && CARD_BY_ID[c.id]?.kind === "strategy") log({ type: "plan", id: c.id, got: c.pick });
  }
  run.patch({ elite, eliteNext: null, pathVotes: {}, floorIntro: false });
  goToFloor(next);
};

/** The boss's / elite's screen: back to the screen before it (the
 *  crossroads, or the boss's antesala) */
export const closeFloorIntro = () => {
  const run = useBabelStore.getState();
  if (run.phase !== "next" || !run.floorIntro) return;
  run.patch({ floorIntro: false });
};

/** The next tap on «empezar» opens the boss's / elite's screen first (not
 *  the floor: no keyboard yet) */
export const nextOpensIntro = () => {
  const run = useBabelStore.getState();
  const next = run.floor + 1;
  const elite = ELITE_FLOORS.includes(next) && !run.skipNext && run.eliteNext === true;
  return (next >= BOSS_FLOOR || elite) && !run.floorIntro;
};

/** Crossroads (antesala): the normal floor or its elite version */
export const setElitePath = (elite: boolean) => {
  const run = useBabelStore.getState();
  if (run.phase !== "next" || !ELITE_FLOORS.includes(run.floor + 1)) return;
  run.patch({ eliteNext: elite });
};

/** After the card: the shop or the event of this stop, or the antesala */
const afterChoice = () => {
  const after = useBabelStore.getState();
  if (shopAfter(after.floor, effects())) {
    bleedAtShop();
    const now = useBabelStore.getState();
    const shop = generateShop(now.floor, now.cards, shopEffects(), Math.random, now.seenShop, {
      exclude: shopExclusions(now.floor),
      // (always in the first shop; in the last one, by your life cards)
      lifeChance: shopLifeChance(now.cards, now.floor, false),
      livesBought: livesBought().length,
    });
    after.patch({
      shop,
      seenShop: [...after.seenShop, ...shop.map(offerSeenKey)],
      shopVotes: {},
      pendingPick: null,
      rerolls: 0,
      phase: "shop",
      visitedStops: [...after.visitedStops, after.floor],
    });
    log({ type: "shop", ...shopOffered(shop) });
    if (!isRoomRun()) useGameStore.getState().setMode("shop");
    return;
  }
  if (EVENT_AFTER_FLOORS.includes(after.floor)) {
    after.patch({
      phase: "event",
      eventVotes: {},
      eventOptions: drawEventOptions(),
      eventTrial: { state: "loading", rounds: [], hits: {}, total: 0 },
      eventTier: PLAIN_TIER,
      visitedStops: [...after.visitedStops, after.floor],
      // (rooms: everyone votes, like the cards)
      ...(isRoomRun() ? { voteEndsAt: Date.now() + VOTE_MS } : {}),
    });
    if (!isRoomRun()) useGameStore.getState().setMode("event");
    void openTrial();
    return;
  }
  openNext();
};

/** Sangría: entering a shop takes an extra life (mejorada: points for it) */
/** Sangría without an extra life: these coins instead */
export const BLOOD_COINS = 15;
const bleedAtShop = () => {
  const run = useBabelStore.getState();
  const e = effects();
  const last = run.floor === SHOP_AFTER_FLOORS[SHOP_AFTER_FLOORS.length - 1];
  if (!(e.shopTakesLife || (e.lateShopTakesLife && last))) return;
  // No life to give: it takes coins instead (a pact always costs)
  if (run.lives <= 0) {
    const coins = Math.min(run.coins, BLOOD_COINS);
    if (coins > 0) run.patch({ coins: run.coins - coins, notice: `bloodCoins:${coins}` });
    return;
  }
  run.patch({ lives: run.lives - 1, cards: spendInstant(run.cards, "secondLife"), notice: "bloodLife" });
  if (e.bloodPoints) addPointsToLastFloor("bloodletting", e.bloodPoints);
};

/** An extra life spent during a floor (Transfusión); false: none to spend */
export const spendLife = (): boolean => {
  const run = useBabelStore.getState();
  const e = effects();
  if (run.lives <= 0 || (e.noLives && !e.firstLifeWorks)) return false;
  run.patch({ lives: run.lives - 1, cards: spendInstant(run.cards, "secondLife") });
  return true;
};

/** Floor failed: an extra life plays it again, otherwise the run ends */
/** What failing the floor being played would bring (its sign says it):
 *  nothing (the event's extra floor), an extra life, or the end */
export const failFate = (): "free" | "life" | "end" => {
  const run = useBabelStore.getState();
  if (run.bonusFloor) return "free";
  // (as failFloor, before this floor is recorded)
  const e = effects();
  const firstFail = run.results.filter((r) => r.passed === false && !r.bonus).length === 0;
  return run.lives > 0 && (!e.noLives || (e.firstLifeWorks && firstFail)) ? "life" : "end";
};

export const failFloor = (o: FloorOutcome) => {
  recordFloor(o, false);
  const run = useBabelStore.getState();
  // The event's extra floor: failing it costs nothing, on to the next one
  if (run.bonusFloor) {
    run.patch({ bonusFloor: false, notice: "eventBonusFailed" });
    if (isRoomRun()) {
      useGameStore.getState().setMode("lobby");
      endRoomRound();
    }
    openNext();
    return;
  }
  // Sin red: the extra lives don't work (with Tijeras, the first one does)
  const e = effects();
  const firstFail = run.results.filter((r) => r.passed === false && !r.bonus).length <= 1;
  if (run.lives > 0 && (!e.noLives || (e.firstLifeWorks && firstFail))) {
    // A screen first ("¡vida extra!"), then the same floor again
    run.patch({
      lives: run.lives - 1,
      // The lives of Segunda vida go first (the card shows them used)
      cards: spendInstant(run.cards, "secondLife"),
      phase: "life",
      notice: null,
    });
    if (isRoomRun()) {
      useGameStore.getState().setMode("lobby");
      endRoomRound();
    } else {
      useGameStore.getState().setMode("life");
    }
    return;
  }
  finishRun(false);
};

/** From the extra life screen: the same floor again */
export const retryFloor = () => {
  const run = useBabelStore.getState();
  if (run.phase !== "life") return;
  // (Fénix: this floor comes back stronger)
  run.patch({ phoenixRetry: effects().phoenixMultiplier > 1 });
  goToFloor(run.floor, false);
};

/**
 * A card joins the run. Instant ones act now (Segunda vida: +1 life; Eco /
 * Tijeras: wait for the next card). Eco doubles the next advantage or
 * strategy card, or halves the next pact's punishment (same multiplier).
 */
export const addCard = (cardId: string) => {
  const run = useBabelStore.getState();
  const card = CARD_BY_ID[cardId];
  if (!card) return;
  if (card.instant === "echo") {
    // (Eco does Tijeras' job too since December 2026: the next card, an
    // advantage ×2 or a pact at half)
    run.patch({
      echoPending: true,
      scissorsPending: true,
      cards: keepInstant(run.cards, cardId, 1, run.floor),
    });
    return;
  }
  if (card.instant === "scissors") {
    run.patch({
      scissorsPending: true,
      cards: keepInstant(run.cards, cardId, 1, run.floor),
    });
    return;
  }
  const echo = run.echoPending && doubles(card);
  const scissors = run.scissorsPending && card.kind === "pact" && !!card.scalable;
  // Eco / Tijeras used: they stay in the hand, crossed out once all of
  // them are used (with two, the second one still waits)
  // (a pact uses an old run's Tijeras if there is one, else Eco)
  const cutBy = hasUnspent(run.cards, "scissors") ? "scissors" : "echo";
  const used = (cards: OwnedCard[]) =>
    spendInstant(spendInstant(cards, echo ? "echo" : ""), scissors ? cutBy : "");
  const stillPending = (cards: OwnedCard[]) =>
    echo || scissors
      ? {
          echoPending: hasUnspent(cards, "echo"),
          scissorsPending: hasUnspent(cards, "scissors") || hasUnspent(cards, "echo"),
        }
      : {};
  if (card.instant === "extraLife") {
    const n = echo ? 2 : 1;
    const cards = used(keepInstant(run.cards, cardId, n, run.floor));
    run.patch({ lives: run.lives + n, cards, ...stillPending(cards) });
    return;
  }
  // Hipoteca: its coins come now
  if (card.coinsOnPick) run.patch({ coins: run.coins + card.coinsOnPick });
  const owned: OwnedCard = {
    id: cardId,
    upgraded: false,
    since: run.floor,
    ...(echo ? { power: 2 } : scissors ? { power: 0.5 } : {}),
  };
  const cards = [...used(useBabelStore.getState().cards), owned];
  run.patch({ cards, ...stillPending(cards) });
};

/** Eco doubles it (a pact it halves instead) */
const doubles = (card: { kind: string; scalable?: boolean }) =>
  !!card.scalable && (card.kind === "advantage" || card.kind === "strategy");

/** A one-use card with some still to use (a second Eco…) */
const hasUnspent = (cards: OwnedCard[], id: string) =>
  cards.some((c) => c.id === id && unspent(c) > 0);

/** A one-use card in the hand: one more of it (Segunda vida ×2…) */
const keepInstant = (cards: OwnedCard[], id: string, n: number, floor: number): OwnedCard[] =>
  cards.some((c) => c.id === id)
    ? cards.map((c) => (c.id === id ? { ...c, count: (c.count ?? 1) + n, taken: [...takenFloors(c), floor] } : c))
    : [...cards, { id, upgraded: false, since: floor, count: n, spent: 0 }];

/** A one-use card used once (it stays, crossed out when all are used) */
const spendInstant = (cards: OwnedCard[], id: string): OwnedCard[] =>
  cards.map((c) =>
    c.id === id && (c.spent ?? 0) < (c.count ?? 1) ? { ...c, spent: (c.spent ?? 0) + 1 } : c,
  );

/** How a card would come if picked now: ×2 (Eco), ½ (Tijeras) or as is */
export const pendingPower = (cardId: string): number => {
  const run = useBabelStore.getState();
  const card = CARD_BY_ID[cardId];
  if (!card?.scalable) return 1;
  if (run.echoPending && doubles(card)) return 2;
  if (run.scissorsPending && card.kind === "pact") return 0.5;
  return 1;
};

// ── Event (after floor 6): three of ten rewards, none of them a card,
// item or shop thing the game already has ─────────────────────────────

/** Segundo aire: a floor whose time runs out with this share of the goal
 *  counts as passed (once) */
export const EVENT_GRACE_SHARE = 0.75;
export { EVENT_GOLDEN_COINS, EVENT_GOLDEN_POINTS } from "./eventRewards";
export type { EventOption };

/** Every reward the event can bring (ten, three each time) */
export const EVENT_POOL: EventOption[] = [
  "bonus",
  // ("grace", Segundo aire: no longer offered; old runs keep theirs)
  "push",
  "bossWeak",
  "alchemy",
  // ("sacrifice": no longer offered since December 2026; old runs keep it)
  // ("golden": Diana does it now; old runs may still have it)
  "hotFloor",
  "discount",
  "tailwind",
  "devilDeal",
];
/** Rewards offered each time */
export const EVENT_CHOICES = 3;

/** Three rewards that make sense now: Alquimia with coins to change,
 *  Sacrificio with lives to give, Trato del diablo with cards left to give,
 *  Rebajas with a shop ahead */
export const drawEventOptions = (rand: () => number = Math.random): EventOption[] => {
  const run = useBabelStore.getState();
  const e = effects();
  const fits = (o: EventOption) =>
    o === "alchemy"
      ? run.coins >= 5
      : o === "sacrifice"
        ? run.lives > 0 && !e.noLives
        : o === "devilDeal"
          ? !!dealCards(run.cards)
          : o === "discount"
            ? shopAfter(SHOP_AFTER_FLOORS[SHOP_AFTER_FLOORS.length - 1], e)
            : o === "tailwind"
              ? !run.cards.some((c) => c.id === "tailwind")
              : true;
  return EVENT_POOL.filter(fits)
    .map((o) => ({ o, k: rand() }))
    .sort((a, b) => a.k - b.k)
    .slice(0, EVENT_CHOICES)
    .map(({ o }) => o);
};

/** Adds to the run's log (saved with the score, to balance the game) */
const log = (entry: Omit<BabelLogEntry, "floor">) => {
  const run = useBabelStore.getState();
  run.patch({ log: [...run.log, { ...entry, floor: run.floor }] });
};
/** What came of the log's last entry (Tragaperras, chest) */
const logGot = (got: string | number) => {
  const run = useBabelStore.getState();
  const last = run.log[run.log.length - 1];
  if (last) run.patch({ log: [...run.log.slice(0, -1), { ...last, got }] });
};
/** A shop's offers, as the log keeps them */
const shopOffered = (shop: ShopOffer[]) => ({
  offered: shop.map((o) => (o.cardId ? `card:${o.cardId}` : o.item)),
  prices: shop.map((o) => o.price),
});

/** Trato del diablo: an epic advantage (or as rare as its medal says) that
 *  acts now and a pact, none
 *  you have nor clashing with yours (null: nothing left to give) */
const dealCards = (owned: OwnedCard[], rarities: Rarity[] = ["epic"]) => {
  const ids = owned.map((c) => c.id);
  const clash = conflictsWith(ids);
  const free = CARDS.filter(
    (c) =>
      c.kind === "advantage" &&
      c.rarity !== "common" &&
      !c.instant &&
      !c.eventOnly &&
      !needsFamily(c.id) &&
      !ids.includes(c.id) &&
      !clash.has(c.id),
  );
  // (none left of those: any other rare or epic)
  const wanted = free.filter((c) => rarities.includes(c.rarity));
  const epics = wanted.length ? wanted : free;
  if (epics.length === 0) return null;
  const advantage = epics[Math.floor(Math.random() * epics.length)].id;
  const pact = drawCard("pact", owned, [advantage, ...bossExclusions()]);
  return pact ? { advantage, pact: pact.id } : null;
};

/** Points added to the last floor's result (Alquimia), shown with it */
const addPointsToLastFloor = (key: string, extra: number) => {
  const run = useBabelStore.getState();
  const last = run.results[run.results.length - 1];
  if (!last || !extra) return;
  const from = last.pointsFrom ?? { base: last.points, cards: {}, extra: {} };
  const updated: FloorResult = {
    ...last,
    points: last.points + extra,
    pointsFrom: {
      ...from,
      extra: { ...from.extra, [key]: (from.extra[key] ?? 0) + extra },
    },
  };
  run.patch({ results: [...run.results.slice(0, -1), updated] });
};

/** Event: one of its three rewards, then the next floor */
export const chooseEvent = (option: EventOption) => {
  const run = useBabelStore.getState();
  if (run.phase !== "event" || run.pendingPick) return;
  if (run.eventOptions && !run.eventOptions.includes(option)) return;
  // (first, its game)
  if (trialOpen(run)) return;
  const tier = run.eventTier ?? PLAIN_TIER;
  log({
    type: "event",
    item: option,
    offered: run.eventOptions ?? undefined,
    tier,
    ...(run.eventTrial ? { hits: run.eventTrial.total } : {}),
  });
  switch (option) {
    case "bonus":
      // An extra floor now (same number), then the antesala of the next
      run.patch({ bonusFloor: true, eventOptions: null });
      goToFloor(run.floor, false);
      return;
    case "grace":
      run.patch({ grace: run.grace + 1, notice: "eventGrace" });
      break;
    case "push":
      run.patch({ push: true, notice: "eventPush" });
      break;
    case "bossWeak":
      run.patch({ bossWeak: true, notice: "eventBossWeak" });
      break;
    case "alchemy":
      addPointsToLastFloor("alchemy", run.coins * eventPower("alchemy", tier));
      useBabelStore.getState().patch({ coins: 0, notice: "eventAlchemy" });
      break;
    case "sacrifice":
      // Every extra life becomes +0,3 to the multiplier (the card says how many)
      run.patch({
        lives: 0,
        cards: [
          ...spendAllInstant(run.cards, "secondLife"),
          {
            id: "sacrifice",
            upgraded: false,
            since: run.floor,
            power: run.lives,
          },
        ],
        notice: "eventSacrifice",
      });
      break;
    case "golden":
      run.patch({ goldenWords: true, notice: "eventGolden" });
      break;
    case "hotFloor":
      run.patch({ hotFloor: true, notice: "eventHotFloor" });
      break;
    case "discount":
      run.patch({ shopDiscount: true, notice: "eventDiscount" });
      break;
    case "tailwind":
      addCard("tailwind");
      // (it takes some coins below silver; gold: improved, and it gives them)
      if (tier > PLAIN_TIER) improveOwned("tailwind");
      useBabelStore.getState().patch({
        coins: Math.max(0, useBabelStore.getState().coins + eventPower("windCoins", tier)),
      });
      useBabelStore.getState().patch({ notice: "eventCard:tailwind" });
      break;
    case "devilDeal": {
      // An epic advantage, and a pact with it (its punishment and its
      // multiplier)
      const deal = dealCards(run.cards, tier === 0 ? ["rare"] : tier === 1 ? ["rare", "epic"] : ["epic"]);
      if (!deal) return;
      addCard(deal.advantage);
      addCard(deal.pact);
      // (gold: both improved)
      if (tier > PLAIN_TIER) {
        improveOwned(deal.advantage);
        improveOwned(deal.pact);
      }
      // (every screen sees which two came out)
      useBabelStore.getState().patch({
        notice: `eventDeal:${deal.advantage}:${deal.pact}`,
        reveal: {
          n: (run.reveal?.n ?? 0) + 1,
          kind: "pick",
          card: deal.advantage,
          pact: deal.pact,
          votes: 0,
          voters: 0,
        },
      });
      break;
    }
  }
  openNext();
};

/** A card just taken, improved at once (if it can be) */
const improveOwned = (cardId: string) => {
  const run = useBabelStore.getState();
  if (!run.cards.some((c) => c.id === cardId && canUpgradeCard(c))) return;
  run.patch({ cards: run.cards.map((c): OwnedCard => (c.id === cardId ? { ...c, upgraded: true } : c)) });
  upgradedNow(cardId);
};

// ── The event's game (./trial) ─────────────────────────────────────────

/** Its game is still to be played: no reward yet */
const trialOpen = (run: { eventTrial?: BabelTrial | null }) => !!run.eventTrial && run.eventTrial.state !== "over";

let making = false;
/** The questions, on opening the event (solo / host). Without words (no
 *  connection), or if they take too long: only the rewards, as they always were */
export const openTrial = async () => {
  if (making || useBabelStore.getState().eventTrial?.state !== "loading") return;
  making = true;
  const made = await Promise.race([
    makeTrial(getPlayLanguage() === "en" ? "en" : "es", {
      kids: useGameStore.getState().gameDifficulty === "kids",
    }).catch(() => null),
    new Promise<null>((done) => setTimeout(() => done(null), TRIAL_LOAD_MS)),
  ]);
  making = false;
  const run = useBabelStore.getState();
  if (run.eventTrial?.state !== "loading") return;
  run.patch({ eventTrial: made && { state: "intro", hits: {}, total: 0, ...made } });
  if (!made && isRoomRun()) run.patch({ voteEndsAt: Date.now() + VOTE_MS });
};
const TRIAL_LOAD_MS = 8000;

export const startTrial = () => {
  const { eventTrial, patch } = useBabelStore.getState();
  if (eventTrial?.state !== "intro") return;
  const play: BabelTrial = { ...eventTrial, state: "play", hits: {} };
  patch({ eventTrial: isRoomRun() ? { ...play, ...trialRules(0), answers: {} } : play });
  if (isRoomRun()) armTrial();
};

/** A room: a game's rules, on every screen */
const trialRules = (at: number) => ({
  at,
  shown: false,
  ready: {},
  goAt: Date.now() + TRIAL_HOWTO_MS,
  startsAt: null,
});

let trialTimer: ReturnType<typeof setTimeout> | undefined;
/** Host: what the room's test is on (its rules, its game) ends by itself in
 *  time: nobody is waited for, for ever (someone may have gone). Also after
 *  a reload, with what was left */
export const armTrial = () => {
  clearTimeout(trialTimer);
  const trial = useBabelStore.getState().eventTrial;
  if (trial?.state !== "play" || trial.at === undefined || trial.shown) return;
  const kids = useGameStore.getState().gameDifficulty === "kids";
  trialTimer = setTimeout(trial.startsAt ? showTrial : playTrial, Math.max(0, trialEndsAt(trial, kids) - Date.now()));
};

/** A room: its rules read by everyone (or their time is up): the game, on
 *  every screen at the same moment */
const playTrial = () => {
  const { eventTrial, patch } = useBabelStore.getState();
  if (eventTrial?.state !== "play" || eventTrial.shown || eventTrial.startsAt) return;
  patch({ eventTrial: { ...eventTrial, startsAt: Date.now() + TRIAL_LEAD_MS } });
  armTrial();
};

/** A room: someone has read the rules (an older app doesn't say so: its
 *  answer does) */
export const readyTrial = (at: number, player: number | string) => {
  const { eventTrial, patch } = useBabelStore.getState();
  if (eventTrial?.state !== "play" || eventTrial.at !== at || eventTrial.startsAt || eventTrial.shown) return;
  patch({ eventTrial: { ...eventTrial, ready: { ...eventTrial.ready, [String(player)]: true } } });
  playIfAllReady();
};
const playIfAllReady = () => {
  const trial = useBabelStore.getState().eventTrial;
  if (trial?.at === undefined) return;
  const { at, ready } = trial;
  const voters = roomVoters();
  if (voters.length && voters.every((p) => ready?.[String(p.id)] || hasAnswered(trial, String(p.id), at))) playTrial();
};

/** A room: this game's result, on every screen (everyone has answered, the
 *  time is up, or nobody waits any longer) */
export const showTrial = () => {
  const { eventTrial, patch } = useBabelStore.getState();
  if (eventTrial?.state !== "play" || eventTrial.shown) return;
  clearTimeout(trialTimer);
  patch({ eventTrial: { ...eventTrial, shown: true } });
};

const showIfAllAnswered = () => {
  const trial = useBabelStore.getState().eventTrial;
  if (trial?.at === undefined) return;
  const { at } = trial;
  const voters = roomVoters();
  if (voters.length && voters.every((p) => hasAnswered(trial, String(p.id), at))) showTrial();
  else if (!trial.startsAt) playIfAllReady();
};

/** A room: someone's answer to a game (only the first; one that was on its
 *  way when the result came out still counts) */
export const answerTrial = (at: number, right: boolean, player: number | string) => {
  const { eventTrial, patch } = useBabelStore.getState();
  if (eventTrial?.state !== "play" || eventTrial.at !== at || hasAnswered(eventTrial, String(player), at)) return;
  // (null, not a hole: it travels as JSON)
  const mine = Array.from({ length: TRIAL_ROUNDS }, (_, i) => eventTrial.answers?.[String(player)]?.[i] ?? null);
  mine[at] = !!right;
  patch({ eventTrial: { ...eventTrial, answers: { ...eventTrial.answers, [String(player)]: mine } } });
  showIfAllAnswered();
};

/** A room: the result seen, on to the next game (or the rewards) */
export const nextTrial = () => {
  const { eventTrial, patch } = useBabelStore.getState();
  if (eventTrial?.state !== "play" || eventTrial.at === undefined || !eventTrial.shown) return;
  if (eventTrial.at + 1 >= eventTrial.rounds.length) return closeTrial();
  patch({ eventTrial: { ...eventTrial, ...trialRules(eventTrial.at + 1) } });
  armTrial();
  // (all of them with an older app: they have already done it)
  showIfAllAnswered();
};

/** It's over: how good the rewards come */
export const closeTrial = () => {
  const { eventTrial, patch } = useBabelStore.getState();
  if (eventTrial?.state !== "play") return;
  const total = trialTotal(eventTrial);
  patch({
    eventTrial: { ...eventTrial, state: "over", total },
    eventTier: trialTier(total),
    // (rooms: now the vote)
    ...(isRoomRun() ? { voteEndsAt: Date.now() + VOTE_MS } : {}),
  });
};

/** The five done at one's own pace, with so many right: alone, that's all; in
 *  a room, someone with an older app (its next answers aren't waited for) */
export const finishTrial = (hits: number, player: number | string = "me") => {
  const { eventTrial, patch } = useBabelStore.getState();
  if (eventTrial?.state !== "play" || eventTrial.hits[String(player)] !== undefined) return;
  const right = Math.max(0, Math.min(TRIAL_ROUNDS, Math.round(hits)));
  const all = { ...eventTrial.hits, [String(player)]: right };
  patch({ eventTrial: { ...eventTrial, hits: all } });
  if (!isRoomRun()) closeTrial();
  else showIfAllAnswered();
};

/** Segunda vida's lives, all spent (Sacrificio takes them) */
const spendAllInstant = (cards: OwnedCard[], id: string): OwnedCard[] =>
  cards.map((c) => (c.id === id ? { ...c, spent: c.count ?? 1 } : c));

/** Event, "mejora gratis": back to the rewards without improving */
export const cancelPick = () => {
  const run = useBabelStore.getState();
  if (run.phase === "event" && run.pendingPick === "upgrade") {
    run.patch({ pendingPick: null });
  }
};

/** Card picked after a floor */
export const chooseCard = (cardId: string) => {
  const run = useBabelStore.getState();
  const card = CARD_BY_ID[cardId];
  if (!card || !run.choice?.includes(cardId)) return;
  // The normal way's prize: this one improved (every screen sees the
  // hammer), then the card choice
  if (run.forging) {
    run.patch({
      cards: run.cards.map((c): OwnedCard => (c.id === cardId ? { ...c, upgraded: true } : c)),
      reveal: { n: (run.reveal?.n ?? 0) + 1, kind: "upgrade", card: cardId, relic: true },
      choice: null,
      forging: false,
      votes: {},
      voteEndsAt: 0,
    });
    upgradedNow(cardId);
    log({ type: "upgrade", id: cardId, item: "path" });
    openChoice();
    return;
  }
  // Every screen shows the card chosen (rooms: with its votes)
  run.patch({
    reveal: {
      n: (run.reveal?.n ?? 0) + 1,
      kind: "pick",
      card: cardId,
      votes: isRoomRun() ? Object.values(run.votes).filter((id) => id === cardId).length : 0,
      voters: isRoomRun() ? roomVoters().length : 0,
    },
  });
  log({ type: "pick", id: cardId, offered: run.choice });
  sfx("card");
  // A relic: it acts, then the elite floor's rare card
  if (card.kind === "relic") {
    applyRelic(cardId);
    useBabelStore.getState().patch({ choice: null, votes: {}, voteEndsAt: 0 });
    openChoice();
    return;
  }
  addCard(cardId);
  // Bendición: this one comes improved (if it can be; else the next),
  // with the hammer's window (what it turned into, animated) on every screen
  const blessed = useBabelStore.getState();
  if (blessed.blessPending && canUpgradeCard({ id: cardId, upgraded: false })) {
    // (and, since December 2026, one more of your cards of its kind,
    // advantage or pact, at random)
    const sameKind = blessed.cards.filter(
      (c) => c.id !== cardId && CARD_BY_ID[c.id]?.kind === card.kind && canUpgradeCard(c),
    );
    const also = sameKind.length ? sameKind[Math.floor(Math.random() * sameKind.length)].id : null;
    blessed.patch({
      blessPending: false,
      cards: spendInstant(
        blessed.cards.map((c): OwnedCard =>
          c.id === cardId || c.id === also ? { ...c, upgraded: true } : c,
        ),
        "relicBless",
      ),
      // (the other card's hammer comes right after: see BabelRevealLayer)
      reveal: {
        n: (blessed.reveal?.n ?? 0) + 1,
        kind: "upgrade",
        card: cardId,
        relic: true,
        ...(also ? { also } : {}),
      },
    });
    upgradedNow(cardId);
    if (also) upgradedNow(also);
  }
  useBabelStore.getState().patch({ lastPicked: [...run.lastPicked, cardId] });
  const after = useBabelStore.getState();
  // Comodín: a second card from the same choice
  if (after.wildcardPending && (after.choice?.length ?? 0) > 1) {
    after.patch({
      wildcardPending: false,
      choice: after.choice!.filter((id) => id !== cardId),
      picked: cardId,
      votes: {},
      voteEndsAt: isRoomRun() ? Date.now() + VOTE_MS : 0,
    });
    return;
  }
  after.patch({
    choice: null,
    picked: cardId,
    votes: {},
    voteEndsAt: 0,
    wildcardPending: false,
  });
  afterChoice();
};

/** None of the cards offered (Comodín, Bendición and Eco stay waiting for
 *  the next choice) */
export const skipChoice = () => {
  const run = useBabelStore.getState();
  if (run.phase !== "choice" || !run.choice?.length || !run.canSkip) return;
  log({ type: "pick", offered: run.choice });
  run.patch({
    choice: null,
    votes: {},
    voteEndsAt: 0,
  });
  afterChoice();
};

/** What can be voted in a card choice: its cards, and taking none */
export const choiceOptions = (run: Pick<BabelRunState, "choice" | "canSkip">): string[] =>
  !run.choice?.length ? [] : run.canSkip ? [...run.choice, SKIP_CARD] : run.choice;

/**
 * Room votes (cards, the event's rewards, the crossroads): the most voted
 * option; a tie is decided by the host's vote (when it is one of the tied
 * ones). Still tied, or nobody voted: at random with `rand`, none without.
 */
export const voteWinner = (
  votes: Record<string, string>,
  options: readonly string[],
  hostId: number | null,
  rand?: () => number,
): string | null => {
  const tally = new Map<string, number>();
  for (const id of Object.values(votes)) {
    if (options.includes(id)) tally.set(id, (tally.get(id) ?? 0) + 1);
  }
  const best = Math.max(0, ...tally.values());
  const tied = best > 0 ? [...tally].filter(([, n]) => n === best).map(([id]) => id) : [...options];
  const hostVote = hostId !== null ? votes[String(hostId)] : undefined;
  if (hostVote && tied.includes(hostVote)) return hostVote;
  if (best > 0 && tied.length === 1) return tied[0];
  return rand && tied.length ? tied[Math.floor(rand() * tied.length)] : null;
};

/** Room: the host's player id (its vote breaks a tie) */
export const roomHostId = (): number | null =>
  useRoomRealtimeStore.getState().players.find((p) => p.role === "host")?.id ??
  (isRoomHost() ? useGameStore.getState().playerId : null);

/** Room: the card vote is over (time, or everyone voted) */
export const closeVote = () => {
  const run = useBabelStore.getState();
  if (run.phase !== "choice" || !run.choice?.length) return;
  // (nobody voted: one of the cards, never none)
  const options = Object.keys(run.votes).length ? choiceOptions(run) : run.choice;
  const winner = voteWinner(run.votes, options, roomHostId(), Math.random);
  if (winner === SKIP_CARD) skipChoice();
  else if (winner) chooseCard(winner);
};

/** Room: the event's vote is over: its most voted reward */
export const closeEventVote = () => {
  const run = useBabelStore.getState();
  if (run.phase !== "event" || run.pendingPick || !run.eventOptions?.length) return;
  const winner = voteWinner(
    run.eventVotes,
    run.eventOptions,
    roomHostId(),
    Math.random,
  );
  if (winner) chooseEvent(winner as EventOption);
};

/** Room crossroads: the path the votes take now (no winner yet: none) */
const pathFromVotes = (votes: Record<string, boolean>): boolean | null => {
  const asText = Object.fromEntries(
    Object.entries(votes).map(([id, elite]) => [id, elite ? "elite" : "normal"]),
  );
  const winner = voteWinner(asText, ["normal", "elite"], roomHostId());
  return winner === null ? null : winner === "elite";
};

/** Room: every voter has voted (the cards' vote, or the given one) */
export const allVoted = (votes: Record<string, unknown> = useBabelStore.getState().votes) => {
  const voters = roomVoters();
  return voters.length > 0 && voters.every((p) => votes[String(p.id)] !== undefined);
};

/** Room, before the boss: everyone ready (who starts it counts as ready) */
export const allReady = (startedBy?: number | null) => {
  const run = useBabelStore.getState();
  return roomVoters().every((p) => p.id === startedBy || run.ready[String(p.id)]);
};

/** Room: who can vote (players online; the host too when it plays) */
export const roomVoters = () => {
  const rt = useRoomRealtimeStore.getState();
  const hostPlays = hostPlaysNow();
  return rt.players.filter(
    (p) => (p.role === "player" || hostPlays) && !!rt.online[`${p.role}:${p.id}`],
  );
};

/** From the floor summary: the card choice */
/** Score screen → the floor's summary */
export const continueAfterScore = () => {
  const run = useBabelStore.getState();
  if (run.phase !== "score") return;
  // The floor's points have its words too: nothing left for a summary (its
  // phase stays for older apps and saved runs)
  run.patch({ phase: "summary" });
  continueAfterSummary();
};

export const continueAfterSummary = () => {
  const after = useBabelStore.getState();
  if (after.phase !== "summary") return;
  // After the event's extra floor: no card, straight to the next floor's
  // antesala
  if (after.bonusFloor) {
    after.patch({ bonusFloor: false, picked: null });
    openNext();
    return;
  }
  after.patch({ picked: null });
  openChoice();
};

/** Caja fuerte: coins for the ones left when leaving the shop */
export const vaultCoins = (coins: number, e: ReturnType<typeof effects>) =>
  e.vaultPct > 0 ? Math.min(e.vaultMax, Math.floor((coins * e.vaultPct) / 100)) : 0;

export const leaveShop = () => {
  const run = useBabelStore.getState();
  if (run.phase !== "shop" || run.pendingPick || run.bossOptions) return;
  const vault = vaultCoins(run.coins, effects());
  run.patch({
    shop: null,
    pendingPick: null,
    bossOptions: null,
    ...(vault ? { coins: run.coins + vault, notice: `vault:${vault}` } : {}),
  });
  openNext();
};

/** The shops (the floor they come after) where the run bought VIDA EXTRA */
const livesBought = () =>
  useBabelStore
    .getState()
    .log.filter((l) => l.type === "buy" && l.item === "extraLife")
    .map((l) => l.floor);

export const rerollShop = () => {
  const run = useBabelStore.getState();
  const price = rerollPrice(run.rerolls, effects());
  // Not while a bought item waits for its card or the boss is being picked
  if (run.coins < price || run.pendingPick || run.bossOptions) return;
  // (the extra life: not always after a reroll; in the last shop, less
  // often without CORAZONES cards; one a shop, since 28 December 2026)
  const bought = livesBought();
  const shop = generateShop(run.floor, run.cards, shopEffects(), Math.random, run.seenShop, {
    exclude: shopExclusions(run.floor),
    lifeChance: bought.includes(run.floor) ? 0 : shopLifeChance(run.cards, run.floor, true),
    livesBought: bought.length,
  });
  log({ type: "reroll", price, ...shopOffered(shop) });
  run.patch({
    coins: run.coins - price,
    rerolls: run.rerolls + 1,
    shop,
    seenShop: [...run.seenShop, ...shop.map(offerSeenKey)],
    shopVotes: {},
    pendingPick: null,
  });
};

/** Can this be paid (Usura: not if it leaves too few coins)? */
export const canAfford = (coins: number, price: number) =>
  coins >= price && (price === 0 || coins - price >= effects().minCoinsKept);

/** Result of buying, for the shop to show: what the chest gave, etc. */
export type BuyResult =
  | { ok: false }
  | {
      ok: true;
      chest?: string | null;
      /** Tragaperras: the coins it gave, and what it cost */
      jackpot?: number;
      paid?: number;
      needsPick?: "exorcist" | "blacksmith" | "swap";
      bossOptions?: BossId[];
    };

export const buy = (offerKey: string): BuyResult => {
  const run = useBabelStore.getState();
  const found = run.shop?.find((o) => o.key === offerKey);
  // Llave maestra: this one is free
  const offer = found && run.freeItem ? { ...found, price: 0 } : found;
  if (!offer || !canAfford(run.coins, offer.price) || run.pendingPick || run.bossOptions) {
    return { ok: false };
  }
  if (run.freeItem) run.patch({ freeItem: false });
  log({ type: "buy", item: offer.item, id: offer.cardId, price: offer.price });
  const remaining = run.shop!.filter((o) => o.key !== offerKey);
  // Bought: the votes for it are done
  const shopVotes = Object.fromEntries(
    Object.entries(run.shopVotes).filter(([, k]) => k !== offerKey),
  );
  const pay = { coins: run.coins - offer.price, shop: remaining, shopVotes };
  sfx("buy");

  switch (offer.item) {
    case "extraLife":
      // Corazón roto mejorado: the life becomes points
      if (effects().livesToPoints) {
        run.patch(pay);
        addPointsToLastFloor("noLives", effects().livesToPoints);
        return { ok: true };
      }
      run.patch({ ...pay, lives: run.lives + 1 });
      return { ok: true };
    case "freeze":
      run.patch({ ...pay, freezes: run.freezes + 1 });
      return { ok: true };
    case "magnifier":
      run.patch({ ...pay, magnifiers: run.magnifiers + 1 });
      return { ok: true };
    case "ladder":
      run.patch({ ...pay, skipNext: true });
      return { ok: true };
    case "amulet":
      run.patch({ ...pay, amuletPending: true });
      return { ok: true };
    case "wildcard":
      run.patch({ ...pay, wildcardPending: true });
      return { ok: true };
    case "umbrella":
      run.patch({ ...pay, umbrellaPending: true });
      return { ok: true };
    case "jackpot": {
      const won = Math.floor(Math.random() * (JACKPOT_MAX + 1));
      run.patch({
        ...pay,
        coins: pay.coins + won,
        // (rooms: the reels on every screen, see BabelRevealLayer)
        reveal: { n: (run.reveal?.n ?? 0) + 1, kind: "slots", won, paid: offer.price },
      });
      logGot(won);
      return { ok: true, jackpot: won, paid: offer.price };
    }
    case "card":
      if (!offer.cardId) return { ok: false };
      run.patch(pay);
      addCard(offer.cardId);
      return { ok: true };
    case "chest": {
      const won = openChest(run.cards);
      run.patch({
        ...pay,
        reveal: { n: (run.reveal?.n ?? 0) + 1, kind: "chest", card: won },
      });
      logGot(won ?? "");
      if (won) addCard(won);
      return { ok: true, chest: won };
    }
    case "sage": {
      const first = bossFor();
      const second = bossFor([first]);
      run.patch({ ...pay, bossOptions: [first, second] });
      return { ok: true, bossOptions: [first, second] };
    }
    case "exorcist":
    case "blacksmith":
    case "swap":
      run.patch({ ...pay, pendingPick: offer.item });
      return { ok: true, needsPick: offer.item };
  }
  return { ok: false };
};

/** What some pacts do the moment they are improved: Purista +1 life;
 *  Corazón roto turns the lives you have into points */
const upgradedNow = (cardId: string) => {
  const run = useBabelStore.getState();
  // Eco / Tijeras mejoradas: one more use (Segunda vida mejorada: Fénix,
  // in its apply; it gave 5 coins before December 2026)
  if (cardId === "echo" || cardId === "scissors") {
    run.patch({
      cards: keepInstant(run.cards, cardId, 1, run.floor),
      ...(cardId === "echo" ? { echoPending: true, scissorsPending: true } : { scissorsPending: true }),
    });
  }
  if (cardId === "purist") {
    if (effects().livesToPoints) addPointsToLastFloor("noLives", effects().livesToPoints);
    else run.patch({ lives: run.lives + 1 });
  }
  if (cardId === "noLives" && run.lives > 0) {
    addPointsToLastFloor("noLives", run.lives * effects().livesToPoints);
    useBabelStore.getState().patch({ lives: 0 });
  }
};

const canUpgradeCard = (o: OwnedCard) => canUpgrade(o);
/** Segunda vida mejorada: coins */
export const SECOND_LIFE_UP_COINS = 5;

/**
 * Exorcista: drop a pact · Herrero / evento: improve a card (an advantage
 * does more, a pact multiplies more) · Trueque: the card for another one of
 * the same kind. Returns the new card's id (Trueque) when there is one.
 */
export const resolvePick = (cardId: string): string | null => {
  const run = useBabelStore.getState();
  const owned = run.cards.find((c) => c.id === cardId);
  if (!owned) return null;
  if (run.pendingPick === "exorcist") {
    run.patch({
      cards: run.cards.filter((c) => c.id !== cardId),
      pendingPick: null,
    });
  } else if (run.pendingPick === "blacksmith" || run.pendingPick === "upgrade") {
    if (!canUpgradeCard(owned)) return null;
    const fromEvent = run.pendingPick === "upgrade";
    run.patch({
      cards: run.cards.map((c): OwnedCard => (c.id === cardId ? { ...c, upgraded: true } : c)),
      pendingPick: null,
      reveal: { n: (run.reveal?.n ?? 0) + 1, kind: "upgrade", card: cardId },
    });
    upgradedNow(cardId);
    if (!fromEvent) log({ type: "upgrade", id: cardId, item: "blacksmith" });
    if (fromEvent) {
      log({
        type: "event",
        item: "upgrade",
        id: cardId,
        offered: run.eventOptions ?? undefined,
      });
      run.patch({ notice: `eventUpgrade:${cardId}` });
      openNext();
    }
  } else if (run.pendingPick === "swap") {
    if (isInstant(cardId)) return null;
    const kind = CARD_BY_ID[cardId]?.kind ?? "advantage";
    const rest = run.cards.filter((c) => c.id !== cardId);
    // Something new, of the same kind, that clashes with nothing you keep
    const next = drawCard(kind, run.cards, [...conflictsWith(rest.map((c) => c.id)), ...shopExclusions(run.floor)], Math.random, {
      floor: run.floor,
    });
    if (!next) {
      run.patch({ pendingPick: null });
      return null;
    }
    run.patch({ cards: rest, pendingPick: null });
    log({ type: "swap", id: cardId, got: next.id });
    addCard(next.id);
    return next.id;
  }
  return null;
};

export const chooseBoss = (bossId: BossId) => {
  const run = useBabelStore.getState();
  if (run.bossOptions && !run.bossOptions.includes(bossId)) return;
  run.patch({ bossId, bossOptions: null });
};

/** The run is over (won, lost, or given up): score, save, end screen */
export const finishRun = (won: boolean) => {
  const run = useBabelStore.getState();
  if (run.finished) return;
  const game = useGameStore.getState();
  const e = effects();
  const score = computeScore(run.results, run.coins, e, run.errors);
  const durationMs = Date.now() - run.startedAt;
  run.patch({
    finished: true,
    won,
    score,
    durationMs,
    choice: null,
    shop: null,
    phase: "finished",
  });
  const reached = won ? BOSS_FLOOR : run.floor;
  const room = isRoomRun();
  const rt = useRoomRealtimeStore.getState();
  if (room && game.roomCode) {
    // Only the room's state: its score goes to run_scores (below), not to
    // the infinite ranking
    const code = game.roomCode;
    void withRetry(() => finishRoundToLost(code)).then(() => roomRealtime.resync());
  }
  insertRunScore({
    mode: "babel",
    difficulty: game.gameDifficulty,
    language: getPlayLanguage(),
    // Rooms: the group's name (or the host's, with a main screen)
    name: room ? rt.room?.name || game.playerName : soloPlayName(),
    players: room ? "multi" : "single",
    score: score.total,
    level: reached,
    won,
    durationMs,
    details: {
      cards: run.cards,
      floors: run.results,
      boss: run.bossId,
      errors: run.errors,
      breakdown: score,
      log: run.log,
      ...(room
        ? {
            room: game.roomCode,
            players: rt.players
              .filter((p) => p.role === "player" || game.hostPlays)
              .map((p) => p.name),
          }
        : {}),
    },
  }).then(({ error }) => {
    if (error) console.error("Error saving BABEL score:", error);
  });
  game.setMode("lost");
};

/** Leaving the run: forget it (start screen) */
export const resetBabelRun = () => {
  useBabelStore.getState().patch({ ...INITIAL_RUN });
};

// ── Room: what the host does with each action ───────────────────────────

/** Host side of the floor being played (set by useBabelFloor) */
let floorApi: {
  climb: () => void;
  freeze: () => void;
  reveal: () => void;
} | null = null;
export const setBabelFloorApi = (api: typeof floorApi) => {
  floorApi = api;
};

/** Wrong word sent by anyone: penalties and the boss's heal (host) */
let wrongWordHandler: (() => void) | null = null;
export const setBabelWrongWordHandler = (h: (() => void) | null) => {
  wrongWordHandler = h;
};

/** A player of the room (the host's device, only when it plays) */
const canBeCaptain = (id: number) =>
  useRoomRealtimeStore.getState().players.some((p) => p.id === id && (p.role === "player" || hostPlaysNow()));

const handleAction = (from: number, action: BabelAction) => {
  const run = useBabelStore.getState();
  const game = useGameStore.getState();
  const isHost = from === game.playerId;
  const isCaptain = run.captainId !== null && from === run.captainId;
  const steer = isHost || isCaptain;
  switch (action.type) {
    // Someone else is the captain from now on (any screen; also when the
    // one who was comes back)
    case "captain":
      if (steer && canBeCaptain(action.id)) {
        run.patch({ captainId: action.id, captainAway: null });
        pickLeader(action.id);
      }
      return;
    case "vote":
      if (run.phase !== "choice" || !choiceOptions(run).includes(action.cardId)) return;
      run.patch({ votes: { ...run.votes, [String(from)]: action.cardId } });
      return;
    // After a while the captain (or the host) closes the vote as it is
    case "closeVote":
      if (steer && run.phase === "choice" && (Date.now() >= run.voteEndsAt || allVoted())) {
        closeVote();
      }
      return;
    case "rerollChoice":
      if (steer) rerollChoice();
      return;
    // Shop: anyone says what they would buy (again: takes it back)
    // (set, not toggled: a message that arrives twice changes nothing; null
    // takes the vote back)
    case "shopVote": {
      if (run.phase !== "shop") return;
      const votes = { ...run.shopVotes };
      if (!action.key) delete votes[String(from)];
      else votes[String(from)] = action.key;
      run.patch({ shopVotes: votes });
      return;
    }
    // Event: everyone votes a reward (the most voted is taken, see
    // closeEventVote)
    case "eventVote": {
      if (run.phase !== "event" || run.pendingPick || trialOpen(run)) return;
      const votes = { ...run.eventVotes };
      if (!action.option) delete votes[String(from)];
      else votes[String(from)] = action.option;
      run.patch({ eventVotes: votes });
      return;
    }
    // Its game: the captain (or the host) starts it for everyone; each one
    // says how it went, and who is left can stop being waited for
    case "trialStart":
      if (steer && run.phase === "event") startTrial();
      return;
    case "trialDone":
      if (run.phase === "event") finishTrial(action.hits, from);
      return;
    case "trialReady":
      if (run.phase === "event") readyTrial(action.at, from);
      return;
    case "trialAnswer":
      if (run.phase === "event") answerTrial(action.at, action.right, from);
      return;
    case "trialClose":
      if (steer && run.phase === "event") showTrial();
      return;
    case "trialNext":
      if (steer && run.phase === "event") nextTrial();
      return;
    case "closeEventVote":
      if (
        steer &&
        run.phase === "event" &&
        (Date.now() >= run.voteEndsAt || allVoted(run.eventVotes))
      ) {
        closeEventVote();
      }
      return;
    // Crossroads: everyone votes a path; the most voted is the one taken
    // (a tie: the host's vote; else none yet). (An older app's captain
    // sends "path": its vote too)
    case "path":
    case "pathVote": {
      if (run.phase !== "next" || !ELITE_FLOORS.includes(run.floor + 1)) return;
      const votes = { ...run.pathVotes };
      if (action.elite === null) delete votes[String(from)];
      else votes[String(from)] = action.elite;
      run.patch({ pathVotes: votes, eliteNext: pathFromVotes(votes) });
      return;
    }
    // Before the boss: each player says they're ready
    case "ready": {
      if (run.phase !== "next") return;
      const ready = { ...run.ready };
      if (action.value) ready[String(from)] = true;
      else delete ready[String(from)];
      run.patch({ ready });
      return;
    }
    case "wrong":
      if (run.phase === "floor") wrongWordHandler?.();
      return;
    // A present: whoever taps it takes a layer off for everyone
    case "unwrap": {
      if (run.phase !== "floor" || !run.giftTaps) return;
      const key = giftKey(action);
      run.patch({ giftTaps: { ...run.giftTaps, [key]: (run.giftTaps[key] ?? 0) + 1 } });
      return;
    }
    // Ladrón: anyone who writes a covered word gets it back
    case "recover":
      if (run.phase === "floor") recoverStolenWord(action.word);
      return;
    // The cards' powers: only the captain
    case "freeze":
      if (isCaptain && run.phase === "floor") floorApi?.freeze();
      return;
    case "climb":
      if (isCaptain && run.phase === "floor") floorApi?.climb();
      return;
    case "reveal":
      if (isCaptain && run.phase === "floor") floorApi?.reveal();
      return;
    case "cancelPick":
      if (steer) cancelPick();
      return;
    // The chest / improved card / chosen card window: the captain (or the
    // host) closing it closes it on every screen
    case "closeReveal":
      if (steer && run.reveal?.n === action.n && !run.reveal.closed) {
        run.patch({ reveal: { ...run.reveal, closed: true } });
      }
      return;
    // Moving on and the shop: the captain or the host
    case "continue":
      if (!steer) return;
      if (run.phase === "life") retryFloor();
      else if (run.phase === "next") {
        // The boss waits for everyone to be ready (or a forced start)
        // (its screen, after: already ready)
        if (run.floor + 1 >= BOSS_FLOOR && !run.floorIntro && !action.force && !allReady(from))
          return;
        startNextFloor();
      } else if (run.phase === "score") continueAfterScore();
      else continueAfterSummary();
      return;
    // (an older app's captain: the reward straight away)
    case "event":
      if (steer) chooseEvent(action.option);
      return;
    case "leaveShop":
      if (steer) leaveShop();
      return;
    case "buy":
      if (steer && run.phase === "shop") buy(action.key);
      return;
    case "reroll":
      if (steer && run.phase === "shop") rerollShop();
      return;
    case "pick":
      if (steer && (run.phase === "shop" || run.phase === "event")) resolvePick(action.cardId);
      return;
    case "chooseBoss":
      if (steer && (run.phase === "shop" || run.phase === "next")) {
        chooseBoss(action.bossId as BossId);
      }
      return;
    // Strategy cards: the captain (or the host) chooses
    case "plan":
      if (steer) setPlan(action.cardId, action.pick);
      return;
    case "planDone":
      if (steer) setPlanDone(action.value);
      return;
    case "introBack":
      if (steer) closeFloorIntro();
      return;
  }
};
setBabelActionHandler(handleAction);
