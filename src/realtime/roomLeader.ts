/**
 * Who leads a room (its crown), in every mode.
 *
 * The device that created the room keeps running the game (board, run,
 * clock) and can always do everything; whoever it gives the crown to can also
 * start the game, go on to the next level, end it once the goal is reached
 * and ask for another game, from their own device.
 *
 * - The host says who leads with its presence (`leaderId` in roomRealtime).
 *   Nobody picked, or the one picked is offline: the host, until they're back.
 * - Their buttons go to the host ("leader_action"), which does it as if its
 *   own had been pressed. Sent again until the screen changes: a message may
 *   get lost.
 * - BABEL's captain and FIESTA's host with the remote (each mode's own) lead
 *   too, but only when somebody picked them: by default they are the first
 *   phone in, and it would get the start button with nobody else there yet.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { create } from "zustand";

import useGameStore from "../store/useGameStore";
import { roomRealtime, useRoomRealtimeStore, type RtPlayer } from "./roomRealtime";
import { loadRoomSession, saveRoomLeader } from "./roomSession";

/** (the name: in the next room of the same group the ids are others) */
interface Picked {
  id: number;
  name: string;
}

/** The host's: who was given the crown */
const usePicked = create<{ picked: Picked | null }>(() => ({ picked: null }));

/** Which of the room's buttons: one per screen, so that a repeated message
 *  never presses the next screen's */
export type LeaderStep = "start" | "welcome" | "next" | "finish" | "again";

type LeaderMessage =
  | { from: number; step: LeaderStep; /** the round it was pressed in */ at: number }
  | { from: number; pass: number };

/** Who leads: the one picked while they are in the room and online, or the host */
export function leaderOf(
  picked: Picked | null,
  players: Pick<RtPlayer, "id" | "name" | "role">[],
  isOnline: (p: Pick<RtPlayer, "id" | "role">) => boolean,
  hostId: number,
): number {
  if (!picked) return hostId;
  const p = players.find((x) => x.id === picked.id) ?? players.find((x) => x.role === "player" && x.name === picked.name);
  return p && isOnline(p) ? p.id : hostId;
}

/** Host: the crown goes to this player */
export function pickLeader(id: number) {
  const player = useRoomRealtimeStore.getState().players.find((p) => p.id === id);
  if (!player) return;
  const picked = { id, name: player.name };
  usePicked.setState({ picked });
  saveRoomLeader(useGameStore.getState().roomCode, picked);
}

/** From whoever has the crown, or the host: to this player */
export function passLeader(to: number) {
  const { role, playerId } = useGameStore.getState();
  if (role === "host") pickLeader(to);
  else if (playerId !== null) roomRealtime.sendEvent("leader_action", { from: playerId, pass: to } satisfies LeaderMessage);
}

/** What each button does in the screen the host has now */
const steps = new Map<LeaderStep, () => void>();
const roundNow = () => useRoomRealtimeStore.getState().round?.id ?? 0;

/** Host: a button of this screen, for the leader's device to press too
 *  (null: not now) */
export function useLeaderStep(step: LeaderStep, press: (() => void) | null) {
  const ref = useRef(press);
  ref.current = press;
  const on = useGameStore((s) => s.players === "multi" && s.role === "host") && !!press;
  useEffect(() => {
    if (!on) return;
    const run = () => ref.current?.();
    steps.set(step, run);
    return () => {
      if (steps.get(step) === run) steps.delete(step);
    };
  }, [on, step]);
}

/** This phone has the crown */
export const useLeads = () => {
  const me = useGameStore((s) => (s.players === "multi" && s.role === "player" ? s.playerId : null));
  return useRoomRealtimeStore((s) => me !== null && s.leaderId === me);
};

const RETRY_MS = 900;
const TRIES = 8;

/** The leader's phone: the same button as the host's. `busy` from the tap
 *  until the screen changes (or it's clear nobody is answering) */
export function useLeaderPress(step: LeaderStep) {
  const leads = useLeads();
  const [busy, setBusy] = useState(false);
  const press = useCallback(() => setBusy(true), []);
  useEffect(() => {
    if (!busy) return;
    if (!leads) return setBusy(false);
    const from = useGameStore.getState().playerId!;
    const at = roundNow();
    let sent = 0;
    const send = () => {
      if (sent++ >= TRIES) return setBusy(false);
      roomRealtime.sendEvent("leader_action", { from, step, at } satisfies LeaderMessage);
    };
    send();
    const id = setInterval(send, RETRY_MS);
    return () => clearInterval(id);
  }, [busy, leads, step]);
  return { leads, busy, press };
}

/** Host (useRoomSync): says who leads, and does what they ask for.
 *  `captainId`: BABEL's and FIESTA's own (undefined in the other modes) */
export function useRoomLeaderHost(captainId: number | null | undefined) {
  const host = useGameStore((s) => (s.players === "multi" && s.role === "host" && s.roomCode ? s.playerId : null));
  const code = useGameStore((s) => s.roomCode);
  const players = useRoomRealtimeStore((s) => s.players);
  const online = useRoomRealtimeStore((s) => s.online);
  const ready = useRoomRealtimeStore((s) => s.presenceReady);
  const joined = useRoomRealtimeStore((s) => s.code);
  const picked = usePicked((s) => s.picked);

  // Out of the rooms: nobody. After a reload: whoever it was
  useEffect(() => {
    const { picked: now } = usePicked.getState();
    if (host === null) usePicked.setState({ picked: null });
    else if (now) saveRoomLeader(code, now);
    else usePicked.setState({ picked: loadRoomSession(code)?.leader ?? null });
  }, [host, code]);

  useEffect(() => {
    if (host === null || joined !== code) return;
    const id = leaderOf(picked, players, (p) => !ready || !!online[`${p.role}:${p.id}`], host);
    roomRealtime.announceLeader(captainId === undefined || id === captainId ? id : host);
  }, [host, code, joined, players, online, ready, picked, captainId]);

  useEffect(() => {
    if (host === null) return;
    return roomRealtime.onEvent("leader_action", (payload) => {
      const m = payload as LeaderMessage;
      if (!m || m.from !== useRoomRealtimeStore.getState().leaderId) return;
      if ("pass" in m) pickLeader(m.pass);
      else if (m.at === roundNow()) steps.get(m.step)?.();
    });
  }, [host]);
}
