/**
 * Capa única de tiempo real para las salas multijugador.
 *
 * - Un solo canal por sala: `room:<CODE>` (Broadcast desde la BD + Presence).
 * - La BD es la fuente de verdad: `get_room_snapshot` se pide al conectar,
 *   al reconectar, al volver a la pestaña y periódicamente. Los broadcasts
 *   solo adelantan esa información.
 * - Los componentes NO se suscriben a nada: leen `useRoomRealtimeStore`.
 *
 * Si algún día se cambia el transporte (p. ej. Cloudflare Durable Objects),
 * solo hay que reescribir este archivo manteniendo la misma API/store.
 */
import { create } from "zustand";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import type ShuffledWordObjectType from "../types/ShuffledWordObject";
import type Mechanics from "../types/Mechanics";

export type RoomConnection = "idle" | "connecting" | "connected" | "reconnecting";

export interface RtRoom {
  id: number;
  code: string;
  /** infinite / babel… (needs the game_modes migration) */
  game_mode?: string | null;
  /** Game's name in the rankings: the group (or the host with a main
   *  screen). Missing until the room_group_name migration is applied. */
  name?: string | null;
  /** The room's clan (its group name is a clan's); needs the clans migration */
  clan?: { id: string; name: string; emblem: string; color: string; ink?: string } | null;
  state: string; // room | loading | game | lobby | lost
  current_word: string | null;
  difficulty: string | null;
  language: string | null;
  new_room_code: string | null;
}

export interface RtRound {
  id: number;
  current_word: string;
  started_at: string | null;
  duration_seconds: number | null;
}

export interface RtPlayer {
  id: number;
  name: string;
  score: number;
  last_round_score: number;
  role: "host" | "player";
  /** Has an account (check mark); missing before the accounts migration */
  verified?: boolean;
  /** Its account (its icon); missing before the icons migration */
  user_id?: string | null;
}

/**
 * Letters exactly as the host shows them (order, fake/hidden/dark... flags)
 * plus what the player needs to draw them the same way. Sent by the HOST
 * (client broadcast, not the DB): it is only screen state, nothing to store.
 * The host resends it periodically, so a phone that (re)connects catches up.
 */
export interface RtBoard {
  round_id: number;
  letters: ShuffledWordObjectType[];
  mechanics: Mechanics;
  show_letters_percentage: number;
  level: number;
  difficulty: string;
  daily_original_difficulty: string | null;
  /** Room without main screen: the host plays too, board always visible */
  host_plays?: boolean;
}

/**
 * Host -> everyone: the summary of the level that just ended. Only the host
 * computes it (levels advanced, next level's time and mechanics...), so it is
 * broadcast like the board and resent while the room sits in lobby / lost,
 * so a phone that (re)connects or reloads also gets it.
 */
export interface RtSummary {
  /** The round that just ended */
  round_id: number;
  kind: "lobby" | "lost";
  /** Lobby: level about to be played. Lost: level reached */
  level: number;
  levels_to_advance: number;
  last_round_points: number;
  total_points: number;
  /** Lobby: duration of the next round, in seconds */
  game_time: number;
  seconds_to_remove: number;
  number_of_rounds: number;
  perfect_rounds: number;
  /** Lobby: mechanics of the next level */
  mechanics: Mechanics | null;
}

export interface RtCorrectWord {
  round_id: number;
  word: string;
  player_id: number | null;
  player_name: string;
}

interface RoomStatePayload {
  room: RtRoom | null;
  round: RtRound | null;
  server_time: string;
}

interface SnapshotPayload extends RoomStatePayload {
  players: RtPlayer[];
  correct_words: RtCorrectWord[];
}

export interface RoomIdentity {
  code: string;
  role: "host" | "player";
  playerId: number;
  name: string;
  /** Host only: room without main screen (the host plays too) */
  hostPlays?: boolean;
  /** Host only: who leads the room now (./roomLeader) */
  leader?: number;
}

