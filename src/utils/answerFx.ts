/**
 * How a word sent goes, without touching the field: its colour never changes
 * (all of it green or pink, it matched nothing else: the user). Chosen by the
 * user among several ideas, three of them together:
 * - right: the word leaves the field for its place on the board, which lights
 *   up as it gets there;
 * - wrong: it shakes, in pink, and goes; written before, it goes in lilac and
 *   its place on the board lights up;
 * - and a small stamp at the end of the field says which one it was.
 * Drawn over the page, by hand (nothing renders again while playing).
 */
import "../answerFx.scss";

export type Answer = "ok" | "wrong" | "repeated";

/** Each stamp's sign: a tick, a cross and an equals sign */
const SIGN: Record<Answer, string> = {
  ok: "M3 9l4 4 7-9",
  wrong: "M4 4l9 9M13 4l-9 9",
  repeated: "M3 6h11M3 11h11",
};
const STAMP_MS = 850;
const LEAVE_MS = 650;
const RING_MS = 520;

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

function putStamp(input: HTMLInputElement, kind: Answer) {
  const at = input.getBoundingClientRect();
  stamp?.remove();
  stamp = add(`answer-fx--stamp is-${kind}`);
  stamp.innerHTML = `<svg viewBox="0 0 17 17"><path d="${SIGN[kind]}" /></svg>`;
  const size = stamp.offsetWidth;
  const middle = at.top + at.height / 2;
  // (MODO LEXIO's pill inside the field, on a computer: beside it)
  const pill = input.parentElement?.querySelector(".lexio-field__pill")?.getBoundingClientRect();
  const end = pill && pill.top < middle && pill.bottom > middle ? pill.left : at.right;
  stamp.style.left = `${end - size - size / 3}px`;
  stamp.style.top = `${middle - size / 2}px`;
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

/** Call it as the word is sent (the field is emptied right then) */
export function answerFx(input: HTMLInputElement | null, sent: string, kind: Answer) {
  const text = sent.trim().toLowerCase();
  if (!input || !text) return;
  requestAnimationFrame(() => {
    // (still written: it wasn't taken, as with a boss that makes you wait)
    if (!input.isConnected || input.value.trim().toLowerCase() === text) return;
    clearAnswer();
    // (a frame later: the word may bring the pill it goes beside)
    requestAnimationFrame(() => input.isConnected && putStamp(input, kind));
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
      const duration = Math.min(400, 240 + Math.hypot(dx, dy) * 0.3);
      play(
        ghost,
        [
          { opacity: 1, transform: "none" },
          { opacity: 1, transform: there, offset: 0.85 },
          { opacity: 0, transform: there },
        ],
        { duration, easing: "cubic-bezier(0.4, 0, 0.4, 1)" },
      );
      light(text, duration * 0.8);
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
