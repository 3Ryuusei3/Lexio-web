/**
 * A round's words with what each one gave, in the order of the board (by
 * length, by columns), so they are where they were while playing. Found
 * ones in a tile with their points; the missed ones in their place, only
 * outlined and with no number. Nothing says MODO LEXIO (its points are in
 * the number): a tag took the room a long word needs (asked for by the user).
 * Tapped, a found word tells why it gave its points and the title, where
 * they all come from (PointsWhy; from there, the dictionary), on a computer
 * in this same box and on a phone at its foot; a missed one
 * opens its dictionary entry. They come in one after another with their
 * final points (counting each reason in turn wasn't understood).
 */
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";

import { usePlayLanguage } from "../i18n/playLanguage";
import type Word from "../types/Word";
import type { WordScores } from "../types/WordScore";
import useGameFields from "../store/useGameFields";
import useMobileLayout from "../hooks/useMobileLayout";
import { getDictionaryUrl } from "../utils";
import releaseFocus from "../utils/releaseFocus";
import BabelPanel from "./BabelPanel";
import Chevron from "./Chevron";
import CountUp from "./CountUp";
import { ALL, hasReasons } from "./pointsWhyView";
import "../pointsWords.scss";

const PointsWhy = lazy(() => import("./PointsWhy"));

export default function PointsWords({
  words,
  scores,
  total,
  prefix,
  playerName,
  counting = false,
  shown = true,
  columns: wanted = 3,
  showOthers = false,
  uncounted,
  settled = true,
  why = false,
  view: viewOf,
  onView,
}: {
  words: Word[];
  /** What each found word gave (none: an older game, only the words) */
  scores?: WordScores;
  /** What they all gave */
  total?: number;
  /** Before the title ("NIVEL 9") */
  prefix?: string;
  /** Rooms: mine in yellow, the others' in white */
  playerName?: string;
  /** The words come in one after another */
  counting?: boolean;
  /** Not yet: its room is kept */
  shown?: boolean;
  /** Computers: how many columns */
  columns?: number;
  /** Others' words apart, whoever this device is (the history) */
  showOthers?: boolean;
  /** Found, but they gave no points (SPRINT's groups) */
  uncounted?: string[];
  /** The screen is done counting (until then, a tap only skips it) */
  settled?: boolean;
  /** Tapped, they tell where their points come from (INFINITO, BABEL) */
  why?: boolean;
  /** What it tells, if something else opens it too (the sum's first line) */
  view?: string | null;
  onView?: (view: string | null) => void;
}) {
  const { t } = useTranslation();
  const language = usePlayLanguage();
  const isMobile = useMobileLayout();
  const { role, hostPlays } = useGameFields("role", "hostPlays");
  // (the narrowest phones: a nine letter word and its points need half)
  const columns = isMobile && window.innerWidth < 350 ? 2 : isMobile ? 3 : wanted;
  const rows = Math.max(1, Math.ceil(words.length / columns));
  // Phones: each column as wide as its fullest tile asks for: the word and
  // its number (in letters, more or less)
  const room = (w: Word) => {
    const s = w.guessed ? scores?.[w.word] : undefined;
    return w.word.length + (s ? 0.75 + String(s.p).length : 0) + 1.5;
  };
  const widths = Array.from({ length: columns }, (_, c) =>
    Math.max(6, ...words.slice(c * rows, (c + 1) * rows).map(room)),
  );
  const found = words.filter((w) => w.guessed).length;
  const markOthers = !!playerName && (showOthers || role === "player" || hostPlays);
  const tells = why && shown && settled;
  const reasons = hasReasons(scores);
  const scored = words.filter((w) => w.guessed && scores?.[w.word]).map((w) => w.word);
  const [own, setOwn] = useState<string | null>(null);
  const view = onView ? (viewOf ?? null) : own;
  const setView = onView ?? setOwn;
  const open = view && scores && (view === ALL || scored.includes(view)) ? view : null;
  const title =
    found === words.length
      ? t("wordPoints.all", { n: found })
      : t("wordPoints.some", { n: found, total: words.length });

  return (
    <BabelPanel
      className={`points-words ${counting ? "is-counting" : ""} ${shown ? "" : "is-pending"} ${open && !isMobile ? "is-told" : ""}`}
      label={
        <Title onOpen={tells && reasons ? () => setView(open === ALL ? null : ALL) : undefined} name={t("wordPoints.why.open")}>
          {prefix && `${prefix} · `}
          {title}
          {!!total && (
            <>
              {" · "}
              {shown ? <CountUp to={total} instant={!counting} ms={700} signed /> : "+0"}
            </>
          )}
        </Title>
      }
    >
      <ul
        className="points-words__list"
        style={
          {
            "--rows": rows,
            gridTemplateColumns: isMobile
              ? widths.map((n) => `minmax(0, ${n}fr)`).join(" ")
              : `repeat(${columns}, minmax(0, 1fr))`,
          } as React.CSSProperties
        }
      >
        {words.map((w, i) => {
          const s = w.guessed ? scores?.[w.word] : undefined;
          const other = markOthers && w.guessed && !!w.guessedByName && w.guessedByName !== playerName;
          const look = !w.guessed ? "is-missed" : s?.g ? "is-golden" : other ? "is-other" : "is-found";
          const className = `points-words__word ${look} ${uncounted?.includes(w.word) ? "is-uncounted" : ""} ${
            s?.p === 0 ? "is-zero" : ""
          }`;
          if (s && why)
            return (
              <li key={`${i}-${w.word}`} style={{ "--i": i } as React.CSSProperties}>
                <button
                  type="button"
                  className={className}
                  onClick={tells ? (e) => (releaseFocus(e), setView(w.word)) : undefined}
                  aria-haspopup="dialog"
                >
                  <span>{w.word.toUpperCase()}</span>
                  <b>{s.p}</b>
                </button>
              </li>
            );
          return (
            <li key={`${i}-${w.word}`} style={{ "--i": i } as React.CSSProperties}>
              <a
                className={className}
                href={getDictionaryUrl(w.word, language)}
                target="_blank"
                rel="noreferrer"
                title={t("game.wordMeaning")}
              >
                <span>{w.word.toUpperCase()}</span>
                {s && <b>{s.p}</b>}
              </a>
            </li>
          );
        })}
      </ul>
      <Suspense fallback={null}>
        {open && scores && <PointsWhy view={open} words={scored} scores={scores} inline={!isMobile} onView={setView} />}
      </Suspense>
    </BabelPanel>
  );
}

/** The box's title; with an arrow, it opens where the points come from */
function Title({ onOpen, name, children }: { onOpen?: () => void; name: string; children: React.ReactNode }) {
  return onOpen ? (
    <button type="button" className="points-words__title" onClick={(e) => (releaseFocus(e), onOpen())} title={name} aria-haspopup="dialog">
      {children}
      <Chevron width={4.5} />
    </button>
  ) : (
    <>{children}</>
  );
}
