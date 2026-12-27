/** SPRINT's end, alone and COOPERATIVO: the levels played. SprintPoints,
 *  what each one gave; SprintLevels, a list where each opens its words: on
 *  phones in a window, on a computer in the list's place
 *  (SprintLevelWords) */
import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import BoardModal, { WordsBoard, WordsLegend } from "../../atoms/BoardModal";
import WordListDisplay from "../../atoms/WordListDisplay";
import { getPlayLanguage } from "../../i18n/playLanguage";
import useMobileLayout from "../../hooks/useMobileLayout";
import useGameStore from "../../store/useGameStore";
import useSprintStore from "../../store/useSprintStore";
import { countingWords, goldenIn, wordPoints } from "../../modes/sprint/engine";
import { getLanguageConstants } from "../../constant";
import { fmt } from "./parts";

export interface PlayedLevel {
  n: number;
  /** Its board: the letters' word and every word it had */
  word: string;
  words: string[];
  /** Found by me (alone, all) and by the others */
  mine: string[];
  others: string[];
  found: number;
  goal: number;
  points: number;
  bonus: number;
  speed: number;
  /** Words with the golden letter (of those that count), and what it gave */
  goldenWords: number;
  golden: number;
  /** COOPERATIVO: found, but not among the best ones, which are those that count */
  uncounted: string[];
  /** Passed (the last one hardly ever is) */
  done: boolean;
}

/** Without the golden letter's points: they have their own line at the end */
const sumOf = (l: PlayedLevel) => l.points + l.bonus + l.speed;
const totalOf = (l: PlayedLevel) => sumOf(l) + l.golden;

/** The lane's levels, in order */
export function useLevels(): PlayedLevel[] {
  const kind = useSprintStore((s) => s.kind);
  const lane = useSprintStore((s) => s.lane);
  const boards = useSprintStore((s) => s.boards);
  const logs = useSprintStore((s) => s.logs[0]);
  const me = useGameStore((s) => s.playerId);
  const letterPoints = getLanguageConstants(getPlayLanguage()).POINTS_PER_LETTER as Record<string, number>;
  return useMemo(
    () =>
      (logs ?? []).map((log, i) => {
        const n = i + 1;
        const result = lane?.results.find((r) => r.level === n);
        const by = Object.entries(log.p);
        const isMine = (id: string) => kind === "solo" || id === String(me);
        const bonus = result?.bonus ?? 0;
        const speed = result?.speed ?? 0;
        const found = by.flatMap(([, w]) => w);
        const words = boards[i]?.words ?? [];
        const board = { word: log.w, words: words.length ? words : found };
        // (in the order they were found: on equal points the first counts)
        const inOrder = by
          .flatMap(([id, list]) => list.map((word, j) => ({ word, at: log.ts[id]?.[j] ?? 0 })))
          .sort((a, b) => a.at - b.at)
          .map(({ word }) => ({ word, points: wordPoints(word, board, letterPoints) }));
        const counting = countingWords(inOrder, n);
        const gold = goldenIn(counting, board);
        // (the last one, unfinished, isn't in the results)
        const golden = result ? (result.golden ?? 0) : gold.points;
        return {
          n,
          word: log.w,
          words,
          mine: by.filter(([id]) => isMine(id)).flatMap(([, w]) => w),
          others: by.filter(([id]) => !isMine(id)).flatMap(([, w]) => w),
          found: found.length,
          goal: log.g,
          points: log.s - bonus - speed - golden,
          bonus,
          speed,
          goldenWords: gold.count,
          golden,
          uncounted: inOrder.filter((f) => !counting.includes(f)).map((f) => f.word),
          done: !!result,
        };
      }),
    [logs, lane, boards, kind, me, letterPoints],
  );
}

