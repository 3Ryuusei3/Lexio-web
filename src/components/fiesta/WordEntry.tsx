/**
 * Typing a word on a phone in FIESTA: the app's input, and nothing else (the
 * board needs the room). Enter sends; how it went shows on the input itself,
 * as in the other modes: it shakes, bounces, or says why for a moment where
 * the placeholder goes.
 *
 * The keyboard stays up for the whole game: the input is never taken away
 * nor disabled while there is something left to type (both close it, and iOS
 * only opens it again with a tap). When it does go (answered, or between
 * rounds) the hidden input holds the keyboard for it.
 */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import useMobileLayout from "../../hooks/useMobileLayout";
import { focusInputWithoutScroll, primeMobileKeyboard } from "../../utils/mobileKeyboard";
import { cleanWord, type Attempt } from "../../modes/fiesta/games2";
import useFiestaStore, { type FiestaRunState } from "../../store/useFiestaStore";
import { type FarolRound, type FarolX } from "../../modes/fiesta/games6";
import type { DiezX } from "../../modes/fiesta/games11";
import type { FiestaGameId } from "../../modes/fiesta/types";

/** Games typed on the phone (COMPARTIR: only its typist) */
const TYPING_GAMES = new Set<FiestaGameId>([
  "desorden",
  "sinLaE",
  "bailan",
  "patata",
  "masLarga",
  "tictac",
  "mentira",
  "compartir",
  "memoriza",
  "destapa",
  "escalera",
  "lexidle",
  "unica",
  "telepatia",
  "farol",
  "derrumbe",
  "sopa",
  "cuenta",
]);

/** FAROL: writing it, or once voted when there is another one to write (the
 *  vote and its last word leave the whole screen free) */
function farolTypes(x: FarolX | undefined, meId: number, turns: number): boolean {
  if (!x) return true;
  if (x.phase === "write") return !x.fakes[meId];
  if (x.t + 1 >= turns || x.phase === "end") return false;
  return x.phase === "show" || x.votes[meId] !== undefined;
}

/** DIEZ LETRAS: writing, or once voted (that tap opens it). Its rules open no
 *  keyboard: a vote goes first, and the words of each turn have the screen */
const diezTypes = (x: DiezX | undefined, meId: number) =>
  x?.phase === "write" || (x?.phase === "vote" && x.votes[meId] !== undefined);

/** This player types in the game that's on (or about to start) */
export function typesIn(s: Pick<FiestaRunState, "game" | "round">, meId: number | undefined): boolean {
  if (!s.game || meId === undefined || !TYPING_GAMES.has(s.game)) return false;
  return s.game !== "compartir" || (s.round as { typist?: number } | null)?.typist === meId;
}

/** …and there is something to type now or in a moment: the keyboard and its
 *  space stay. After the last round (or a practice one) the result has the
 *  whole screen */
export function keepsKeyboard(
  s: Pick<FiestaRunState, "game" | "round" | "phase" | "roundNo" | "rounds" | "practice"> & Partial<Pick<FiestaRunState, "play">>,
  meId: number | undefined,
): boolean {
  if (s.game === "diez") return s.phase === "play" && meId !== undefined && diezTypes(s.play?.x as DiezX | undefined, meId);
  if (!typesIn(s, meId)) return false;
  if (s.game === "farol" && s.phase === "play") return farolTypes(s.play?.x as FarolX | undefined, meId!, (s.round as FarolRound | null)?.turns.length ?? 0);
  if (s.phase === "result") return !s.practice && s.roundNo < s.rounds;
  return s.phase === "order" || s.phase === "play";
}

/** Inside a tap: the keyboard comes up, on the word's input or, when it
 *  isn't there yet, on the hidden one that hands it over */
export function openFiestaKeyboard() {
  const input = document.querySelector<HTMLInputElement>(".fiesta-entry input");
  if (input) input.focus({ preventScroll: true });
  else primeMobileKeyboard();
}

/** The phone's screen keeps the keyboard's space while an input is there
 *  (AHORCADO's «solve», which isn't a typing game) */
export const TypingContext = createContext<(on: boolean) => void>(() => {});

/** How long the input says why a word didn't count */
const NOTE_MS = 1700;
const SHAKE_MS = 500;

