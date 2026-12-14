/**
 * FIESTA's sounds, on the main screen (the phones are silent, see
 * utils/sound): they follow the party's state, so the engine and the
 * screens don't need to know about them. The roulette's clicks are in its
 * reel (FiestaTv), which knows where the names are.
 */
import { useEffect, useRef } from "react";

import useFiestaStore from "../../store/useFiestaStore";
import { preloadSfx, sfx } from "../../utils/sfx";
import type { GameResult } from "./types";

/** The sound of a round's result */
function resultSound(r: GameResult) {
  if (r.revealKey === "fiesta.reveal.boom") return sfx("boom");
  const outcomes = Object.values(r.players);
  if (r.team === "juntos") return sfx(r.teamOk ? "right" : "lifeLost");
  sfx(outcomes.some((o) => o.ok) ? "right" : "miss");
}

export default function useFiestaSounds() {
  const phase = useFiestaStore((s) => s.phase);
  const game = useFiestaStore((s) => s.game);
  const deadline = useFiestaStore((s) => s.deadline);
  const roundNo = useFiestaStore((s) => s.roundNo);
  const prevPhase = useRef(phase);

  useEffect(() => {
    if (phase !== "idle") {
      preloadSfx("roulette", "rouletteStop", "go", "right", "miss", "lifeLost", "speedUp", "points", "podium", "sign");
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

  // PATATA CALIENTE: tick-tock while it burns, twice as fast in the last 5 s
  useEffect(() => {
    if (phase !== "play" || game !== "patata") return;
    preloadSfx("tick", "boom");
    let last = 0;
    const id = setInterval(() => {
      const now = Date.now();
      const left = deadline - now;
      if (left <= 0) return;
      const fast = left < 5000;
      if (now - last < (fast ? 500 : 1000)) return;
      last = now;
      sfx("tick", { volume: 0.6, rate: fast ? 2 : 1 });
    }, 100);
    return () => clearInterval(id);
  }, [phase, game, deadline, roundNo]);
}
