export interface Captaincy {
  captainId: number | null;
  captainAway: number | null;
}

/**
 * Room: who is the captain now, given who is connected (null: no change).
 * The one picked; if they lose the connection, the host when it plays, else
 * the first player, and they get it back when they return.
 */
export function nextCaptain(
  { captainId, captainAway }: Captaincy,
  online: number[],
  hostId: number | null,
): Captaincy | null {
  if (captainAway != null && online.includes(captainAway)) return { captainId: captainAway, captainAway: null };
  if (captainId !== null && online.includes(captainId)) return null;
  const next = hostId !== null && online.includes(hostId) ? hostId : online[0];
  if (next === undefined) return null;
  // (the first one to go is the one it is given back to)
  return { captainId: next, captainAway: captainAway ?? captainId };
}
