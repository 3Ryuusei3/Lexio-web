/**
 * What only this device knows of a room's game (the host's run or party, a
 * phone's SPRINT lane), kept so it can go on after a reload, and also after
 * closing the tab or the app: in sessionStorage (this tab) and, as a backup,
 * in localStorage with whose it is (two tabs of one browser can be two
 * players of the same room).
 *
 * Keys end with ":<room code>".
 */
import useGameStore from "../store/useGameStore";

const MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 h, like the room's session
const PREFIX = "lexio-run|";

interface Kept {
  at: number;
  playerId: number | null;
  value: string;
}

const me = () => useGameStore.getState().playerId;

function readKept(storageKey: string): Kept | null {
  try {
    const kept = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Kept | null;
    return kept && Date.now() - kept.at < MAX_AGE_MS ? kept : null;
  } catch {
    return null;
  }
}

const keptKeys = () => {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(PREFIX)) out.push(k);
  }
  return out;
};

export function saveRun(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* full or blocked: only a reload would lose it */
  }
  try {
    // The first time: the old rooms' go
    if (localStorage.getItem(PREFIX + key) === null)
      for (const k of keptKeys()) if (!readKept(k)) localStorage.removeItem(k);
    localStorage.setItem(
      PREFIX + key,
      JSON.stringify({ at: Date.now(), playerId: me(), value } satisfies Kept),
    );
  } catch {
    /* the same */
  }
}

export function loadRun(key: string): string | null {
  try {
    const here = sessionStorage.getItem(key);
    if (here) return here;
  } catch {
    /* blocked */
  }
  const kept = readKept(PREFIX + key);
  return kept && kept.playerId === me() ? kept.value : null;
}

/** Everything kept of a room (for the host's copy on the server) */
export function runsOfRoom(code: string): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (const k of keptKeys()) {
      const kept = k.endsWith(`:${code}`) ? readKept(k) : null;
      if (kept && kept.playerId === me()) out[k.slice(PREFIX.length)] = kept.value;
    }
  } catch {
    /* blocked */
  }
  return out;
}

/** …and back, on another browser */
export function putRuns(code: string, playerId: number, runs: Record<string, string>) {
  try {
    for (const [key, value] of Object.entries(runs)) {
      if (!key.endsWith(`:${code}`) || typeof value !== "string") continue;
      localStorage.setItem(
        PREFIX + key,
        JSON.stringify({ at: Date.now(), playerId, value } satisfies Kept),
      );
    }
  } catch {
    /* full or blocked */
  }
}

/** The room is over for this device */
export function dropRuns(code: string) {
  try {
    for (const k of keptKeys()) if (k.endsWith(`:${code}`)) localStorage.removeItem(k);
  } catch {
    /* blocked */
  }
}
