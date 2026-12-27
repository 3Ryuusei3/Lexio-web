/**
 * A board's words in a window: every word it had, the player's in yellow,
 * the others' in blue, the missed ones grey. ‹ › (and the arrow keys) go to
 * the board before / after without closing it. The history's and SPRINT's
 * end's.
 */
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import closeIcon from "../assets/close.svg";
import { loadWordList, type WordListKey } from "../data/wordLists";
import { computePossibleWords } from "../hooks/useRoomSync";
import useMobileLayout from "../hooks/useMobileLayout";
import WordListDisplay from "./WordListDisplay";

export default function BoardModal({
  title,
  points,
  onPrev,
  onNext,
  onClose,
  children,
}: {
  title: string;
  /** Under the title: what it scored */
  points?: ReactNode;
  /** null: there is none that way */
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") onPrev?.();
      else if (e.key === "ArrowRight") onNext?.();
      else if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onPrev, onNext, onClose]);

  const nav = (dir: -1 | 1) => {
    const go = dir < 0 ? onPrev : onNext;
    return (
      <button
        type="button"
        className="btn btn--xs history-board-modal__nav"
        disabled={!go}
        onClick={() => go?.()}
        aria-label={t(dir < 0 ? "history.prev" : "history.next")}
      >
        <svg viewBox="0 0 24 24" className="history__chevron" aria-hidden="true">
          <path d={dir < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
        </svg>
      </button>
    );
  };

  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className={`modal__content history-board-modal ${isMobile ? "history-board-modal--screen" : ""}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        {!isMobile && (
          <button
            type="button"
            className="modal__close btn btn--lost btn--xs"
            onClick={onClose}
            aria-label={t("common.close")}
          >
            <img src={closeIcon} alt="" width={16} height={16} />
          </button>
        )}
        <div className="history-board-modal__head">
          {!isMobile && nav(-1)}
          <div className="history-board-modal__title">
            <h2 className="modal__title">{title}</h2>
            {points && <p className="history-board-modal__points">{points}</p>}
          </div>
          {!isMobile && nav(1)}
        </div>
        {children}
        {/* Phones: the window is a screen, its buttons at the foot, big */}
        {isMobile && (
          <div className="history-board-modal__bar">
            {nav(-1)}
            <button type="button" className="btn btn--ghost history-board-modal__close" onClick={onClose}>
              {t("common.close")}
            </button>
            {nav(1)}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/**
 * The daily challenge's board: its word and every word it had (from the
 * dictionary of its difficulty, loaded on demand), the ones found lit up.
 * Older games kept no words: then only the board's list.
 */
export function WordsBoard({
  word,
  difficulty,
  language,
  mine,
  others = [],
  boardWords,
  mineLabel,
}: {
  word: string;
  difficulty?: string;
  language: string;
  /** The player's words (yellow) */
  mine: string[] | null;
  /** Other players' words (blue) */
  others?: string[];
  /** The board's words, when they're known (SPRINT's end): nothing to load */
  boardWords?: string[];
  /** What the yellow ones are (the admin: they aren't «yours») */
  mineLabel?: string;
}) {
  const { t } = useTranslation();
  const [loaded, setAll] = useState<string[] | null>(null);
  const all = boardWords ?? loaded;

  const known = !!boardWords;
  useEffect(() => {
    if (known) return;
    let alive = true;
    const d = ["kids", "easy", "medium", "hard"].includes(difficulty ?? "")
      ? difficulty
      : "medium";
    const key = `${language === "en" ? "en" : "es"}-${d}` as WordListKey;
    loadWordList(key)
      .then((list) => alive && setAll(computePossibleWords(word, list)))
      .catch(() => alive && setAll([]));
    return () => {
      alive = false;
    };
  }, [word, difficulty, language, known]);

  const got = new Set((mine ?? []).map((w) => w.toLowerCase()));
  const theirs = new Set(others.map((w) => w.toLowerCase()));
  // (words found that the dictionary no longer has still show)
  const words = all
    ? [...new Set([...all, ...got, ...theirs])].sort(
        (a, b) => a.length - b.length || a.localeCompare(b),
      )
    : [];
  if (all === null)
    return <p className="friends-empty">{t("history.loading")}</p>;
  // The game's own list of last words: the board's word on top, three
  // columns; the player's in yellow, the others' in blue, the rest grey
  // (older games kept none: all as missed)
  return (
    <div className="history-board">
      <WordListDisplay
        columns={3}
        title={word.toUpperCase()}
        info={false}
        playerName="me"
        showOthers
        lastLevelWords={words.map((w) => ({
          word: w,
          guessed: got.has(w) || theirs.has(w),
          guessedByName: got.has(w) ? "me" : "other",
        }))}
      />
      <WordsLegend others={theirs.size > 0} mine={mineLabel} />
    </div>
  );
}

/** What each colour of a board's words is */
export function WordsLegend({ others, mine }: { others: boolean; mine?: string }) {
  const { t } = useTranslation();
  return (
    <ul className="history-board__legend">
      <li className="is-found">{mine ?? t("history.legendMine")}</li>
      {others && <li className="is-other">{t("history.legendOthers")}</li>}
      <li className="is-missed">{t("history.legendMissed")}</li>
    </ul>
  );
}