interface RoomRealtimeState {
  code: string | null;
  connection: RoomConnection;
  /** Desde cuándo (ms locales) no estamos conectados; 0 si conectados */
  disconnectedSince: number;
  room: RtRoom | null;
  round: RtRound | null;
  players: RtPlayer[];
  wordsByRound: Record<number, RtCorrectWord[]>;
  /** Letras del host para la ronda actual (null hasta recibirlas) */
  board: RtBoard | null;
  /** Resumen del último nivel que envía el host (lobby / fin) */
  summary: RtSummary | null;
  /** Claves de presence conectadas: `host:<id>` / `player:<id>` */
  online: Record<string, true>;
  presenceReady: boolean;
  /** The host announced (presence) that it plays too: players know it from
   *  the waiting room on, before any board arrives. Sticky for the room. */
  hostPlaysPresence: boolean;
  /** Who leads the room (./roomLeader): the host says it with its presence.
   *  null: not known yet, or a host with an older app */
  leaderId: number | null;
  /** serverTime - localTime, en ms */
  clockOffsetMs: number;
  syncing: boolean;
  /** Hora local del último snapshot correcto (0 = aún ninguno) */
  lastSyncAt: number;
  /** El servidor dice que la sala no existe */
  notFound: boolean;
}

const EMPTY_WORDS: RtCorrectWord[] = [];

const initialState = (): RoomRealtimeState => ({
  code: null,
  connection: "idle",
  disconnectedSince: 0,
  room: null,
  round: null,
  players: [],
  wordsByRound: {},
  board: null,
  summary: null,
  online: {},
  presenceReady: false,
  hostPlaysPresence: false,
  leaderId: null,
  clockOffsetMs: 0,
  syncing: false,
  lastSyncAt: 0,
  notFound: false,
});

export const useRoomRealtimeStore = create<RoomRealtimeState>(initialState);

// ---------------------------------------------------------------------------
// Selectores
// ---------------------------------------------------------------------------
export const selectCurrentRoundWords = (s: RoomRealtimeState) =>
  s.round ? (s.wordsByRound[s.round.id] ?? EMPTY_WORDS) : EMPTY_WORDS;

export const selectHostOnline = (s: RoomRealtimeState) =>
  Object.keys(s.online).some((k) => k.startsWith("host:"));

export const isPlayerOnline = (s: RoomRealtimeState, p: RtPlayer) =>
  !!s.online[`${p.role}:${p.id}`];

/** Convierte una marca de tiempo del servidor (ISO) a ms del reloj local */
export const serverIsoToLocalMs = (iso: string, offsetMs: number) =>
  Date.parse(iso) - offsetMs;

// ---------------------------------------------------------------------------
// Manager
// ---------------------------------------------------------------------------
/** Broadcast events other parts of the app listen to (BABEL, FIESTA,
 *  INFINITO and SPRINT rooms, and who leads any of them) */
export type RoomEvent =
  | "arcade"
  | "arcade_request"
  | "arcade_round"
  | "arcade_action"
  | "babel"
  | "babel_request"
  | "babel_action"
  | "fiesta"
  | "fiesta_request"
  | "fiesta_action"
  | "sprint"
  | "sprint_request"
  | "sprint_action"
  | "leader_action";
const ROOM_EVENTS: RoomEvent[] = [
  "arcade",
  "arcade_request",
  "arcade_round",
  "arcade_action",
  "babel",
  "babel_request",
  "babel_action",
  "fiesta",
  "fiesta_request",
  "fiesta_action",
  "sprint",
  "sprint_request",
  "sprint_action",
  "leader_action",
];
type RoomEventHandler = (payload: unknown) => void;

const WATCHDOG_MS = 4000;
const RECREATE_AFTER_MS = 8000;
const PERIODIC_RESYNC_MS = 20000;
const SNAPSHOT_TIMEOUT_MS = 6000;

class RoomRealtimeManager {
  private channel: RealtimeChannel | null = null;
  private identity: RoomIdentity | null = null;
  /** Host: last summary sent, to answer players that ask for it */
  private lastSummary: RtSummary | null = null;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private resyncPromise: Promise<boolean> | null = null;
  private recreating = false;
  /**
   * realtime-js elimina canales POR TOPIC al cerrarlos: si el canal viejo
   * termina de cerrarse cuando ya existe el nuevo (mismo topic), se llevaría
   * por delante el nuevo. Por eso nunca se solapan: el nuevo se abre cuando
   * esta promesa (cierre del anterior) ha terminado.
   */
  private disposing: Promise<void> = Promise.resolve();
  private generation = 0;
  private bestRtt = Number.POSITIVE_INFINITY;
  /** server_time (ms) del último estado de sala / jugadores aplicado */
  private roomVersion = 0;
  private playersVersion = 0;