interface Props {
  send: (word: string) => void;
  meId: number;
  /** Nothing can be typed now (PATATA without the potato); the keyboard
   *  stays up all the same */
  locked?: boolean;
  /** It can be typed but not sent yet (recharging, not your turn): Enter
   *  keeps the word */
  hold?: boolean;
  /** Seconds until it can be sent, on the input's right */
  secs?: number;
  /** Letter that can't be typed (SIN LA E): refused at once */
  banned?: string;
  placeholder?: string;
  /** PATATA: you have it (the field burns) */
  turn?: boolean;
}

export default function WordEntry({ send, meId, locked = false, hold = false, secs, banned, placeholder, turn = false }: Props) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [anim, setAnim] = useState<"error" | "success" | "repeated" | null>(null);
  const game = useFiestaStore((s) => s.game);
  const last = useFiestaStore(
    (s) => ((s.play.x as { last?: Record<number, Attempt> } | undefined)?.last ?? {})[meId],
  );

  const setTyping = useContext(TypingContext);
  useLayoutEffect(() => {
    setTyping(true);
    return () => setTyping(false);
  }, [setTyping]);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);
  // Going while there is more to type: the hidden input takes the keyboard
  // (the focus moves while this one is still there, so iOS keeps it up)
  // until the next one takes it again
  useLayoutEffect(() => {
    const input = inputRef.current;
    return () => {
      if (input && document.activeElement === input && keepsKeyboard(useFiestaStore.getState(), meId)) {
        primeMobileKeyboard();
      }
    };
  }, [meId]);

  const timers = useRef<{ note?: ReturnType<typeof setTimeout>; anim?: ReturnType<typeof setTimeout> }>({});
  useEffect(
    () => () => {
      clearTimeout(timers.current.note);
      clearTimeout(timers.current.anim);
    },
    [],
  );
  const react = (kind: "error" | "success" | "repeated", text: string | null = null) => {
    clearTimeout(timers.current.anim);
    clearTimeout(timers.current.note);
    setAnim(kind);
    setNote(text);
    timers.current.anim = setTimeout(() => setAnim(null), SHAKE_MS);
    if (text) timers.current.note = setTimeout(() => setNote(null), NOTE_MS);
  };

  // The host's verdict on the last word (not one from before this input)
  const seen = useRef(last);
  useEffect(() => {
    if (!last || last === seen.current) return;
    seen.current = last;
    if (last.ok) return react("success");
    const reason = last.reason ?? "notWord";
    // (sent a moment too soon: the word comes back, to send it again)
    if (reason === "wait" || reason === "turn") setValue((v) => v || last.word.toLowerCase());
    react(
      reason === "repeat" ? "repeated" : "error",
      // (a game may say it its own way: AHORCADO's turn isn't a potato)
      t([`fiesta.games.${game}.refuse.${reason}`, `fiesta.refuse.${reason}`], { word: last.word, letter: banned ?? "" }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last]);

  const submit = () => {
    const word = cleanWord(value);
    if (!word || locked) return;
    if (hold) return react("error");
    if (banned && word.toUpperCase().includes(banned)) {
      setValue("");
      return react("error", t("fiesta.refuse.banned", { letter: banned }));
    }
    setNote(null);
    send(word);
    setValue("");
  };

  return (
    <div className={`fiesta-entry ${locked ? "is-locked" : ""} ${secs ? "is-waiting" : ""} ${turn ? "is-turn" : ""}`}>
      <input
        ref={inputRef}
        type="text"
        className={`mx-auto ${note ? "is-note" : ""} ${anim ? `animate-${anim}` : ""}`}
        placeholder={(!locked && note) || (placeholder ?? t("game.inputWord"))}
        // (locked: whatever is typed is dropped; disabled or read-only, the
        // keyboard would close)
        value={locked ? "" : value}
        aria-disabled={locked}
        onChange={(e) => {
          if (!locked) setValue(e.target.value.toLowerCase());
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
        onTouchEnd={isMobile ? focusInputWithoutScroll : undefined}
        enterKeyHint="send"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
      />
      {!!secs && (
        <span className="fiesta-entry__secs" role="timer">
          {secs}
          <small>S</small>
        </span>
      )}
    </div>
  );
}
