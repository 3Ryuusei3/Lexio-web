/**
 * INFINITO arcade: how far runs go. Real boards (the game's pickBoard and
 * level rules) and the real run rules (settleRound: time, lives, eras);
 * the player is a model: each word on the board gets found after a random
 * time that grows with its length, with how rare it is and with the
 * level's challenges. Profiles are calibrated on level 1 boards (share of
 * the words they find in 90 s). The era's rules count where they touch
 * the goal, the clock, the streak or the RED. The LEXIO ladder is played
 * over the times the model found its words (points, how often each step
 * comes); the X tile and the hint letters aren't (the model doesn't use
 * them, so real players fill the bar more often than it says).
 *
 *   node node_modules/vite-node/vite-node.mjs scripts/sim-arcade.ts [runs] [dict]
 */
import { readFileSync } from "node:fs";

import { getLanguageConstants } from "../src/constant";
import arcadeMode, { THRESHOLD_LEN, arcadeBoardSpec } from "../src/modes/arcade";
import { ON_TIME_PCT } from "../src/modes/arcade/scoring";
import { START_TIME, drawArcadeMechanics, eraOf, goalPct, isThreshold } from "../src/modes/arcade/eras";
import { eraEffectsFor } from "../src/modes/arcade/eraRules";
import { newRun, settleRound } from "../src/modes/arcade/run";
import { emptyLexio, lexioOnWord, lexioSettle, lexioTier, TIER_HYPER, TIER_SUPER } from "../src/modes/arcade/lexio";
import type { MechanicKey } from "../src/modes/types";
import { pickBoard } from "../src/utils/pickBoard";

const RUNS = Number(process.argv[2] ?? 300);
const DICT = (process.argv[3] ?? "medium") as "easy" | "medium" | "hard";
const MAX_LEVEL = 90;

const load = (f: string): string[] =>
  JSON.parse(readFileSync(new URL(`../src/data/${f}.json`, import.meta.url), "utf8")).words;
const words = load(DICT);
const easyWords = load("easy");
const easySet = new Set(easyWords);
const { POINTS_PER_LETTER, RARE_LETTERS } = getLanguageConstants("es");
const points = (w: string) =>
  w.split("").reduce((s, l) => s + ((POINTS_PER_LETTER as Record<string, number>)[l] ?? 0), 0);

// Seeded random numbers (the same runs every time)
let seed = 12345;
const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const expo = (mean: number) => -Math.log(1 - rand()) * mean;

/** How much harder each challenge makes finding words (model) */
const PENALTY: Record<MechanicKey, number> = {
  still: 1.03,
  dark: 1.1,
  lightning: 1.08,
  fake: 1.1,
  hidden: 1.15,
  mirrored: 1.15,
  first: 1.06,
};
/** Seconds to type a word and press Enter */
const TYPE_S = 1.6;

const wordMean = (w: string, tau: number, mech: MechanicKey[]) =>
  tau *
  (1 + 0.4 * (w.length - 4)) *
  (easySet.has(w) ? 1 : 2) *
  mech.reduce((m, k) => m * PENALTY[k], 1);

/** One round: the words found in `seconds`, in the order they came */
function playRound(list: string[], seconds: number, tau: number, mech: MechanicKey[]) {
  const times = list
    .map((w) => ({ w, t: expo(wordMean(w, tau, mech)) }))
    .sort((a, b) => a.t - b.t);
  const found: { w: string; at: number }[] = [];
  let typing = 0;
  for (const { w, t } of times) {
    const at = t + typing + TYPE_S;
    if (at > seconds) break;
    found.push({ w, at });
    typing += TYPE_S;
  }
  return found;
}

