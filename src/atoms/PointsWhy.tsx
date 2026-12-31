/**
 * Why a word gave more or less than another (chosen by the user among
 * mock-ups): a tapped word's letters and everything that added or took
 * points, one line each; or (`ALL`) the whole round's words by reason, each
 * with a bar of what it weighs and its words a tap away.
 *
 * On a computer it takes the place of the words, in their own box
 * (`inline`); on a phone, in a drawer at the foot of the screen.
 * ‹ › (the arrow keys, a swipe) go to the word before / after, as in the
 * history (both asked for by the user).
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";

import { getLanguageConstants } from "../constant";
import { reasonTotals, reasonsOf, type ReasonTotal } from "../domain/wordReasons";
import useSwipe from "../hooks/useSwipe";
import { usePlayLanguage } from "../i18n/playLanguage";
import useFloorGuard from "../modes/babel/useFloorGuard";
import useBabelStore from "../store/useBabelStore";
import type { WordScore, WordScores } from "../types/WordScore";
import { getDictionaryUrl } from "../utils";
import releaseFocus from "../utils/releaseFocus";
import { formatMultiplier } from "./BabelCard";
import BackArrow from "./BackArrow";
import Chevron from "./Chevron";
import Drawer from "./Drawer";
import { useEscape } from "./Modal";
import { ALL } from "./pointsWhyView";
import ReasonSign from "./ReasonSign";

const signed = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n).toLocaleString("es-ES")}`;

/** What a reason is called and, in a few words, why it gave points */
function useReasonTexts() {
  const { t, i18n } = useTranslation();
  const cards = useBabelStore((s) => s.cards);
  const { level } = useFloorGuard();
  const own = (id: string) => i18n.exists(`wordPoints.why.${id}`);
  return {
    name: (id: string, times?: number) =>
      (id === "goldTile"
        ? t("arcade.rules.goldTile.name")
        : id === "bossGuard" && level < 2
          ? t(`wordPoints.why.guard${level}`)
          : own(id)
          ? t(`wordPoints.why.${id}`)
          : t(`babel.cards.${id}.name`)) + (times && times !== 1 ? ` ×${formatMultiplier(times)}` : ""),
    detail: (id: string) => {
      if (own(`${id}Detail`)) return t(`wordPoints.why.${id}Detail`);
      const card = cards.find((c) => c.id === id);
      const texts = [
        card && (card.power ?? 1) < 1 ? "descHalf" : "",
        card?.upgraded ? "descUp" : "",
        "desc",
      ].filter(Boolean);
      const key = texts.map((k) => `babel.cards.${id}.${k}`).find((k) => i18n.exists(k));
      return key ? t(key) : "";
    },
  };
}

/** The word, that is the link to its dictionary entry (asked for by the
 *  user, instead of a button) */
function WordName({ word }: { word: string }) {
  const { t } = useTranslation();
  const language = usePlayLanguage();
  return (
    <a
      className="word-why__name"
      href={getDictionaryUrl(word, language)}
      target="_blank"
      rel="noreferrer"
      title={t("wordPoints.why.meaning")}
    >
      {word.toUpperCase()}
      <Chevron width={4} />
    </a>
  );
}

/** One word: its tiles, its reasons (more than two, on a computer, in two
 *  columns) and its total */
