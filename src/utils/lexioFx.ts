/**
 * MODO LEXIO or SÚPER LEXIO is on, its sign gone: once, for about a second,
 * its tag jumps, a shine crosses the bar, a few bits of paper fly off and the
 * board's letters do a wave (the user asked for some life as it comes, without
 * overdoing it). Drawn over the page, by hand, as utils/answerFx.
 */
import "../answerFx.scss";
import i18n from "i18next";
import { isCombo } from "../modes/arcade/lexio";

const YELLOWS = ["#ffcc1f", "#ffe27a", "#fff6dc"];
/** Each bit: how far to the side and how high it goes, in px */
const BITS = [
  [-57, 62],
  [-68, 30],
  [-38, 84],
  [-14, 46],
  [-25, 95],
  [6, 38],
  [-5, 72],
  [24, 100],
  [26, 34],
  [55, 80],
  [45, 50],
  [69, 66],
];

/** The shine that crosses the bar */
const shine = (field: HTMLElement, duration: number) =>
  field
    .querySelector(".lexio-bar__shine")
    ?.animate([{ transform: "translateX(-120%) skewX(-20deg)" }, { transform: "translateX(420%) skewX(-20deg)" }], {
      duration,
      easing: "ease-in-out",
    });

/** This device's last word, and in which field */
let last: { field: HTMLElement; at: number } | null = null;
/** While MODO LEXIO's sign is on screen the clock is stopped, and so is a
 *  combo's time */
let stopped = { from: 0, until: 0 };

/**
 * A word of this device was right, before SÚPER LEXIO (BABEL, with
 * Racha or Crescendo, in it too): the line at the bar's
 * foot starts emptying, and if it still had some left it is a combo (the word
 * fills more: modes/arcade/lexio, counted there): what its stamp says, and a
 * shine. Meant to be quiet (the user).
 */
export function lexioQuick(input: HTMLElement): string | undefined {
  const field = input.closest<HTMLElement>(".lexio-field");
  const line = field?.querySelector(".lexio-bar__quick");
  // (LexioParts: how long it lasts; none: no combos any more)
  const ms = Number(field?.dataset.combo);
  if (!field || !line || !ms) return undefined;
  const now = Date.now();
  const at = last?.field === field ? last.at : undefined;
  const quick =
    at !== undefined && isCombo(at + Math.max(0, Math.min(now, stopped.until) - Math.max(at, stopped.from)), now, ms);
  last = { field, at: now };
  line.getAnimations().forEach((a) => a.cancel());
  line.animate([{ transform: "none" }, { transform: "scaleX(0)" }], {
    duration: ms,
    delay: Math.max(0, stopped.until - now),
    fill: "backwards",
  });
  if (!quick) return undefined;
  shine(field, 600);
  return i18n.t("arcade.combo");
}

/** The sign came in: the line waits `ms` for it to go */
export function lexioStops(field: HTMLElement | null, ms: number) {
  const now = Date.now();
  stopped = { from: now, until: now + ms };
  field
    ?.querySelector(".lexio-bar__quick")
    ?.getAnimations()
    .forEach((a) => {
      if (a.playState !== "running") return;
      a.pause();
      setTimeout(() => a.playState === "paused" && a.play(), ms);
    });
}

export function lexioArrives(field: HTMLElement | null, isSuper: boolean) {
  const tag = field?.querySelector<HTMLElement>(`[data-lexio-tag="${isSuper ? 2 : 1}"]`);
  const at = tag?.getBoundingClientRect();
  if (!field || !tag || !at?.width) return;
  tag.animate(
    [
      { transform: "scale(0.6)" },
      { transform: "scale(1.45) rotate(-8deg)", offset: 0.45 },
      { transform: "none" },
    ],
    { duration: 600, easing: "cubic-bezier(0.34, 1.5, 0.64, 1)" },
  );
  shine(field, 800);
  BITS.forEach(([x, up], i) => {
    const bit = document.createElement("span");
    bit.className = "answer-fx answer-fx--bit";
    bit.setAttribute("aria-hidden", "true");
    bit.style.background = YELLOWS[i % YELLOWS.length];
    bit.style.left = `${at.left + at.width / 2}px`;
    bit.style.top = `${at.top}px`;
    document.body.appendChild(bit);
    const animation = bit.animate(
      [
        { transform: "none", opacity: 1 },
        {
          transform: `translate(${x * 0.7}px, ${-up}px) rotate(${i * 50}deg)`,
          opacity: 1,
          offset: 0.45,
          easing: "ease-in",
        },
        { transform: `translate(${x}px, 25px) rotate(${i * 90}deg)`, opacity: 0 },
      ],
      { duration: 1000, easing: "ease-out", fill: "both" },
    );
    animation.onfinish = animation.oncancel = () => bit.remove();
  });
  document.querySelectorAll(".selectedWord .selectedLetter").forEach((letter, i) =>
    letter.animate([{ translate: "0 0" }, { translate: "0 -0.7rem" }, { translate: "0 0" }], {
      duration: 380,
      delay: i * 60,
      easing: "ease-out",
    }),
  );
}
