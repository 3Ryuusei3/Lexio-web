/**
 * How a word sent goes, without touching the field: its colour never changes
 * (all of it green or pink, it matched nothing else: the user). Chosen by the
 * user among several ideas, three of them together:
 * - right: the word leaves the field for its place on the board, which lights
 *   up as it gets there;
 * - wrong: it shakes, in pink, and goes; written before, it goes in lilac and
 *   its place on the board lights up;
 * - and a small stamp at the end of the field says which one it was
 *   (and COMBO, if it filled the LEXIO bar more).
 * Drawn over the page, by hand (nothing renders again while playing).
 */
import { create } from "zustand";

import "../answerFx.scss";
import { lexioQuick } from "./lexioFx";

export type Answer = "ok" | "wrong" | "repeated";

/** Each stamp's sign: a tick, a cross and an equals sign */
const SIGN: Record<Answer, string> = {
  ok: "M3 9l4 4 7-9",
  wrong: "M4 4l9 9M13 4l-9 9",
  repeated: "M3 6h11M3 11h11",
};
const STAMP_MS = 1100;
const LEAVE_MS = 850;
const RING_MS = 700;
/** The flight: it comes off the field, crosses the board and lands (at this
 *  share of it). Slow enough to be followed (at 0.3 s it was gone: the user) */
const FLY_MS = 520;
const FLY_MAX_MS = 750;
const LANDS = 0.88;
/** …and the board shows it as found just before */
const TURNS = 0.8;

/** The words on their way: until they land, WordList draws them as still to
 *  find (the points and the sound don't wait) */
export const useFlying = create<{ words: string[] }>(() => ({ words: [] }));

/** A word's row on the board on screen */
export const boardWord = (word?: string) =>
  word ? document.querySelector<HTMLElement>(`.wordlist [data-word="${CSS.escape(word)}"]`) : null;

const add = (className: string) => {
  const el = document.createElement("span");
  el.className = `answer-fx ${className}`;
  el.setAttribute("aria-hidden", "true");
  document.body.appendChild(el);
  return el;
};

/** Plays it once, then takes it away */
const play = (el: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) => {
  const animation = el.animate(frames, { fill: "both", ...options });
  animation.onfinish = animation.oncancel = () => el.remove();
};

/** What is over the field now: the word that is going and the stamp */
let word: HTMLElement | null = null;
let stamp: HTMLElement | null = null;
let field: HTMLInputElement | null = null;
let fieldTimer: ReturnType<typeof setTimeout>;

/** Something is being typed: the word that was going, out of its way */
export function clearAnswer() {
  if (!field) return;
  clearTimeout(fieldTimer);
  delete field.dataset.answer;
  field = null;
  word?.remove();
  word = null;
}

/** The place of a word on the board lights up */
function light(target: string, delay: number) {
  setTimeout(() => {
    const row = boardWord(target);
    // (phones: its row is the whole column, so just its tiles)
    const box = document.documentElement.classList.contains("mobile") ? row?.querySelector(".wordLetters") : row;
    const at = box?.getBoundingClientRect();
    if (!at?.width) return;
    const el = add("answer-fx--ring");
    el.style.left = `${at.left}px`;
    el.style.top = `${at.top}px`;
    el.style.width = `${at.width}px`;
    el.style.height = `${at.height}px`;
    play(el, [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: RING_MS, easing: "ease-out" });
  }, delay);
}

function putStamp(input: HTMLInputElement, kind: Answer, says?: string) {
  const at = input.getBoundingClientRect();
  stamp?.remove();
  stamp = add(`answer-fx--stamp is-${kind}`);
  stamp.innerHTML = `<svg viewBox="0 0 17 17"><path d="${SIGN[kind]}" /></svg>`;
  if (says) {
    stamp.classList.add("is-quick");
    stamp.append(says);
  }
  const middle = at.top + at.height / 2;
  // (right at the field's edge: asked for by the user)
  stamp.style.left = `${at.right - stamp.offsetWidth - 4}px`;
  stamp.style.top = `${middle - stamp.offsetHeight / 2}px`;
  play(
    stamp,
    [
      { opacity: 0, transform: "scale(0.3)" },
      { opacity: 1, transform: "scale(1.15)", offset: 0.18 },
      { opacity: 1, transform: "none", offset: 0.3 },
      { opacity: 1, transform: "none", offset: 0.75 },
      { opacity: 0, transform: "scale(0.8)" },
    ],
    { duration: STAMP_MS, easing: "ease-out" },
  );
}