const boardCache = new Map<number, { word: string; possibleWords: string[] }[]>();
function boardFor(level: number) {
  let pool = boardCache.get(level);
  if (!pool) {
    pool = [];
    boardCache.set(level, pool);
  }
  if (pool.length < 40) {
    const b = pickBoard({
      words,
      easyWords,
      board: arcadeBoardSpec(level, "es"),
      rareLetters: RARE_LETTERS,
      rand,
    });
    pool.push(b);
    return b;
  }
  return pool[Math.floor(rand() * pool.length)];
}

/** The profile's base seconds per word, so it finds `share` of a level 1
 *  board's words in 90 s */
function calibrate(share: number) {
  let lo = 0.5;
  let hi = 200;
  for (let i = 0; i < 30; i++) {
    const tau = (lo + hi) / 2;
    let got = 0;
    let all = 0;
    for (let k = 0; k < 150; k++) {
      const b = boardFor(1);
      got += playRound(b.possibleWords, 90, tau, []).length;
      all += b.possibleWords.length;
    }
    if (got / all > share) lo = tau;
    else hi = tau;
  }
  return (lo + hi) / 2;
}

interface RunResult {
  level: number;
  score: number;
  time: number;
  livesUsed: number;
  bestStreak: number;
  bestRacha: number;
  /** Share of the levels passed that were on time */
  onTime: number;
  /** Minutes played (rounds, plus 25 s between levels) */
  minutes: number;
  /** Levels played; in how many MODO LEXIO / SÚPER LEXIO came; HIPER */
  levels: number;
  withLexio: number;
  withSuper: number;
  hyper: number;
  /** MODO LEXIO starts in all (refills too) */
  fills: number;
  /** Letters' points and what the ladder added */
  letters: number;
  lexio: number;
  /** By era: [levels, with MODO LEXIO] */
  byEra: Record<number, [number, number]>;
}
function simulateRun(tau: number, failsAt: number[], passPct: number[][]) {
  let run = newRun(rand);
  let level = 1;
  let gameTime = START_TIME;
  let previous: MechanicKey[] = [];
  let passedN = 0;
  let onTimeN = 0;
  const st = { minutes: 0, levels: 0, withLexio: 0, withSuper: 0, hyper: 0, fills: 0, letters: 0, lexio: 0, byEra: {} as Record<number, [number, number]> };
  let hyperUsed = false;
  const result = () => ({
    ...st,
    level,
    score: run.score,
    time: gameTime,
    livesUsed: run.livesUsed,
    bestStreak: run.bestStreak,
    bestRacha: run.bestRacha,
    onTime: passedN ? onTimeN / passedN : 0,
  });
  while (level <= MAX_LEVEL) {
    // (in this game's order of challenges)
    const mech = drawArcadeMechanics(level, previous, rand, run.order);
    previous = mech;
    const board = boardFor(level);
    const total = board.possibleWords.reduce((s, w) => s + points(w), 0);
    // This game's era rules (alone)
    const fx = eraEffectsFor(eraOf(level), { seed: run.ruleSeed, room: false });
    const goal = Math.ceil((total * goalPct(level, fx.goalDelta, fx.thresholdExtra)) / 100);
    const clock = gameTime + fx.extraSeconds;
    const found = playRound(board.possibleWords, clock, tau, mech);
    // The player presses TERMINAR once there's nothing quick left: at the
    // goal plus what comes within the next 6 s
    let got = 0;
    let reachedAt: number | null = null;
    let end = clock;
    let used = 0;
    for (const f of found) {
      if (reachedAt !== null && f.at > reachedAt + 6) {
        end = reachedAt + 6;
        break;
      }
      got += points(f.w);
      used++;
      if (reachedAt === null && got >= goal) reachedAt = f.at;
    }
    if (reachedAt !== null && used === found.length) end = Math.min(clock, (found[used - 1]?.at ?? 0) + 2);
    const passed = got >= goal;
    // The LEXIO ladder over the words that counted
    let lx = emptyLexio();
    const tuning = { comboWindowMs: fx.comboWindowMs, barFactor: fx.barFactor, refillFactor: fx.refillFactor, msFactor: fx.lexioMsFactor };
    let lexioExtra = 0;
    let sum = 0;
    let fillsHere = 0;
    let superHere = false;
    for (const f of found.slice(0, used)) {
      const at = f.at * 1000;
      lx = lexioSettle(lx, at, tuning);
      if (lx.tier > 0) lexioExtra += points(f.w) * (lexioTier(lx.tier, sum >= goal).multiplier - 1);
      sum += points(f.w);
      const x = lexioOnWord(lx, { at, length: f.w.length, usesX: false, boardWords: board.possibleWords.length, maxTier: hyperUsed ? TIER_SUPER : TIER_HYPER }, tuning);
      lx = x.state;
      if (x.filled) fillsHere++;
      if (x.tierUp === TIER_SUPER) superHere = true;
      if (x.tierUp === TIER_HYPER) { hyperUsed = true; st.hyper++; }
    }
    st.levels++;
    st.fills += fillsHere;
    if (fillsHere) st.withLexio++;
    if (superHere) st.withSuper++;
    st.letters += got;
    st.lexio += lexioExtra;
    const eb = (st.byEra[eraOf(level)] ??= [0, 0]);
    eb[0]++;
    if (fillsHere) eb[1]++;
    st.minutes += (Math.min(end, clock) + 25) / 60;
    // The streak: the goal on time, the threshold's long word
    const onTime = reachedAt !== null && reachedAt <= clock * (1 - ON_TIME_PCT / 100);
    const longLen = isThreshold(level) && eraOf(level) > 1 ? THRESHOLD_LEN(eraOf(level)) : 99;
    const longWord = found.slice(0, used).some((f) => f.w.length >= longLen);
    const pct = Math.round((got / total) * 100);
    (passPct[level] ??= []).push(pct);
    const r = settleRound(run, {
      level,
      letterPoints: got,
      lexioExtra,
      mechanics: mech.length,
      secondsLeft: passed ? Math.max(0, Math.round(clock - end)) : 0,
      completionPct: pct,
      passed,
      isPerfect: used === board.possibleWords.length,
      gameTime,
      effects: fx,
      onTime,
      longWord,
      longestFound: found
        .slice(0, used)
        .some((f) => f.w.length >= Math.max(...board.possibleWords.map((w) => w.length))),
    });
    run = r.run;
    if (passed) {
      passedN++;
      if (onTime) onTimeN++;
    }
    if (!passed) failsAt.push(level);
    if (r.outcome.gameOver) return result();
    gameTime += r.outcome.seconds;
    if (!r.outcome.repeat) level++;
  }
  return result();
}

