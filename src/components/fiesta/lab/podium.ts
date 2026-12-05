/**
 * Dev lab: a finished party, made up, to look at the end screen (podium,
 * summary, awards) for each list without playing ten games
 */
import type { FiestaRunState, FiestaStats } from "../../../store/useFiestaStore";
import { GAMES } from "../../../modes/fiesta/registry";
import { teamFor } from "../../../modes/fiesta/plan";
import { teamBonus, teamLevel } from "../../../modes/fiesta/scoring";
import type { FiestaList, PlayedGame } from "../../../modes/fiesta/types";

const rand = (n: number) => Math.floor(Math.random() * n);

export function fakePodium(s: FiestaRunState, list: FiestaList): Partial<FiestaRunState> {
  const plan = s.plan.length ? s.plan : (Object.keys(GAMES) as FiestaRunState["plan"]).slice(0, 10);
  const ids = s.players.map((p) => p.id);
  const scores: Record<number, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  const history: PlayedGame[] = plan.map((game, i) => {
    const team = teamFor(game, list);
    const rounds = GAMES[game].rounds;
    const roundsOk = rand(rounds + 1);
    const level = team === "juntos" ? teamLevel(rounds, roundsOk, Math.random() < 0.5, Math.random()) : undefined;
    const bonus = level ? teamBonus(level, i === plan.length - 1) : 0;
    const points: Record<number, number> = {};
    const hits: Record<number, number> = {};
    const misses: Record<number, number> = {};
    const fastMs: Record<number, number> = {};
    for (const id of ids) {
      points[id] = rand(300) + bonus;
      hits[id] = rand(6);
      misses[id] = rand(4);
      if (Math.random() < 0.8) fastMs[id] = 500 + rand(6000);
      scores[id] += points[id];
    }
    const base = Object.values(points).reduce((a, b) => a + b, 0) - bonus * ids.length;
    const best = ids.length ? ids.reduce((a, b) => (points[a] >= points[b] ? a : b)) : null;
    return {
      game,
      team,
      rounds,
      roundsOk,
      level,
      bonus,
      points,
      hits,
      misses,
      fastMs,
      parts: { base: Math.round(base * 0.7), speed: Math.round(base * 0.2), extra: Math.round(base * 0.1) },
      best: best === null ? null : { id: best, points: points[best] },
    };
  });
  const stats: Record<number, FiestaStats> = {};
  for (const id of ids) {
    const answered = 8 + rand(20);
    stats[id] = {
      answered,
      right: rand(answered + 1),
      fastMs: Math.random() < 0.85 ? 600 + rand(5000) : null,
      bestStreak: rand(7),
      longest: Math.random() < 0.7 ? ["MARIPOSA", "CANTERA", "PALOMITAS", "ESTRELLA", "CORAZÓN"][rand(5)] : null,
    };
  }
  // A tie for second now and then (the podium shares the place)
  if (ids.length > 2 && Math.random() < 0.3) scores[ids[2]] = scores[ids[1]];
  return {
    phase: "podium",
    list,
    plan,
    index: plan.length - 1,
    hold: false,
    history,
    scores,
    stats,
    gamesPlayed: plan.length,
    result: null,
    roulette: null,
  };
}
