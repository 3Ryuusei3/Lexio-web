/**
 * BABEL's bosses, one against another: the same boards (floor 10's) and the
 * same model of a player, only the boss's rules change. It says how often it
 * is beaten and in how many words, to compare them: the numbers of a real
 * game also have the cards, which the model doesn't.
 *
 * The player thinks of one word at a time, the short ones sooner. Each rule
 * costs what it stops: the letters off or taken, the time; a shuffle, a
 * little more thinking; a wait, the wait. A guarded word (El Remolino's eye,
 * El Camaleón) is kept for later, or now and then written for nothing.
 *
 *   node --experimental-websocket node_modules/vite-node/vite-node.mjs scripts/sim-bosses.ts [boards] [easy|medium|hard]
 */
import { readFileSync } from "node:fs";

import { getLanguageConstants } from "../src/constant";
import {
  BOSSES,
  BOSS_LIFE_SHARE,
  bossPhase,
  guardedLengths,
  guardedShare,
  hydraGrowth,
  pickEye,
  type BossRules,
} from "../src/modes/babel/bosses";
import { BASE_EFFECTS } from "../src/modes/babel/cards";
import { floorBoard } from "../src/modes/babel/floors";
import { pickBoard } from "../src/utils/pickBoard";

const BOARDS = Number(process.argv[2] ?? 150);
const DICT = process.argv[3] ?? "easy";
const TIME = 90;
/** Floor 10's tiles, more or less */
const LETTERS = 8;
/** Seconds to think of a word with the whole board to find (three players:
 *  one who struggles, an average one, a good one) */
const PLAYERS: [string, number][] = [["floja", 6], ["media", 4.4], ["buena", 3.2]];

let seed = 4242;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
Math.random = rand;

const words: string[] = JSON.parse(readFileSync(new URL(`../src/data/${DICT}.json`, import.meta.url), "utf8")).words;
const easy: string[] = JSON.parse(readFileSync(new URL("../src/data/easy.json", import.meta.url), "utf8")).words;
const { POINTS_PER_LETTER, RARE_LETTERS } = getLanguageConstants("es");
const points = (w: string) => [...w].reduce((s, l) => s + ((POINTS_PER_LETTER as Record<string, number>)[l] ?? 1), 0);