  private handlers: Record<string, Set<RoomEventHandler>> = {};

  private set = useRoomRealtimeStore.setState;
  private get = useRoomRealtimeStore.getState;

  /** Entra (o permanece) en la sala. Idempotente. */
  join(identity: RoomIdentity) {
    const cur = this.identity;
    if (
      cur &&
      cur.code === identity.code &&
      cur.playerId === identity.playerId &&
      cur.role === identity.role
    ) {
      return;
    }
    this.leave();

    this.identity = identity;
    this.roomVersion = 0;
    this.playersVersion = 0;
    this.bestRtt = Number.POSITIVE_INFINITY;
    this.set({
      ...initialState(),
      code: identity.code,
      connection: "connecting",
      disconnectedSince: Date.now(),
    });

    const gen = ++this.generation;
    void this.disposing.then(() => {
      if (gen === this.generation && this.identity && !this.channel) {
        this.openChannel();
      }
    });
    this.addWakeListeners();
    this.watchdog = setInterval(() => this.tick(), WATCHDOG_MS);
    void this.resync();
  }

  /** Sale de la sala y limpia todo. */
  leave() {
    if (!this.identity && !this.channel) return;
    this.generation++;
    this.removeWakeListeners();
    if (this.watchdog) clearInterval(this.watchdog);
    this.watchdog = null;
    const ch = this.channel;
    this.channel = null;
    this.identity = null;
    this.lastSummary = null;
    if (ch) this.disposing = this.disposeChannel(ch);
    this.set(initialState());
  }

  /**
   * Pide la foto completa de la sala al servidor y la aplica.
   * Devuelve true si se ha podido sincronizar.
   */
  resync(): Promise<boolean> {
    if (!this.identity) return Promise.resolve(false);
    if (this.resyncPromise) return this.resyncPromise;

    const code = this.identity.code;
    this.set({ syncing: true });

    const run = async (): Promise<boolean> => {
      const t0 = Date.now();
      const request = supabase.rpc("get_room_snapshot", { p_code: code });
      const timeout = new Promise<{ data: null; error: Error }>((resolve) =>
        setTimeout(
          () => resolve({ data: null, error: new Error("snapshot timeout") }),
          SNAPSHOT_TIMEOUT_MS,
        ),
      );
      const { data, error } = (await Promise.race([request, timeout])) as {
        data: SnapshotPayload | null;
        error: unknown;
      };
      const t1 = Date.now();

      if (this.identity?.code !== code) return false;
      if (error || !data) {
        if (error) console.warn("[roomRealtime] snapshot failed", error);
        const msg = (error as { message?: string } | null)?.message ?? "";
        if (/room not found/i.test(msg)) this.set({ notFound: true });
        return false;
      }

      this.updateClockOffset(data.server_time, t0, t1);
      this.applyRoomState(data);
      this.applyPlayers(data.players, data.server_time);
      if (data.round) {
        this.mergeWords(data.round.id, data.correct_words ?? []);
      }
      this.set({ lastSyncAt: Date.now(), notFound: false });
      return true;
    };

    this.resyncPromise = run()
      .catch((err) => {
        console.warn("[roomRealtime] resync error", err);
        return false;
      })
      .finally(() => {
        this.resyncPromise = null;
        this.set({ syncing: false });
      });
    return this.resyncPromise;
  }

  /**
   * Host: envía sus letras a los jugadores. Si no hay conexión no pasa nada:
   * el host lo reenvía periódicamente.
   */
  sendBoard(board: RtBoard) {
    const ch = this.channel;
    if (!ch || this.get().connection !== "connected") return;
    void ch
      .send({ type: "broadcast", event: "board", payload: board })
      .catch(() => {});
  }