/** A room's phone, whose words show apart (`feedback` off in WordInput): only
 *  the quick ones get their stamp */
export function quickFx(input: HTMLInputElement | null) {
  const says = input && lexioQuick(input);
  if (says) putStamp(input, "ok", says);
}

/** What a word's flight takes, from its place on the board */
const flight = (field: DOMRect, row?: DOMRect) =>
  Math.min(FLY_MAX_MS, FLY_MS + (row ? Math.hypot(row.left - field.left, row.top - field.top) * 0.35 : 0));

/** Call it as the word is sent (the field is emptied right then) */
export function answerFx(input: HTMLInputElement | null, sent: string, kind: Answer) {
  const text = sent.trim().toLowerCase();
  if (!input || !text) return;
  // (said now, before the board draws it as found)
  const row = kind === "ok" ? boardWord(text) : null;
  const duration = flight(input.getBoundingClientRect(), row?.getBoundingClientRect());
  if (row) {
    useFlying.setState((s) => ({ words: [...s.words, text] }));
    setTimeout(() => useFlying.setState((s) => ({ words: s.words.filter((w) => w !== text) })), duration * TURNS);
  }
  requestAnimationFrame(() => {
    // (still written: it wasn't taken, as with a boss that makes you wait)
    if (!input.isConnected || input.value.trim().toLowerCase() === text) return;
    clearAnswer();
    putStamp(input, kind, kind === "ok" ? lexioQuick(input) : undefined);
    const at = input.getBoundingClientRect();
    const css = getComputedStyle(input);
    const ghost = add(`answer-fx--word is-${kind}`);
    ghost.textContent = text.toUpperCase();
    ghost.style.font = css.font;
    ghost.style.letterSpacing = css.letterSpacing;
    ghost.style.lineHeight = `${at.height}px`;
    ghost.style.top = `${at.top}px`;
    ghost.style.left = `${at.left + parseFloat(css.borderLeftWidth) + parseFloat(css.paddingLeft)}px`;

    if (kind === "ok") {
      const to = boardWord(text)?.querySelector(".wordLetters")?.getBoundingClientRect();
      const from = ghost.getBoundingClientRect();
      const dx = to?.width ? to.left + to.width / 2 - from.left - from.width / 2 : 0;
      const dy = to?.width ? to.top + to.height / 2 - from.top - from.height / 2 : -from.height;
      const scale = to?.width ? Math.min(1.7, Math.max(0.6, to.width / from.width)) : 1;
      const there = `translate(${dx}px, ${dy}px) scale(${scale})`;
      play(
        ghost,
        [
          { opacity: 1, transform: "none", easing: "ease-out" },
          { opacity: 1, transform: "translateY(-0.75em) scale(1.15)", offset: 0.25, easing: "cubic-bezier(0.45, 0, 0.35, 1)" },
          { opacity: 1, transform: there, offset: LANDS },
          { opacity: 0, transform: there },
        ],
        { duration },
      );
      light(text, duration * LANDS);
      return;
    }

    // (it goes where it is: the field's own text, out until then)
    word = ghost;
    field = input;
    input.dataset.answer = kind;
    fieldTimer = setTimeout(clearAnswer, LEAVE_MS);
    const x = (px: number) => ({ transform: `translateX(${px}px)` });
    play(
      ghost,
      kind === "wrong"
        ? [
            { opacity: 1, ...x(0) },
            { opacity: 1, ...x(-5), offset: 0.15 },
            { opacity: 1, ...x(5), offset: 0.3 },
            { opacity: 1, ...x(-5), offset: 0.45 },
            { opacity: 1, ...x(0), offset: 0.6 },
            { opacity: 0, ...x(0) },
          ]
        : [{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }],
      { duration: LEAVE_MS },
    );
    if (kind === "repeated") light(text, 0);
  });
}