const PROFILES: [string, number][] = [
  ["casual (45 %)", 0.45],
  ["normal (60 %)", 0.6],
  ["good (75 %)", 0.75],
  ["expert (88 %)", 0.88],
];

const q = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};

console.log(`dictionary: ${DICT}, ${RUNS} runs per profile\n`);
// Boards by level
const boardRows: string[] = [];
for (const lv of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 17, 18, 20, 21, 25, 30, 40]) {
  const bs = Array.from({ length: 25 }, () => boardFor(lv));
  const avg = (f: (b: (typeof bs)[0]) => number) => (bs.reduce((s, b) => s + f(b), 0) / bs.length).toFixed(1);
  boardRows.push(
    `L${lv}\twords ${avg((b) => b.possibleWords.length)}\tbase ${avg((b) => b.word.length)} letters\tcommon ${avg(
      (b) => (100 * b.possibleWords.filter((w) => easySet.has(w)).length) / b.possibleWords.length,
    )} %\tgoal ${arcadeMode.levelConfig(lv, { language: "es", difficulty: "medium" }).objectivePct} %`,
  );
}
console.log(boardRows.join("\n"), "\n");

for (const [name, share] of PROFILES) {
  const tau = calibrate(share);
  const fails: number[] = [];
  const pcts: number[][] = [];
  const results: RunResult[] = Array.from({ length: RUNS }, () => simulateRun(tau, fails, pcts));
  const lv = results.map((r) => r.level);
  const reach = (l: number) => ((100 * lv.filter((x) => x >= l).length) / RUNS).toFixed(0);
  const avgPct = (l: number) =>
    pcts[l] ? (pcts[l].reduce((a, b) => a + b, 0) / pcts[l].length).toFixed(0) : "–";
  console.log(
    `${name}: ${tau.toFixed(1)} s/word · ends at level p10 ${q(lv, 0.1)} · median ${q(lv, 0.5)} · p90 ${q(lv, 0.9)}` +
      ` · era ${eraOf(q(lv, 0.5))} · score median ${q(results.map((r) => r.score), 0.5)}` +
      ` · time at the end ${q(results.map((r) => r.time), 0.5)} s`,
  );
  console.log(
    `   reach L4 ${reach(4)} % · L7 ${reach(7)} % · L10 ${reach(10)} % · L13 ${reach(13)} % · L19 ${reach(19)} % · L22 ${reach(22)} % · L30 ${reach(30)} % · L45 ${reach(45)} %`,
  );
  console.log(
    `   % of the board by level: L1 ${avgPct(1)} · L3 ${avgPct(3)} · L6 ${avgPct(6)} · L10 ${avgPct(10)} · L15 ${avgPct(15)} · L20 ${avgPct(20)} · L30 ${avgPct(30)}`,
  );
  console.log(
    `   streak: best p50 ${q(results.map((r) => r.bestStreak), 0.5)} (×${q(results.map((r) => r.bestRacha), 0.5)})` +
      ` · p90 ${q(results.map((r) => r.bestStreak), 0.9)} (×${q(results.map((r) => r.bestRacha), 0.9)})` +
      ` · levels on time ${Math.round(100 * (results.reduce((a, r) => a + r.onTime, 0) / RUNS))} %`,
  );
  const tot = (f: (r: RunResult) => number) => results.reduce((a, r) => a + f(r), 0);
  const mins = results.map((r) => r.minutes);
  console.log(
    `   minutes: p10 ${q(mins, 0.1).toFixed(0)} · median ${q(mins, 0.5).toFixed(0)} · p90 ${q(mins, 0.9).toFixed(0)}` +
      ` · LEXIO: in ${Math.round((100 * tot((r) => r.withLexio)) / tot((r) => r.levels))} % of the levels (${(tot((r) => r.fills) / tot((r) => r.levels)).toFixed(2)} a level)` +
      ` · SÚPER in ${Math.round((100 * tot((r) => r.withSuper)) / tot((r) => r.levels))} % · HIPER in ${Math.round((100 * tot((r) => Math.min(1, r.hyper))) / RUNS)} % of the games` +
      ` · the ladder adds ${Math.round((100 * tot((r) => r.lexio)) / tot((r) => r.letters))} % to the letters`,
  );
  const eras: Record<number, [number, number]> = {};
  for (const r of results)
    for (const [e, [n, w]] of Object.entries(r.byEra)) {
      const x = (eras[Number(e)] ??= [0, 0]);
      x[0] += n;
      x[1] += w;
    }
  console.log(
    `   levels with MODO LEXIO by era: ${Object.entries(eras).slice(0, 12).map(([e, [n, w]]) => `E${e} ${Math.round((100 * w) / n)} %`).join(" · ")}`,
  );
  const failHist: Record<string, number> = {};
  for (const f of fails) {
    const e = `E${eraOf(f)}${f % 3 === 0 ? "★" : ""}`;
    failHist[e] = (failHist[e] ?? 0) + 1;
  }
  console.log(`   fails: ${Object.entries(failHist).slice(0, 14).map(([k, v]) => `${k}:${v}`).join(" ")}\n`);
}
