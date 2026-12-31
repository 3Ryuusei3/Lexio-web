/**
 * Recuerda la identidad del jugador en una sala para poder volver tras
 * recargar la página o reabrir el enlace, sin crear un jugador nuevo.
 *
 * - sessionStorage: sobrevive a recargas y es propio de cada pestaña
 *   (dos pestañas del mismo navegador no se pisan).
 * - localStorage: respaldo para cuando el móvil cierra la pestaña y el
 *   jugador vuelve a abrir el enlace.
 * La validez real la decide el servidor: si el jugador ya no existe en la
 * sala (o la sala no existe), la sesión se descarta.
 */
export interface RoomSession {
  code: string;
  roomId: number;
  playerId: number;
  name: string;
  /** Missing in sessions saved before hosts were remembered: a player */
  role?: "host" | "player";
  /** Joined while a round was being played: waits for it to end */
  lateJoin?: boolean;
  /** To go back to it from the home: its mode, and whether the host plays */
  gameMode?: string;
  hostPlays?: boolean;
  /** Host only: who was made the room's leader (./roomLeader) */
  leader?: { id: number; name: string } | null;
  /** Host only: run progress, so a reload doesn't start over at level 1 */
  progress?: HostProgress;
  savedAt: number;
}

export interface HostProgress {
  level: number;
  totalPoints: number;
  numberOfRounds: number;
  numberOfPerfectRounds: number;
  gameTime: number;
}

const KEY = "woses-room-session";
const MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 h

function read(storage: Storage | undefined): RoomSession | null {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as RoomSession;
    if (!s?.code || !s.playerId || !s.roomId) return null;
    if (Date.now() - (s.savedAt ?? 0) > MAX_AGE_MS) return null;
    return s;
  } catch {
    return null;
  }
}

const storages = (): (Storage | undefined)[] => {
  if (typeof window === "undefined") return [];
  const out: (Storage | undefined)[] = [];
  try {
    out.push(window.sessionStorage);
  } catch {
    /* bloqueado */
  }
  try {
    out.push(window.localStorage);
  } catch {
    /* bloqueado */
  }
  return out;
};

export function loadRoomSession(code: string): RoomSession | null {
  for (const st of storages()) {
    const s = read(st);
    if (s && s.code === code) return s;
  }
  return null;
}

/** The room this browser is in, or was when it was closed (any code) */
export function currentRoomSession(): RoomSession | null {
  for (const st of storages()) {
    const s = read(st);
    if (s) return s;
  }
  return null;
}

/** What the home needs to offer the room again */
export function noteRoomSession(code: string, patch: Pick<RoomSession, "gameMode" | "hostPlays">) {
  const s = loadRoomSession(code);
  if (!s || (s.gameMode === patch.gameMode && s.hostPlays === patch.hostPlays)) return;
  const { savedAt: _savedAt, ...rest } = s;
  void _savedAt;
  saveRoomSession({ ...rest, ...patch });
}

// The last room a player left (or said no to going back to): while it's
// open, the home still offers it (without asking)
const LAST_LEFT_KEY = "lexio-last-left-room";

export function rememberLeftRoom(session: RoomSession) {
  try {
    window.localStorage.setItem(LAST_LEFT_KEY, JSON.stringify({ ...session, savedAt: Date.now() }));
  } catch {
    /* cuota / modo privado */
  }
}

export function lastLeftRoom(code?: string): RoomSession | null {
  try {
    const s = JSON.parse(window.localStorage.getItem(LAST_LEFT_KEY) || "null") as RoomSession | null;
    if (!s?.code || !s.playerId || Date.now() - (s.savedAt ?? 0) > MAX_AGE_MS) return null;
    return !code || s.code === code ? s : null;
  } catch {
    return null;
  }
}

export function forgetLeftRoom(code?: string) {
  try {
    if (!code || lastLeftRoom()?.code === code) window.localStorage.removeItem(LAST_LEFT_KEY);
  } catch {
    /* ignore */
  }
}

export function saveRoomSession(session: Omit<RoomSession, "savedAt">) {
  const value = JSON.stringify({ ...session, savedAt: Date.now() });
  for (const st of storages()) {
    try {
      st?.setItem(KEY, value);
    } catch {
      /* cuota / modo privado */
    }
  }
}

export function clearRoomSession(code?: string) {
  for (const st of storages()) {
    try {
      const s = read(st);
      if (!code || !s || s.code === code) st?.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }
}

/** Host: keep who leads the room, for a reload */
export function saveRoomLeader(code: string, leader: RoomSession["leader"]) {
  const current = loadRoomSession(code);
  if (!current || current.role !== "host") return;
  const { savedAt: _savedAt, ...rest } = current;
  void _savedAt;
  saveRoomSession({ ...rest, leader });
}

/** Host: keep the run progress in the saved session */
export function saveHostProgress(code: string, progress: HostProgress) {
  const current = loadRoomSession(code);
  if (!current || current.role !== "host") return;
  const { savedAt: _savedAt, ...rest } = current;
  void _savedAt;
  saveRoomSession({ ...rest, progress });
}

// Rooms this tab left on purpose: an old link to them in the history (back
// button) must not open the room again
const LEFT_KEY = "woses-left-rooms";

function readLeft(): string[] {
  try {
    return JSON.parse(window.sessionStorage.getItem(LEFT_KEY) || "[]");
  } catch {
    return [];
  }
}

export function markRoomLeft(code: string) {
  try {
    const left = readLeft().filter((c) => c !== code);
    left.push(code);
    window.sessionStorage.setItem(LEFT_KEY, JSON.stringify(left.slice(-20)));
  } catch {
    /* ignore */
  }
}

export function unmarkRoomLeft(code: string) {
  try {
    window.sessionStorage.setItem(
      LEFT_KEY,
      JSON.stringify(readLeft().filter((c) => c !== code)),
    );
  } catch {
    /* ignore */
  }
}

export function hasLeftRoom(code: string): boolean {
  return readLeft().includes(code);
}

/** The late joiner's round is over: from now on, like everyone */
export function clearLateJoin(code: string) {
  const s = loadRoomSession(code);
  if (s?.lateJoin) {
    const { savedAt: _savedAt, ...rest } = s;
    void _savedAt;
    saveRoomSession({ ...rest, lateJoin: false });
  }
}