function WordCard({ word, score, inline }: { word: string; score: WordScore; inline: boolean }) {
  const { t } = useTranslation();
  const language = usePlayLanguage();
  const points = getLanguageConstants(language).POINTS_PER_LETTER as Record<string, number>;
  const { name, detail } = useReasonTexts();
  const reasons = reasonsOf(score);
  return (
    <>
      <div className="word-why__side">
        {inline && <WordName word={word} />}
        <p className="word-why__tiles" style={{ "--letters": word.length } as React.CSSProperties} aria-hidden="true">
          {[...word].map((l, i) => (
            <span key={i} className={`${score.g || score.o?.includes(i) ? "is-gold" : ""} ${score.x?.includes(i) ? "is-x" : ""}`}>
              {l.toUpperCase()}
              <small>{points[l] ?? 0}</small>
            </span>
          ))}
        </p>
      </div>
      <div className={`word-why__sum ${reasons.length > 2 ? "is-wide" : ""}`}>
        <ul className="word-why__lines">
          {reasons.map(([id, n, times], i) => (
            <li key={i}>
              <ReasonSign id={id} />
              <span>
                {name(id, times)}
                {id !== "letters" && detail(id) && <small>{detail(id)}</small>}
              </span>
              <b className={n < 0 ? "is-minus" : ""}>{signed(n)}</b>
            </li>
          ))}
        </ul>
        <p className="points-bar word-why__total">
          <span>{t("wordPoints.why.word")}</span>
          <b>{score.p.toLocaleString("es-ES")}</b>
        </p>
      </div>
    </>
  );
}

/** A reason in the whole round: its sign, how much it weighs beside the others
 *  and its points. With more than one word, «6 PALABRAS» opens them under it */
