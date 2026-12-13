/**
 * Canal compartido `scores` (Broadcast desde la BD, evento `score_added`).
 * Sustituye a las suscripciones postgres_changes sobre toda la tabla `rooms`,
 * que recibían cada cambio de estado de cada partida.
 * Varios componentes pueden escuchar a la vez: se comparte un único canal.
 */
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

export interface ScoreAddedPayload {
  /** Run modes (BABEL…); absent for infinite / daily scores */
  mode?: string | null;
  difficulty: string | null;
  language: string | null;
  challenge_number: number | null;
}

type Listener = (payload: ScoreAddedPayload) => void;

const listeners = new Set<Listener>();
/** Every score heard (new ones from others, or this device's own) */
let lastScoreAt = 0;
export const lastScoreAddedAt = () => lastScoreAt;
/** A score saved here that tells no listener (infinite, daily): the cached
 *  rankings are old from now on (see services/rankingCache) */
export function markScoreSaved() {
  lastScoreAt = Date.now();
}
function dispatch(payload: ScoreAddedPayload) {
  lastScoreAt = Date.now();
  listeners.forEach((l) => l(payload));
}
let channel: RealtimeChannel | null = null;
let closeTimer: ReturnType<typeof setTimeout> | null = null;

export function onScoreAdded(listener: Listener): () => void {
  listeners.add(listener);
  if (closeTimer) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }

  if (!channel) {
    channel = supabase
      .channel("scores", { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "score_added" }, ({ payload }) => {
        dispatch(payload as ScoreAddedPayload);
      })
      // Run modes' scores (table run_scores); older apps don't listen to it
      .on("broadcast", { event: "run_score_added" }, ({ payload }) => {
        dispatch(payload as ScoreAddedPayload);
      })
      .subscribe();
  }

  return () => {
    listeners.delete(listener);
    // Pequeña espera antes de cerrar: al cambiar de pantalla otro componente
    // suele volver a suscribirse enseguida y así reutiliza el mismo canal.
    if (listeners.size === 0 && channel && !closeTimer) {
      closeTimer = setTimeout(() => {
        closeTimer = null;
        if (listeners.size === 0 && channel) {
          const ch = channel;
          channel = null;
          void supabase.removeChannel(ch);
        }
      }, 5000);
    }
  };
}

/** A score this device just saved: the rankings open here reload (the
 *  broadcast doesn't come back to whoever sent it, and the end screen asked
 *  for its ranking before the save had finished: its own game was missing
 *  until you left and came back) */
export function notifyOwnScore(payload: ScoreAddedPayload) {
  dispatch(payload);
}