  /** Host: envía el resumen del último nivel (lobby / fin) a todos. */
  sendSummary(summary: RtSummary) {
    this.lastSummary = summary;
    const ch = this.channel;
    if (!ch || this.get().connection !== "connected") return;
    void ch
      .send({ type: "broadcast", event: "summary", payload: summary })
      .catch(() => {});
  }

  /**
   * Jugador sin resumen (recarga, reconexión, broadcast perdido): se lo pide
   * al host, que contesta al recibir el mensaje. No depende de los timers del
   * host, que el navegador ralentiza si su pestaña está en segundo plano.
   */
  requestSummary() {
    const ch = this.channel;
    if (!ch || this.get().connection !== "connected") return;
    void ch
      .send({ type: "broadcast", event: "summary_request", payload: {} })
      .catch(() => {});
  }

  /** Sends a broadcast event to everyone else in the room (if connected) */
  sendEvent(event: RoomEvent, payload: unknown) {
    const ch = this.channel;
    if (!ch || this.get().connection !== "connected") return false;
    void ch.send({ type: "broadcast", event, payload }).catch(() => {});
    return true;
  }

  /** Listens to a broadcast event; returns the function that stops it */
  onEvent(event: RoomEvent, handler: RoomEventHandler) {
    (this.handlers[event] ??= new Set()).add(handler);
    return () => {
      this.handlers[event]?.delete(handler);
    };
  }

  /** Host: who leads the room now, for everyone (whoever comes in later gets
   *  it with the presence too) */
  announceLeader(id: number) {
    if (this.identity?.role !== "host") return;
    this.set({ leaderId: id });
    if (this.identity.leader === id) return;
    this.identity.leader = id;
    if (this.channel && this.get().connection === "connected") this.trackMe(this.channel);
  }

  private trackMe(ch: RealtimeChannel) {
    const id = this.identity;
    if (!id) return;
    void ch.track({
      role: id.role,
      playerId: id.playerId,
      name: id.name,
      host_plays: id.role === "host" && id.hostPlays === true,
      ...(id.role === "host" && id.leader !== undefined ? { leader: id.leader } : {}),
      at: Date.now(),
    });
  }

  /** Who this device is in the room */
  getIdentity() {
    return this.identity;
  }

  /** Fuerza reconexión del socket y del canal + resync. */
  async forceReconnect() {
    if (!this.identity) return;
    if (!supabase.realtime.isConnected()) supabase.realtime.connect();
    await this.recreateChannel();
    await this.resync();
  }

