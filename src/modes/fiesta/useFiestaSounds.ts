/**
 * FIESTA's sounds, on the main screen (the phones are silent, see
 * utils/sound): they follow the party's state, so the engine and the
 * screens don't need to know about them. The roulette's clicks are in its
 * reel (FiestaTv), which knows where the names are.
 */
import { useEffect, useRef } from "react";

import useFiestaStore, { type FiestaRunState } from "../../store/useFiestaStore";
import { playPerfect, preloadSfx, sfx } from "../../utils/sfx";
import { boardComplete } from "./hints";
import type { PescaRound, PescaX } from "./games2";
import type { FarolX } from "./games6";
import type { TictacX } from "./games7";
import type { FalsoX } from "./games8";
import type { GritosX, AbecedarioX } from "./games10";
import type { DiezX } from "./games11";
import { TICTAC_ORDER_MS, type FiestaGameId, type GameResult } from "./types";
import type { Attempt } from "./words";

/** The sound of a round's result */
function resultSound(r: GameResult) {
  // The whole board: the fanfare, as a perfect level
  const { round, play } = useFiestaStore.getState();
  if (boardComplete(round, play.x)) return playPerfect();
  if (r.revealKey === "fiesta.reveal.boom") return sfx("boom");
  const outcomes = Object.values(r.players);
  if (r.team === "juntos") return sfx(r.teamOk ? "right" : "lifeLost");
  sfx(outcomes.some((o) => o.ok) ? "right" : "miss");
}

/** Games without a board to fill where a word (or AHORCADO's letter) can be
 *  right: the word list has its own sound. Not LEXIDLE: it only says it's sent */
const SOUNDS_RIGHT = new Set<FiestaGameId>(["desorden", "sinLaE", "destapa", "masLarga", "ahorcado", "escalera", "unica", "telepatia", "farol", "derrumbe", "tictac", "sopa", "cuenta", "diez"]);
/** Each player's last try that went right (a new object each time) */
const rightTries = (s: FiestaRunState) =>
  Object.values((s.play.x as { last?: Record<number, Attempt> } | undefined)?.last ?? {}).filter((a) => a.ok);
/** PESCA: good fish out of the water */
const goodCatches = (s: FiestaRunState) =>
  Object.keys((s.play.x as PescaX | undefined)?.caught ?? {}).filter((i) => (s.round as PescaRound).fish[Number(i)]?.good).length;

export default function useFiestaSounds() {
  const phase = useFiestaStore((s) => s.phase);
  const game = useFiestaStore((s) => s.game);
  const deadline = useFiestaStore((s) => s.deadline);
  const roundNo = useFiestaStore((s) => s.roundNo);
  const prevPhase = useRef(phase);

  useEffect(() => {
    if (phase !== "idle") {
      preloadSfx("roulette", "rouletteStop", "go", "right", "miss", "lifeLost", "speedUp", "points", "podium", "sign", "win");
    }
  }, [phase]);

  // Phase changes: the command (faster or not), each round's result (every
  // round goes through "play" again), the points, the podium
  useEffect(() => {
    const before = prevPhase.current;
    prevPhase.current = phase;
    if (before === phase) return;
    const s = useFiestaStore.getState();
    if (phase === "order") sfx(s.faster ? "speedUp" : "go");
    else if (phase === "result" && s.result) resultSound(s.result);
    else if (phase === "score") sfx("points");
    else if (phase === "podium") sfx("podium");
  }, [phase]);

  // A word found (any phone): the same tap as on a normal board
  useEffect(() => {
    if (phase !== "play" || !game) return;
    preloadSfx("hit");
    return useFiestaStore.subscribe((s, prev) => {
      if (s.phase !== "play" || s.play === prev.play || s.play.x === prev.play.x) return;
      if (game === "farol") {
        const now = (s.play.x as FarolX | undefined)?.phase;
        const before = (prev.play.x as FarolX | undefined)?.phase;
        if (now !== before && now === "vote") sfx("sign");
        else if (now !== before && now === "show") sfx("right");
      }
      if (game === "diez") {
        // The letters come out, and everyone's words
        const now = (s.play.x as DiezX | undefined)?.phase;
        const before = (prev.play.x as DiezX | undefined)?.phase;
        if (now !== before && now === "write") sfx("sign");
        else if (now !== before && now === "show") sfx("right");
      }
      if (game === "tictac") {
        const now = s.play.x as TictacX | undefined;
        const before = prev.play.x as TictacX | undefined;
        if (now?.phase !== before?.phase && now?.phase === "tic") sfx("sign");
        // The TAC: somebody made it, or nobody
        else if (now?.phase !== before?.phase && now?.phase === "tac")
          sfx(s.players.some((p) => now.obeyed[p.id]?.[now.t]) ? "right" : "miss");
      }
      if (game === "falso") {
        const now = s.play.x as FalsoX | undefined;
        const before = prev.play.x as FalsoX | undefined;
        // One found (anybody), the next board, and which ones they were
        if (now?.finders !== before?.finders) sfx("hit");
        else if (now?.phase !== before?.phase && now?.phase === "look") sfx("sign");
        else if (now?.phase !== before?.phase && now?.phase === "show") sfx("right");
      }
      if (game === "abecedario") {
        const now = s.play.x as AbecedarioX | undefined;
        const before = prev.play.x as AbecedarioX | undefined;
        if ((now?.laid.length ?? 0) > (before?.laid.length ?? 0)) sfx("hit");
        else if ((now?.misses ?? 0) > (before?.misses ?? 0)) sfx("miss");
      }
      if (game === "gritos") {
        const now = s.play.x as GritosX | undefined;
        const before = prev.play.x as GritosX | undefined;
        if ((now?.n ?? 0) > (before?.n ?? 0)) sfx("hit");
        else if (now?.misses !== before?.misses) sfx("miss");
      }
      if (game === "pesca") {
        if (goodCatches(s) > goodCatches(prev)) sfx("hit");
      } else if (SOUNDS_RIGHT.has(game)) {
        const before = rightTries(prev);
        if (rightTries(s).some((a) => !before.includes(a))) sfx("hit");
      }
    });
  }, [phase, game]);

  // PATATA CALIENTE and TIC TAC (each order): tick-tock while it burns, twice
  // as fast in the last 5 s
  useEffect(() => {
    if (phase !== "play" || (game !== "patata" && game !== "tictac")) return;
    preloadSfx("tick", "boom");
    let last = 0;
    const id = setInterval(() => {
      const now = Date.now();
      let left = deadline - now;
      if (game === "tictac") {
        const { play, phaseMs } = useFiestaStore.getState();
        const x = play.x as TictacX | undefined;
        if (x?.phase !== "tic") return;
        left = x.at + TICTAC_ORDER_MS - (now - (deadline - phaseMs));
        if (left > TICTAC_ORDER_MS) return;
      }
      if (left <= 0) return;
      const fast = left < 5000;
      if (now - last < (fast ? 500 : 1000)) return;
      last = now;
      sfx("tick", { volume: 0.6, rate: fast ? 2 : 1 });
    }, 100);
    return () => clearInterval(id);
  }, [phase, game, deadline, roundNo]);
}
