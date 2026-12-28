import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

import Word from "../types/Word";
import useGameFields from "../store/useGameFields";
import { getDictionaryUrl } from "../utils";
import Tooltip from "./Tooltip";
import { usePlayLanguage } from "../i18n/playLanguage";

interface WordListDisplayProps {
  lastLevelWords: Word[];
  columns: number;
  /** Multiplayer: words guessed by this player get their own colour */
  playerName?: string;
  /** Instead of "ÚLTIMAS PALABRAS" */
  title?: string;
  /** The "i" (tapping a word opens its meaning); false: none */
  info?: boolean;
  /** Mark the others' words (guessedByName ≠ playerName) whoever looks */
  showOthers?: boolean;
  /** Found words that gave no points: crossed out (SPRINT's groups) */
  uncounted?: string[];
}

/**
 * Last level's words as plain words in columns: found ones lit, the rest
 * muted. Each one opens its dictionary entry (hint under the title).
 */
export default function WordListDisplay({
  lastLevelWords,
  columns,
  playerName,
  title,
  info = true,
  showOthers = false,
  uncounted,
}: WordListDisplayProps) {
  const { t } = useTranslation();
  const playLanguage = usePlayLanguage();
  const { role, hostPlays } = useGameFields("role", "hostPlays");
  const rows = Math.max(1, Math.ceil(lastLevelWords.length / columns));
  // The columns' longest words, one beside the other: how many letters the
  // width has to hold (BABEL's summary sizes them with it, babel.scss)
  const letters = Array.from({ length: columns }, (_, c) =>
    Math.max(0, ...lastLevelWords.slice(c * rows, (c + 1) * rows).map((w) => w.word.length)),
  ).reduce((sum, n) => sum + n, 0);
  // Someone else's words in white only for those who play (a host's main
  // screen shows every found word the same)
  const markOthers =
    !!playerName && (showOthers || role === "player" || hostPlays);

  return (
    <div className="v-section score__container--box word-review pos-rel">
      <p>{title ?? t("common.lastWords")}</p>
      {/* What tapping a word does (RAE), on hover / tap */}
      {info && (
        <Tooltip message={t("game.wordMeaningHint")}>
          <div className="info-icon">i</div>
        </Tooltip>
      )}
      <ul
        className="word-review__list"
        style={
          {
            "--wordlist-rows": rows,
            "--review-letters": Math.max(1, letters),
            "--wordlist-columns": columns,
          } as React.CSSProperties
        }
      >
        {lastLevelWords.map((word, index) => {
          const isOther =
            markOthers &&
            word.guessed &&
            !!word.guessedByName &&
            word.guessedByName !== playerName;
          return (
            <li key={`${index}-${word.word}`}>
              <Link
                className={`word-review__word ${word.guessed ? (isOther ? "is-other" : "is-found") : "is-missed"} ${uncounted?.includes(word.word) ? "is-uncounted" : ""}`}
                to={getDictionaryUrl(word.word, playLanguage)}
                target="_blank"
                rel="noreferrer"
                title={t("game.wordMeaning")}
              >
                {word.word.toUpperCase()}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