const fight = (board: string[], phases: BossRules[] | null, think: number) => {
  const life = Math.round((board.reduce((s, w) => s + points(w), 0) * BOSS_LIFE_SHARE) / 100);
  let left = [...board];
  const found: string[] = [];
  const held: string[] = [];
  let t = 0;
  let hit = 0;
  let heal = 0;
  let eye = "";
  let eyeAt = 0;
  let grewAt = 0;
  let dark = 0;
  let tookAt = 0;
  const taken: string[] = [];
  while (left.length > 0) {
    const r = phases?.[bossPhase(((life + heal - hit) / life) * 100)] ?? {};
    // A word kept that hurts now is written at once; if not, one thought of
    const guard = () => {
      if (r.eyeEveryMs && (t - eyeAt) * 1000 >= r.eyeEveryMs) {
        eye = pickEye(left, eye, rand);
        eyeAt = t;
      }
      const looking = !!r.eyeEveryMs && !!eye && (t - eyeAt) * 1000 < (r.eyeForMs ?? 0);
      const lengths = r.guardAfter ? guardedLengths(found, left, r.guardAfter) : [];
      return { letters: looking ? [eye] : [], lengths, share: r.guardShare ?? 1, at: 0 };
    };
    const ready = held.find((w) => guardedShare(w, guard(), 1e9) === 0);
    let word = ready;
    if (word) t += 1.6;
    else {
      const pool = left.filter((w) => !held.includes(w));
      if (pool.length === 0) t += 1;
      else {
        const weight = (w: string) => 1 / (w.length - 2) ** 1.4;
        let pick = rand() * pool.reduce((s, w) => s + weight(w), 0);
        word = pool.find((w) => (pick -= weight(w)) <= 0) ?? pool[pool.length - 1];
        // (the fewer left, the harder)
        let secs = think * (0.5 + rand()) * Math.min(4, (board.length / pool.length) ** 0.8);
        if (r.shuffleEveryMs) secs *= 1 + 0.35 / (r.shuffleEveryMs / 1000);
        // (its letters go out as the word is thought of: how many, by its end)
        if (r.dimEveryMs) {
          dark = Math.max(dark, Math.min(LETTERS - (r.dimKeep ?? 3), dark + (secs * 1000) / r.dimEveryMs));
          secs *= 1 + (dark / LETTERS) * 0.8;
        }
        if (r.stealEveryMs) secs *= 1 + (((r.stealForMs ?? 0) * (r.stealCount ?? 1)) / r.stealEveryMs) * 0.25;
        if (r.hideWordLengths) secs *= 1.12;
        // (upside down they can still be read: half as bad as in the dark)
        if (r.hangEveryMs) secs *= 1 + ((r.hangForMs ?? 0) / r.hangEveryMs) * (r.hangRows ? 0.65 : 0.5);
        if (r.hangAlways) secs *= 1.65;
        t += secs;
        // (out of the list's lengths, more words that aren't there)
        if (rand() < (r.hideWordLengths ? 0.4 : 0.28)) {
          t += 0.8;
          if (r.healOnWrongPct) heal += (life * r.healOnWrongPct) / 100;
        }
      }
    }
    if (r.growEveryMs)
      while (t - grewAt > r.growEveryMs / 1000) {
        heal += hydraGrowth(life, r.growPct ?? 0, heal, hit);
        grewAt += r.growEveryMs / 1000;
      }
    // El Ladrón takes a word back; most times it is written again
    if (r.stealWordMs && (t - tookAt) * 1000 >= r.stealWordMs && t < TIME - 10) {
      tookAt = t;
      const at = found.length ? found[Math.floor(rand() * found.length)] : "";
      if (at && !taken.includes(at)) {
        taken.push(at);
        hit -= points(at);
      }
    }
    if (taken.length && rand() < 0.75) {
      t += 1.8;
      hit += points(taken.pop()!);
    }
    if (t > TIME) return { won: false, words: found.length, left: 0, share: (hit - heal) / life };
    if (!word) continue;
    const lost = guardedShare(word, guard(), 1e9);
    if (lost > 0 && rand() > (lost < 1 ? 0.6 : 0.2)) {
      held.push(word);
      continue;
    }
    if (held.includes(word)) held.splice(held.indexOf(word), 1);
    hit += points(word) * (1 - lost);
    found.push(word);
    left = left.filter((w) => w !== word);
    dark *= 1 - Math.min(1, (word.length + 1) / LETTERS);
    if (lost === 0) grewAt = t;
    if (r.cooldownMs) t += Math.max(0, r.cooldownMs / 1000 - think * 0.5);
    if (hit >= life + heal) return { won: true, words: found.length, left: TIME - t, share: 1 };
  }
  return { won: false, words: found.length, left: 0, share: (hit - heal) / life };
};

const spec = floorBoard(10, BASE_EFFECTS);
const boards = Array.from(
  { length: BOARDS },
  () => pickBoard({ words, easyWords: easy, board: spec, rareLetters: RARE_LETTERS, rand }).possibleWords,
);
console.log(`${boards.length} boards, ${(boards.reduce((s, b) => s + b.length, 0) / boards.length).toFixed(1)} words each`);
const median = (n: number[]) => [...n].sort((a, b) => a - b)[Math.floor(n.length / 2)] ?? 0;
const old: BossRules[] = [{ shuffleEveryMs: 3000 }, { shuffleEveryMs: 2000 }, { shuffleEveryMs: 1500, cooldownMs: 2000 }];
for (const [id, phases] of [["(none)", null], ["whirl, old", old], ...BOSSES.map((b) => [b.id, b.phases])] as [string, BossRules[] | null][]) {
  const cells = PLAYERS.map(([name, think]) => {
    seed = 777;
    const all = boards.flatMap((b) => [fight(b, phases, think), fight(b, phases, think)]);
    const won = all.filter((a) => a.won);
    return `${name} ${String(Math.round((won.length / all.length) * 100)).padStart(3)}% ${median(won.map((a) => a.words))}w ${Math.round(median(won.map((a) => a.left)))}s`;
  });
  console.log(id.padEnd(11), cells.join("  |  "));
}
