/**
 * FIESTA lab (development only): what a fake player does now. They read the
 * round (the host has it all) and answer right with some probability, at
 * different moments, so every screen can be seen with answers in it.
 */
import type { FiestaRunState } from "../../../store/useFiestaStore";
import type { FiestaAction } from "../../../modes/fiesta/types";
import { ownersNow } from "../../../modes/fiesta/games3";
import { isSwimming } from "../../../modes/fiesta/games2";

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
      return mine ? [] : [[id, answer(right ? r.right : 1 - r.right)]];
    case "sinLaE":
      return mine ? [] : [[id, answer(right ? pickOne(r.valid) : "pepe")]];
    case "memoriza":
    case "tictac":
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