/** The first screen: every level's words, points and bonus, and the score */
export function SprintPoints({ score }: { score: number }) {
  const { t, i18n } = useTranslation();
  const levels = useLevels();
  const coop = useSprintStore((s) => s.kind === "coop");
  const goldenWords = levels.reduce((n, l) => n + l.goldenWords, 0);
  const plus = (v: number) => (v ? `+${fmt(v, i18n.language)}` : "–");
  return (
    <div className="arcade-era-score sprint-points">
      <BabelPanel tone="cyan" label={t(coop ? "sprint.byLevelGroup" : "sprint.byLevel")} className="arcade-era-breakdown">
        <div className="sprint-points__scroll">
          <table className="arcade-era-table arcade-final__table">
            <thead>
              <tr>
                <th scope="col">
                  <span>{t("sprint.colLevel")}</span>
                </th>
                <th scope="col">
                  <span>{t("sprint.words")}</span>
                </th>
                <th scope="col">
                  <span>{t("sprint.points")}</span>
                </th>
                <th scope="col">
                  <span>{t("sprint.colSpeed")}</span>
                </th>
                <th scope="col">
                  <span>{t("sprint.colBonus")}</span>
                </th>
                <th scope="col" className="is-era">
                  <span>{t("arcade.end.colTotal")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {levels.map((l) => (
                <tr key={l.n} className={l.done ? "" : "is-open"}>
                  <th scope="row">
                    {t("sprint.level", { n: l.n })}
                    {!l.done && <small> {t("arcade.end.unfinished")}</small>}
                  </th>
                  <td>
                    {l.found}/{l.goal}
                  </td>
                  <td>{plus(l.points)}</td>
                  <td>{plus(l.speed)}</td>
                  <td>{plus(l.bonus)}</td>
                  <td className="is-era">{fmt(sumOf(l), i18n.language)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="babel-summary__rows arcade-era-prize">
          <li className="babel-row babel-score__line arcade-score__line sprint-points__golden">
            <span className="babel-score__label">
              <span>{t("sprint.goldenWords", { count: goldenWords })}</span>
            </span>
            <b className="babel-score__points">{plus(levels.reduce((n, l) => n + l.golden, 0))}</b>
          </li>
          <li className="babel-row babel-score__line babel-row--total arcade-score__line">
            <span className="babel-score__label">
              <span>{t("arcade.end.finalScore")}</span>
            </span>
            <b className="babel-score__points">{fmt(score, i18n.language)}</b>
          </li>
        </ul>
        {coop && <p className="sprint-points__note">{t("sprint.bestNote")}</p>}
      </BabelPanel>
    </div>
  );
}

/** Computers: a level's words in the list's box, the ranking still beside
 *  it: back on top, the levels before and after at the foot (the keyboard's
 *  arrows too; Esc, back) */
export function SprintLevelWords({
  level,
  last,
  onOpen,
}: {
  level: PlayedLevel;
  /** The last level played */
  last: number;
  onOpen: (n: number | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const { n } = level;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" && n > 1) onOpen(n - 1);
      else if (e.key === "ArrowRight" && n < last) onOpen(n + 1);
      else if (e.key === "Escape") onOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [n, last, onOpen]);
  const step = (dir: -1 | 1) => {
    const to = n + dir;
    return (
      <button
        type="button"
        className="btn btn--xs sprint-words__step"
        disabled={to < 1 || to > last}
        onClick={() => onOpen(to)}
      >
        {dir < 0 && <Chevron dir={-1} />}
        {t("sprint.level", { n: to })}
        {dir > 0 && <Chevron dir={1} />}
      </button>
    );
  };
  return (
    <BabelPanel tone="cyan" label={t("sprint.level", { n })} className="sprint-words">
      <div className="sprint-words__head">
        <button type="button" className="btn btn--xs btn--ghost sprint-words__back" onClick={() => onOpen(null)}>
          <Chevron dir={-1} />
          {t("common.back")}
        </button>
        <strong>{level.word}</strong>
        <span className="sprint-words__points">
          {level.found}/{level.goal} <b>+{fmt(totalOf(level), i18n.language)}</b>
        </span>
      </div>
      <div className="history-board">
        <WordListDisplay
          key={n}
          columns={3}
          title=""
          info={false}
          playerName="me"
          showOthers
          uncounted={level.uncounted}
          lastLevelWords={level.words.map((word) => {
            const mine = level.mine.includes(word);
            return { word, guessed: mine || level.others.includes(word), guessedByName: mine ? "me" : "other" };
          })}
        />
      </div>
      <div className="sprint-words__foot">
        {step(-1)}
        <WordsLegend others={level.others.length > 0} uncounted={level.uncounted.length > 0} />
        {step(1)}
      </div>
    </BabelPanel>
  );
}

const Chevron = ({ dir }: { dir: -1 | 1 }) => (
  <svg viewBox="0 0 24 24" className="history__chevron" aria-hidden="true">
    <path d={dir < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
  </svg>
);

/** The levels, the last one first (where the game ended is what you look
 *  for); a click opens its words, and from there ‹ › to the others */
export default function SprintLevels({
  open,
  onOpen,
}: {
  open: number | null;
  onOpen: (n: number | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const isMobile = useMobileLayout();
  const difficulty = useGameStore((s) => s.gameDifficulty);
  const levels = useLevels();
  const shown = isMobile ? levels.find((l) => l.n === open) : undefined;
  const go = (n: number) => (levels.some((l) => l.n === n) ? () => onOpen(n) : null);
  return (
    <BabelPanel tone="cyan" label={t("sprint.levels")} className="sprint-levels">
      <ol className="sprint-levels__list">
        {[...levels].reverse().map((l) => (
          <li key={l.n}>
            <button type="button" className={`sprint-level ${l.done ? "is-done" : ""}`} onClick={() => onOpen(l.n)}>
              <span className="sprint-level__n">{l.n}</span>
              <span className="sprint-level__word">{l.word}</span>
              <span className="sprint-level__found">
                {l.found}/{l.goal}
              </span>
              <b className="sprint-level__points">+{fmt(totalOf(l), i18n.language)}</b>
              <Chevron dir={1} />
            </button>
          </li>
        ))}
      </ol>
      {shown && (
        <BoardModal
          title={t("sprint.level", { n: shown.n })}
          points={t("history.floorPoints", { points: fmt(totalOf(shown), i18n.language) })}
          onPrev={go(shown.n - 1)}
          onNext={go(shown.n + 1)}
          onClose={() => onOpen(null)}
        >
          <WordsBoard
            key={shown.n}
            word={shown.word}
            difficulty={difficulty}
            language={getPlayLanguage()}
            mine={shown.mine}
            others={shown.others}
            boardWords={shown.words}
            uncounted={shown.uncounted}
          />
        </BoardModal>
      )}
    </BabelPanel>
  );
}
