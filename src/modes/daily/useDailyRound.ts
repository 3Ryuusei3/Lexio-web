import { useEffect, useMemo, useRef, useState } from "react";

import shuffleSound from "../../assets/sounds/shuffle.mp3";
import { seeded, type GiftHint } from "../../utils/giftHints";
import { playSound, preloadSound } from "../../utils/sound";
import { GOLD_HINTS, pickGoldHints } from "../golden";
import {
  DAILY_FIRST_HINT_MS,
  DAILY_HINT_EVERY_MS,
  DAILY_SHUFFLE_MS,
  dailyTiles,
  hintOf,
  hintsDue,
  nextDailyHint,
  turnAt,
  type DailyBoard,
} from "./board";

interface Params {
  /** null: another mode is being played */
  board: DailyBoard | null;
  /** When the round's clock started, and whether it is still running */
  startedAt: number;
  running: boolean;
  found: readonly string[];
  volume: number;
}

const NONE: GiftHint[] = [];

/** How long until `now` crosses the next shuffle or the next hint */
const nextStep = (ms: number) => {
  if (ms < 0) return -ms;
  const shuffle = DAILY_SHUFFLE_MS - (ms % DAILY_SHUFFLE_MS);
  const hint =
    ms < DAILY_FIRST_HINT_MS
      ? DAILY_FIRST_HINT_MS - ms
      : DAILY_HINT_EVERY_MS - ((ms - DAILY_FIRST_HINT_MS) % DAILY_HINT_EVERY_MS);
  return Math.min(shuffle, hint);
};

/**
 * The daily challenge's round: the tiles and the hints of its board, by the
 * round's clock (nothing drawn here, so it's the same on every device).
 */
export default function useDailyRound({ board, startedAt, running, found, volume }: Params) {
  const [turn, setTurn] = useState(0);
  const [due, setDue] = useState(0);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  useEffect(() => {
    if (!board || !running) return;
    preloadSound(shuffleSound);
    let id: ReturnType<typeof setTimeout>;
    const step = () => {
      const ms = Date.now() - startedAt;
      setTurn(turnAt(board, ms));
      setDue(hintsDue(ms));
      // (a few ms late: already past the step)
      id = setTimeout(step, nextStep(ms) + 5);
    };
    step();
    return () => clearTimeout(id);
  }, [board, startedAt, running]);

  // Every shuffle sounds (not the first order)
  const soundedTurn = useRef(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (turn === soundedTurn.current) return;
    soundedTurn.current = turn;
    if (volumeRef.current <= 0) return;
    audio.current ??= new Audio(shuffleSound);
    audio.current.volume = volumeRef.current;
    playSound(audio.current);
  }, [turn]);

  const tiles = useMemo(() => (board ? dailyTiles(board, turn) : []), [board, turn]);

  // The golden word found: how two missing words start
  const goldenFound = !!board && found.includes(board.golden);
  const [goldHints, setGoldHints] = useState<GiftHint[]>(NONE);
  const [timed, setTimed] = useState<GiftHint[]>(NONE);
  const gift = useMemo(() => (board ? board.gift.map((c) => hintOf(board, c)) : NONE), [board]);
  const foundRef = useRef(found);
  foundRef.current = found;
  const shownRef = useRef<GiftHint[]>(gift);
  shownRef.current = [...gift, ...timed, ...goldHints];

  useEffect(() => {
    if (!board || !goldenFound) return;
    const missing = board.words.filter((w) => !foundRef.current.includes(w));
    const hidden = board.hidden === undefined ? undefined : new Set([board.word[board.hidden]]);
    setGoldHints(
      pickGoldHints(missing, shownRef.current, GOLD_HINTS, [board.golden], hidden, seeded(`gold:${board.word}`)),
    );
  }, [board, goldenFound]);

  // The hints that come with time: one each time its moment comes, of a
  // word still missing then
  const given = useRef(0);
  useEffect(() => {
    if (!board || due <= given.current) return;
    const added: GiftHint[] = [];
    // (back from a while in the background: the ones due meanwhile)
    for (; given.current < due; given.current++) {
      const next = nextDailyHint(board, foundRef.current, [...shownRef.current, ...added]);
      if (next) added.push(next);
    }
    if (added.length) setTimed((prev) => [...prev, ...added]);
  }, [board, due]);

  const hints = useMemo(() => [...gift, ...timed, ...goldHints], [gift, timed, goldHints]);
  return { tiles, hints, goldHints };
}
