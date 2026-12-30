/**
 * FIESTA lab (development only): what a fake player does now. They read the
 * round (the host has it all) and answer right with some probability, at
 * different moments, so every screen can be seen with answers in it.
 */
import type { FiestaRunState } from "../../../store/useFiestaStore";
import type { FiestaAction } from "../../../modes/fiesta/types";
import { ownersNow } from "../../../modes/fiesta/games3";
import { isSwimming } from "../../../modes/fiesta/games2";
import {
  PAREJAS_PREVIEW_MS,
  destapaShown,
  ladderDistance,
  ladderNeighbours,
  someWord,
} from "../../../modes/fiesta/games5";

import { obeys, wallWords } from "../../../modes/fiesta/games7";
import { cuentaTotal, nextWord, wordsLeft } from "../../../modes/fiesta/games10";

import { diezHand, diezWords } from "../../../modes/fiesta/games11";

type Move = [number, FiestaAction];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const pickOne = <T>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)];
const answer = (value: unknown): FiestaAction => ({ type: "answer", value });

/** The moves of bot `id` this tick (often none) */
export function botAction(s: FiestaRunState, id: number, accuracy: number): Move[] {
  // Not every tick: they take their time
  if (Math.random() > 0.35) return [];
  const right = Math.random() < accuracy;

  if (s.phase === "explain") return s.ready.includes(id) ? [] : [[id, { type: "ready" }]];
  if (s.phase === "roulette") {
    const elapsed = Date.now() - (s.deadline - s.phaseMs);
    return s.roulette && !s.roulette.stopped && s.roulette.picker === id && elapsed > 1800
      ? [[id, { type: "stopRoulette" }]]
      : [];
  }
  if (s.phase !== "play" || !s.game) return [];

  const r = s.round as Any;
  const x = (s.play.x ?? {}) as Any;
  const mine = s.play.answers[id];
  const elapsed = Date.now() - (s.deadline - s.phaseMs);
  const found = (w: string) => !!x.words && x.words[w] !== undefined;

  switch (s.game) {
    case "existe":
      return mine ? [] : [[id, answer(right ? r.real : !r.real)]];
    case "intrusa":
      return mine ? [] : [[id, answer(right ? r.intruder : (r.intruder + 1) % r.options.length)]];
    case "desorden":
      return mine ? [] : [[id, answer(right ? r.word : "zzzz")]];
    case "rellena": {
      if (mine) return [];
      const taken = new Set(Object.values(s.play.answers).map((a) => a.value));
      const good = r.valid.filter((c: string) => !taken.has(c));
      const bad = r.options.filter((c: string) => !r.valid.includes(c) && !taken.has(c));
      const c = pickOne(right ? good : bad) ?? pickOne(good);
      return c ? [[id, answer(c)]] : [];
    }
    case "correcta":
      return mine ? [] : [[id, answer(right ? r.right : (r.right + 1) % r.options.length)]];
    case "sinLaE":
      return mine ? [] : [[id, answer(right ? pickOne(r.valid) : "pepe")]];
    case "memoriza":
    case "mentira": {
      const w = right ? pickOne((r.board as string[]).filter((b) => !found(b))) : "zzzz";
      return w ? [[id, answer(w)]] : [];
    }
    case "bailan": {
      // Mostly the board's open slots, now and then any good word
      const open = (r.board as string[]).filter((b) => !found(b));
      const w = right ? pickOne(open.length && Math.random() < 0.8 ? open : r.valid) : "zzzz";
      return w ? [[id, answer(w)]] : [];
    }
    case "masLarga": {
      if (x.done?.[id] !== undefined) return [];
      const sorted = [...(r.valid as string[])].sort((a, b) => b.length - a.length);
      // Right: sometimes one of the longest, else a good long one
      const w = right ? (Math.random() < 0.3 ? sorted[0] : pickOne(sorted.slice(1, 8))) : "zzzz";
      return w ? [[id, answer(w)]] : [];
    }
    case "patata": {
      if (x.holder !== id) return [];
      // Only the board counts
      const w = right ? pickOne((r.board as string[]).filter((v) => !found(v) && !x.sent?.includes(v))) : "zzzz";
      return w ? [[id, answer(w)]] : [];
    }
    case "compartir": {
      if (r.typist !== id) return [];
      const w = right ? pickOne((r.board as string[]).filter((b) => !x.words?.includes(b))) : "zzzz";
      return w ? [[id, answer(w)]] : [];
    }
    case "pesca": {
      const swimming = (r.fish as Any[])
        .map((f, i) => ({ f, i }))
        .filter(({ i }) => isSwimming(r, x, i, elapsed));
      const want = swimming.filter(({ f }) => f.good === right);
      const fish = pickOne(want);
      return fish && Math.random() < 0.5 ? [[id, answer(fish.i)]] : [];
    }
    case "ahorcado": {
      if (x.turn !== id) return [];
      const asked: string[] = x.asked ?? [];
      const word: string = r.word;
      const abc = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ".split("").filter((c) => !asked.includes(c));
      const c = pickOne(abc.filter((l) => word.includes(l) === right)) ?? pickOne(abc);
      return c ? [[id, answer(c)]] : [];
    }
    case "destapa": {
      // Once a few tiles are showing
      if (mine || destapaShown(r, elapsed) < Math.max(2, r.word.length - 3)) return [];
      return [[id, answer(right ? r.word : "zzzzz")]];
    }
    case "escalera": {
      if (x.turn !== id || Math.random() > 0.4) return [];
      const cur = (x.chain[x.chain.length - 1] as string).toLowerCase();
      const options = ladderNeighbours(cur).filter((n) => !x.chain.includes(n.toUpperCase()));
      const sorted = options.sort((a, b) => ladderDistance(a, r.target) - ladderDistance(b, r.target));
      const w = right ? sorted[0] : pickOne(options);
      return w ? [[id, answer(w)]] : [];
    }
    case "lexidle": {
      if (x.pending?.[id] || elapsed < (x.at ?? 0) || Math.random() > 0.3) return [];
      // Right: a word that fits what the group knows (now and then, the word)
      if (right && (x.r ?? 0) >= 2 && Math.random() < 0.25) return [[id, answer(r.word)]];
      for (let k = 0; k < 40; k++) {
        const w = someWord(5);
        if (!w) break;
        const fits = (x.greens as string[]).every((g, i) => !g || w[i] === g);
        if (!right || fits || k === 39) return [[id, answer(w)]];
      }
      return [];
    }
    case "parejas": {
      if (elapsed < PAREJAS_PREVIEW_MS || x.finish?.[id] !== undefined || Math.random() > 0.3) return [];
      if (!right) return [[id, answer({ miss: true })]];
      const done: number[] = x.matched?.[id] ?? [];
      const next = (r.pairs as unknown[]).findIndex((_, k) => !done.includes(k));
      return next >= 0 ? [[id, answer({ pair: next })]] : [];
    }
    case "unica":
      // Now and then two of them write the same (the first ones of the list)
      return mine ? [] : [[id, answer(right ? pickOne(r.valid) : r.valid[Math.random() < 0.6 ? 0 : 1])]];
    case "telepatia":
      return mine ? [] : [[id, answer(right ? r.valid[Math.random() < 0.7 ? 0 : 1] : pickOne(r.valid))]];
    case "farol": {
      if (x.phase === "write" && !x.fakes[id]) {
        const bits = ["ma", "ro", "lin", "ta", "ber", "so", "gui", "ne"];
        const w = r.turns[x.t].start + [1, 2].map(() => pickOne(bits)).join("");
        return [[id, answer(w)]];
      }
      if (x.phase === "vote" && x.votes[id] === undefined) {
        const others = (x.options as Any[]).map((o, i) => ({ o, i })).filter(({ o }) => o.by !== id);
        const o = others.find(({ o: k }) => k.real === true && right) ?? pickOne(others);
        return o ? [[id, answer({ v: o.i, t: x.t })]] : [];
      }
      return [];
    }
    case "diez": {
      if (x.phase === "vote") return x.votes[id] === undefined ? [[id, answer({ v: pickOne([3, 4, 4, 5, 5, 6]), t: x.t })]] : [];
      if (x.phase !== "write" || Math.random() > 0.12) return [];
      const words = [...diezWords(diezHand(r, x)!.letters)].filter((w) => w.length >= 5 && w.length <= 8);
      return [[id, answer({ w: right ? pickOne(words) : "zzzz", t: x.t })]];
    }
    case "derrumbe": {
      if (Math.random() > 0.12) return [];
      const w = right ? pickOne(wallWords(x.wall, x.words)) : "zzzz";
      return w ? [[id, answer(w)]] : [];
    }
    case "sopa": {
      if (Math.random() > 0.2) return [];
      const w = right ? pickOne((r.board as string[]).filter((b) => !found(b))) : "zzzz";
      return w ? [[id, answer(w)]] : [];
    }
    case "falso": {
      if (x.phase !== "look" || Math.random() > 0.12) return [];
      const b = r.boards[x.t];
      const mine = (i: number) => x.finders[x.t]?.[i]?.includes(id) || x.touched[id]?.includes(i);
      const i = pickOne((b.words as string[]).map((_, k) => k).filter((k) => b.fakes.includes(k) === right && !mine(k)));
      return i === undefined ? [] : [[id, answer({ i, t: x.t })]];
    }
    case "tictac": {
      if (x.phase !== "tic" || x.obeyed[id]?.[x.t] || Math.random() > 0.12) return [];
      const w = right ? pickOne((r.valid as string[]).filter((v) => obeys(r.orders[x.t], v) && !x.found[id]?.includes(v))) : "zzzz";
      return w ? [[id, answer(w)]] : [];
    }
    case "cuenta": {
      if (x.hit !== undefined || Math.random() > 0.4) return [];
      const taken = Object.values(s.play.answers).map((a) => a.value);
      const free = (r.valid as string[]).filter((w) => !taken.includes(w));
      if (!mine) return [[id, answer(pickOne(free.filter((w) => w.length < 7)))]];
      // Everyone in: whoever can puts it right
      if (!s.players.every((p) => s.play.answers[p.id])) return [];
      const need = (mine.value as string).length + r.target - cuentaTotal(s.play, s.players.map((p) => p.id));
      const w = pickOne(free.filter((k) => k.length === need));
      return w && right ? [[id, answer(w)]] : [];
    }
    case "abecedario": {
      const i = wordsLeft(r, x, id)[0];
      if (i === undefined || x.pending[i] !== undefined) return [];
      // (now and then, too soon)
      return i === nextWord(r, x) || Math.random() < 0.04 * (1 - accuracy) ? [[id, answer(r.words[i])]] : [];
    }
    case "gritos": {
      if (Math.random() > 0.4) return [];
      const asked = Object.entries(x.orders as Any).filter(([k]) => Number(k) !== id).map(([, o]) => (o as Any).word);
      const words: string[] = x.buttons[id] ?? [];
      const w = pickOne(words.filter((k) => asked.includes(k) === (right || Math.random() < 0.8)));
      return w ? [[id, answer(w)]] : [];
    }
    case "enOrden": {
      // Only when nobody is building a word: the owners tap a board word
      if (x.seq?.length || Math.random() > 0.25) return [];
      const target = right ? pickOne((r.board as string[]).filter((b) => !found(b))) : undefined;
      const letters: string[] = r.letters;
      const word = target ?? letters.slice(0, 3).join("");
      const used = new Set<number>();
      const moves: Move[] = [];
      for (const ch of word) {
        const i = letters.findIndex((l, k) => l === ch && !used.has(k));
        if (i < 0) return [];
        used.add(i);
        moves.push([ownersNow(r, x)[i], { type: "answer", value: { k: "add", i } }]);
      }
      moves.push([id, { type: "answer", value: { k: "send" } }]);
      return moves;
    }
  }
  return [];
}