function ReasonRow({ reason, most, open, onToggle }: {
  reason: ReasonTotal;
  /** The one that weighs the most: a whole bar */
  most: number;
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const { name } = useReasonTexts();
  const row = useRef<HTMLLIElement>(null);
  // (the last ones open under the edge of what scrolls)
  useEffect(() => {
    if (open) row.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);
  const { id, points, words } = reason;
  const many = words.length > 1;
  const line = (
    <>
      <ReasonSign id={id} />
      <span className="word-why__reason">{name(id)}</span>
      <small className="word-why__count">
        {many ? t("wordPoints.why.count", { count: words.length }) : words[0].word.toUpperCase()}
        {many && <Chevron width={4} />}
      </small>
      <span className="word-why__weight" aria-hidden="true">
        <i style={{ width: `${(Math.abs(points) / most) * 100}%` }} />
      </span>
      <b>{signed(points)}</b>
    </>
  );
  return (
    <li ref={row} className={`${points < 0 ? "is-minus" : ""} ${open ? "is-open" : ""}`}>
      {many ? (
        <button
          type="button"
          className="word-why__row"
          aria-expanded={open}
          onClick={(e) => {
            onToggle();
            releaseFocus(e);
          }}
        >
          {line}
        </button>
      ) : (
        <div className="word-why__row">{line}</div>
      )}
      {open && (
        <p className="word-why__words">
          {[...words]
            .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
            .map((w) => (
              <span key={w.word}>
                {w.word.toUpperCase()} <b>{signed(w.points)}</b>
              </span>
            ))}
        </p>
      )}
    </li>
  );
}

/** All of them, by reason: what added and, apart, what took points away, each
 *  with its sum; with nothing taken, one list without titles */
function AllCard({ scores }: { scores: WordScores }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const totals = reasonTotals(scores);
  const adds = totals.adds.filter((r) => r.points > 0);
  const { takes } = totals;
  const most = Math.max(1, ...[...adds, ...takes].map((r) => Math.abs(r.points)));
  const total = Object.values(scores).reduce((n, s) => n + s.p, 0);
  const group = (list: ReasonTotal[], title: string) => (
    <section className={list === takes ? "is-minus" : ""}>
      {takes.length > 0 && (
        <h3>
          {title} <b>{signed(list.reduce((n, r) => n + r.points, 0))}</b>
        </h3>
      )}
      <ul>
        {list.map((r) => (
          <ReasonRow
            key={r.id}
            reason={r}
            most={most}
            open={open === r.id}
            onToggle={() => setOpen(open === r.id ? null : r.id)}
          />
        ))}
      </ul>
    </section>
  );
  return (
    <div className="word-why__sum">
      <div className="word-why__sides">
        {group(adds, t("wordPoints.why.adds"))}
        {takes.length > 0 && group(takes, t("wordPoints.why.takes"))}
      </div>
      <p className="points-bar word-why__total">
        <span>{t("wordPoints.why.words")}</span>
        <b>{total.toLocaleString("es-ES")}</b>
      </p>
    </div>
  );
}

/** On a computer the words' box is as tall as its screen leaves it: when a
 *  word doesn't fit, it goes beside its tiles (`is-tight`) and, if that's not
 *  enough, its reasons lose their small print (`is-bare`) */
const TIGHTER = ["is-tight", "is-bare"];

function useFitWord(box: RefObject<HTMLDivElement>, view: string) {
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const lines = el.querySelector(".word-why__sum > .word-why__lines, .word-why__sides");
      el.classList.remove(...TIGHTER);
      if (!lines) return;
      // (all of them: no small print to lose)
      const steps = view === ALL ? TIGHTER.slice(0, 1) : TIGHTER;
      for (const step of steps) {
        if (lines.scrollHeight <= lines.clientHeight + 1) return;
        el.classList.add(step);
      }
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [box, view]);
}

export default function PointsWhy({
  view,
  words,
  scores,
  inline,
  onView,
}: {
  /** A word, or `ALL` */
  view: string;
  /** The words with points, in the board's order: ‹ › go through them */
  words: string[];
  scores: WordScores;
  /** In the words' own box, not in a window */
  inline: boolean;
  /** null: back to the words */
  onView: (view: string | null) => void;
}) {
  const { t } = useTranslation();
  const at = words.indexOf(view);
  const to = (step: -1 | 1) => (at < 0 ? undefined : words[at + step]);
  const go = (step: -1 | 1) => {
    const word = to(step);
    if (word) onView(word);
  };
  const swipe = useSwipe(go);
  const box = useRef<HTMLDivElement>(null);
  useFitWord(box, view);

  // Before the page's own keys (← → change of screen between rounds), unless
  // another window is over it (it can be inside one: BabelFloorWindow)
  const latest = useRef(go);
  latest.current = go;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const top = [...document.querySelectorAll(".modal.open, .ob, .ob-cover")].pop();
      if (inline && top && !top.contains(box.current)) return;
      if (e.key === "ArrowLeft") latest.current(-1);
      else if (e.key === "ArrowRight") latest.current(1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [inline]);
  // (a window has its own)
  useEscape(() => onView(null), inline);

  const isAll = view === ALL;
  const title = isAll ? t("wordPoints.why.title") : view.toUpperCase();
  const arrow = (step: -1 | 1) => (
    <button
      type="button"
      className="btn btn--ghost btn--xs word-why__nav"
      disabled={!to(step)}
      onClick={() => go(step)}
      aria-label={t(step < 0 ? "wordPoints.why.prev" : "wordPoints.why.next")}
    >
      <Chevron back={step < 0} className="history__chevron" />
    </button>
  );
  const card = (
    <div className="word-why__card" {...(isAll ? {} : swipe)}>
      {isAll ? <AllCard scores={scores} /> : <WordCard word={view} score={scores[view]} inline={inline} />}
    </div>
  );
  // (one word alone: nowhere to go)
  const arrows = !isAll && words.length > 1 && (
    <>
      {arrow(-1)}
      <span className="word-why__at">{t("wordPoints.why.at", { n: at + 1, total: words.length })}</span>
      {arrow(1)}
    </>
  );
  const className = `babel-floor-detail word-why ${isAll ? "word-why--all" : ""}`;
  return inline ? (
    <div ref={box} className={`${className} word-why--inline`} role="group" aria-label={title}>
      <div className="word-why__head">
        <button type="button" className="btn btn--ghost btn--xs word-why__back" onClick={() => onView(null)}>
          <BackArrow />
          {t("wordPoints.why.back")}
        </button>
        {isAll && <h2 className="highlight word-why__title">{title}</h2>}
        {arrows}
      </div>
      {card}
    </div>
  ) : (
    <Drawer
      className={className}
      title={title}
      heading={isAll ? undefined : <WordName word={view} />}
      onClose={() => onView(null)}
      foot={arrows}
    >
      {card}
    </Drawer>
  );
}