  // -------------------------------------------------------------------------
  // Canal
  // -------------------------------------------------------------------------
  private openChannel() {
    const id = this.identity;
    if (!id) return;

    // supabase.channel() devuelve el canal existente si el topic coincide.
    // No debería quedar ninguno (ver `disposing`), pero por si acaso.
    const topic = `realtime:room:${id.code}`;
    for (const stale of supabase.getChannels().filter((c) => c.topic === topic)) {
      this.forceRemove(stale);
    }

    const ch = supabase.channel(`room:${id.code}`, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: `${id.role}:${id.playerId}`, enabled: true },
      },
    });

    ch.on("broadcast", { event: "room_state" }, ({ payload }) => {
      if (this.channel !== ch) return;
      this.applyRoomState(payload as RoomStatePayload);
    })
      .on("broadcast", { event: "word_correct" }, ({ payload }) => {
        if (this.channel !== ch) return;
        const w = payload as RtCorrectWord;
        if (w?.round_id && w.word) this.mergeWords(w.round_id, [w]);
      })
      .on("broadcast", { event: "board" }, ({ payload }) => {
        if (this.channel !== ch) return;
        this.applyBoard(payload as RtBoard);
      })
      .on("broadcast", { event: "summary" }, ({ payload }) => {
        if (this.channel !== ch) return;
        this.applySummary(payload as RtSummary);
      })
      .on("broadcast", { event: "summary_request" }, () => {
        if (this.channel !== ch) return;
        if (this.identity?.role === "host" && this.lastSummary) {
          this.sendSummary(this.lastSummary);
        }
      })
      .on("broadcast", { event: "players" }, ({ payload }) => {
        if (this.channel !== ch) return;
        const p = payload as { players: RtPlayer[]; server_time: string };
        this.applyPlayers(p.players, p.server_time);
      })
    for (const event of ROOM_EVENTS) {
      ch.on("broadcast", { event }, ({ payload }) => {
        if (this.channel !== ch) return;
        this.handlers[event]?.forEach((h) => h(payload));
      });
    }
    ch.on("presence", { event: "sync" }, () => {
        if (this.channel !== ch) return;
        const state = ch.presenceState<{ role?: string; host_plays?: boolean; leader?: number; at?: number }>();
        const online: Record<string, true> = {};
        for (const key of Object.keys(state)) online[key] = true;
        const hostPlays = Object.values(state).some((metas) =>
          metas.some((m) => m.role === "host" && m.host_plays === true),
        );
        // (the newest: for a moment there may be the one before too)
        const leader = Object.values(state)
          .flat()
          .filter((m) => m.role === "host" && typeof m.leader === "number")
          .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0]?.leader;
        this.set({
          online,
          // (the host knows it first; the host gone for a moment: as it was)
          ...(id.role !== "host" && leader !== undefined ? { leaderId: leader } : {}),
          presenceReady: true,
          hostPlaysPresence: this.get().hostPlaysPresence || hostPlays,
        });
      })
      .subscribe((status) => {
        if (this.channel !== ch) return;
        if (status === "SUBSCRIBED") {
          this.set({ connection: "connected", disconnectedSince: 0 });
          this.trackMe(ch);
          // Nos hemos podido perder eventos mientras no estábamos unidos
          void this.resync();
        } else {
          // CHANNEL_ERROR / TIMED_OUT: realtime-js reintenta solo.
          // CLOSED: lo recrea el watchdog.
          this.markDisconnected();
        }
      });

    this.channel = ch;
  }

  private markDisconnected() {
    const s = this.get();
    if (s.connection === "connected" || s.connection === "idle") {
      this.set({ connection: "reconnecting", disconnectedSince: Date.now() });
    } else if (!s.disconnectedSince) {
      this.set({ disconnectedSince: Date.now() });
    }
  }

  private async disposeChannel(ch: RealtimeChannel) {
    try {
      // Sin red el unsubscribe puede tardar mucho: no esperamos más de 3 s
      await Promise.race([
        supabase.removeChannel(ch),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
    } catch {
      /* ignore */
    }
    // Si el unsubscribe no se confirmó, lo sacamos a mano para que
    // supabase.channel(topic) no nos devuelva este canal muerto.
    if (supabase.getChannels().includes(ch)) {
      this.forceRemove(ch);
    }
  }

  private forceRemove(ch: RealtimeChannel) {
    try {
      ch.teardown();
    } catch {
      /* ignore */
    }
    const rt = supabase.realtime as unknown as {
      _remove?: (c: RealtimeChannel) => void;
    };
    rt._remove?.(ch);
  }

  private async recreateChannel() {
    if (this.recreating || !this.identity) return;
    this.recreating = true;
    const gen = this.generation;
    try {
      const old = this.channel;
      this.channel = null;
      if (old) {
        this.disposing = this.disposeChannel(old);
      }
      await this.disposing;
      if (gen === this.generation && this.identity && !this.channel) {
        this.openChannel();
      }
    } finally {
      this.recreating = false;
    }
  }

  // -------------------------------------------------------------------------
  // Watchdog y eventos del navegador
  // -------------------------------------------------------------------------
  private tick() {
    if (!this.identity) return;
    if (typeof document !== "undefined" && document.hidden) return;

    // Autocuración: el canal ya no está registrado en el cliente
    if (this.channel && !this.recreating && !supabase.getChannels().includes(this.channel)) {
      this.markDisconnected();
      void this.recreateChannel();
    }

    const s = this.get();
    if (s.connection !== "connected") {
      if (!supabase.realtime.isConnected()) supabase.realtime.connect();
      if (s.disconnectedSince && Date.now() - s.disconnectedSince > RECREATE_AFTER_MS) {
        this.set({ disconnectedSince: Date.now() });
        void this.recreateChannel();
      }
      // Mientras el WebSocket no va, seguimos el juego por HTTP
      void this.resync();
      return;
    }

    if (Date.now() - s.lastSyncAt > PERIODIC_RESYNC_MS) void this.resync();
  }

  private onWake = () => {
    if (!this.identity) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (!supabase.realtime.isConnected()) supabase.realtime.connect();
    const state = this.channel?.state;
    if (!this.channel || state === "closed" || state === "errored") {
      void this.recreateChannel();
    }
    void this.resync();
  };

  private onOffline = () => this.markDisconnected();

  private addWakeListeners() {
    if (typeof window === "undefined") return;
    document.addEventListener("visibilitychange", this.onWake);
    window.addEventListener("online", this.onWake);
    window.addEventListener("pageshow", this.onWake);
    window.addEventListener("focus", this.onWake);
    window.addEventListener("offline", this.onOffline);
  }

  private removeWakeListeners() {
    if (typeof window === "undefined") return;
    document.removeEventListener("visibilitychange", this.onWake);
    window.removeEventListener("online", this.onWake);
    window.removeEventListener("pageshow", this.onWake);
    window.removeEventListener("focus", this.onWake);
    window.removeEventListener("offline", this.onOffline);
  }

  // -------------------------------------------------------------------------
  // Aplicación de datos
  // -------------------------------------------------------------------------
  private updateClockOffset(serverIso: string, t0: number, t1: number) {
    const serverMs = Date.parse(serverIso);
    if (Number.isNaN(serverMs)) return;
    const rtt = t1 - t0;
    // Nos quedamos con las muestras de menor latencia (más precisas)
    if (rtt <= this.bestRtt * 1.5 + 50) {
      this.bestRtt = Math.min(this.bestRtt, rtt);
      this.set({ clockOffsetMs: serverMs - (t0 + rtt / 2) });
    }
  }

  private applyRoomState(p: RoomStatePayload) {
    if (!p?.room || p.room.code !== this.identity?.code) return;
    const version = Date.parse(p.server_time) || 0;
    if (version < this.roomVersion) return; // llegó tarde: hay uno más nuevo
    this.roomVersion = version;

    const s = this.get();
    const roundChanged = (p.round?.id ?? null) !== (s.round?.id ?? null);
    let wordsByRound = s.wordsByRound;
    if (roundChanged && p.round) {
      // Conservamos solo la ronda actual (y posteriores, por si llegaron antes)
      wordsByRound = {};
      for (const [k, v] of Object.entries(s.wordsByRound)) {
        if (Number(k) >= p.round.id) wordsByRound[Number(k)] = v;
      }
    }
    // Las letras de una ronda anterior ya no sirven
    const board =
      s.board && p.round && s.board.round_id < p.round.id ? null : s.board;
    // El resumen de un nivel anterior tampoco
    const summary =
      s.summary && p.round && s.summary.round_id < p.round.id
        ? null
        : s.summary;
    this.set({ room: p.room, round: p.round, wordsByRound, board, summary });
  }

  private applySummary(sm: RtSummary) {
    if (!sm || !sm.round_id || (sm.kind !== "lobby" && sm.kind !== "lost")) {
      return;
    }
    const round = this.get().round;
    if (round && sm.round_id < round.id) return;
    this.set({ summary: sm });
  }

  private applyBoard(b: RtBoard) {
    if (!b || !Array.isArray(b.letters) || !b.round_id) return;
    const round = this.get().round;
    // Letras de una ronda vieja que llegan tarde
    if (round && b.round_id < round.id) return;
    this.set({ board: b });
  }

  private applyPlayers(players: RtPlayer[] | undefined, serverIso: string) {
    if (!Array.isArray(players)) return;
    const version = Date.parse(serverIso) || 0;
    if (version < this.playersVersion) return;
    this.playersVersion = version;
    this.set({ players });
  }

  private mergeWords(roundId: number, incoming: RtCorrectWord[]) {
    if (incoming.length === 0) return;
    const s = this.get();
    const current = s.wordsByRound[roundId] ?? EMPTY_WORDS;
    const known = new Set(current.map((w) => w.word));
    const added = incoming.filter((w) => !known.has(w.word));
    if (added.length === 0) return;
    this.set({
      wordsByRound: { ...s.wordsByRound, [roundId]: [...current, ...added] },
    });
  }
}

export const roomRealtime = new RoomRealtimeManager();
