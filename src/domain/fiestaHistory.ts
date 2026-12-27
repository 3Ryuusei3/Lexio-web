/**
 * A FIESTA party in the history: who won each of its games, from what the
 * main screen saved (each player's points in each game, by their id in the
 * room) and the players' seats (which the server gives in the order of those
 * ids).
 */
export interface SavedFiesta {
  games?: { g?: string; t?: string; p?: Record<string, number> }[];
  /** Ids of who is on the podium (missing: saved before December 2026) */
  ids?: number[];
}
interface Seat {
  seat: number;
  name?: string;
  me?: boolean;
}

export interface FiestaGameRow {
  game: string;
  /** Together: no winner, the group's points */
  team: boolean;
  /** Most points (more than one: a tie; none: nobody scored, or not known) */
  winners: { name: string; me: boolean }[];
  points: number;
}

const byNumber = (a: number, b: number) => a - b;

/** Whose each id in the party is (empty: it isn't known) */
export function fiestaSeats<S extends Seat>(fiesta: SavedFiesta | undefined, seats: readonly S[]): Map<number, S> {
  const games = Array.isArray(fiesta?.games) ? fiesta.games.filter((g) => !!g?.g) : [];
  const ids = (fiesta?.ids ?? [...new Set(games.flatMap((g) => Object.keys(g.p ?? {}).map(Number)))]).slice().sort(byNumber);
  const inOrder = [...seats].sort((a, b) => a.seat - b.seat);
  // (somebody left halfway in an old one: whose points are whose isn't known)
  const known = ids.length === inOrder.length;
  return new Map(known ? ids.map((id, i) => [id, inOrder[i]] as [number, S]) : []);
}

export function fiestaGameRows(fiesta: SavedFiesta | undefined, seats: readonly Seat[]): FiestaGameRow[] {
  const games = Array.isArray(fiesta?.games) ? fiesta.games.filter((g) => !!g?.g) : [];
  const seatOf = fiestaSeats(fiesta, seats);
  return games.map((g) => {
    const points = Object.entries(g.p ?? {}).map(([id, n]) => ({ id: Number(id), n: Number(n) || 0 }));
    const team = g.t === "juntos";
    const best = Math.max(0, ...points.map((p) => p.n));
    const winners =
      team || best <= 0
        ? []
        : points.filter((p) => p.n === best).flatMap(({ id }) => {
            const seat = seatOf.get(id);
            return seat?.name ? [{ name: seat.name, me: !!seat.me }] : [];
          });
    return { game: g.g!, team, winners, points: Math.round(team ? points.reduce((n, p) => n + p.n, 0) : best) };
  });
}
