import { useTranslation } from "react-i18next";

import BabelPanel from "./BabelPanel";
import type { DailyChallenge, DailyResult } from "../types/DailyChallenge";

interface Props {
  challenge: DailyChallenge | null;
  /** The player's game that counts, if they have played it */
  result: DailyResult | null;
}

/**
 * Daily challenge menu: what today's challenge brings (its difficulty,
 * letters, words to find, time and challenges), like BABEL's next floor.
 * Still loading: the same box with dashes.
 */
export default function DailyChallengeInfo({ challenge, result }: Props) {
  const { t } = useTranslation();
  const mechanics = challenge?.board.mechanics ?? [];
  const dash = "–";

  const cells = [
    // Desktop: the difficulty is one more cell (phones: on top, bigger)
    {
      key: `difficulty ${challenge ? `is-${challenge.difficulty}` : ""}`,
      label: t("dailyChallenge.info.difficulty"),
      value: challenge ? t(`difficulties.${challenge.difficulty}`) : dash,
    },
    {
      key: "letters",
      label: t("dailyChallenge.info.letters"),
      value: challenge ? `${challenge.board.word.length}` : dash,
    },
    {
      key: "words",
      label: t("dailyChallenge.info.words"),
      value: challenge ? challenge.board.words.length : dash,
    },
    {
      key: "time",
      label: t("dailyChallenge.info.time"),
      value: challenge
        ? `${challenge.time_seconds} ${t("common.seconds")}`
        : dash,
    },
  ];

  return (
    <BabelPanel
      tone="green"
      label={
        challenge
          ? t("dailyChallenge.challengeNumber", {
              number: challenge.challenge_number,
            })
          : t("dailyChallenge.todayChallenge")
      }
      className="babel-next-panel daily-info-panel"
    >
      <span
        className={`daily-info-panel__difficulty ${
          challenge ? `is-${challenge.difficulty}` : ""
        }`}
      >
        <small>{t("dailyChallenge.info.difficulty")}</small>
        {/* In its colour, like its button (estándar, difícil, experto) */}
        <b className="daily-info-panel__level">
          {challenge
            ? t(`difficulties.${challenge.difficulty}`)
            : t("dailyChallenge.info.loading")}
        </b>
      </span>
      <dl className="babel-next-panel__grid daily-info-panel__grid">
        {cells.map((c) => (
          <div key={c.key} className={`babel-next-panel__cell is-${c.key}`}>
            <dt>{c.label}</dt>
            <dd>{c.value}</dd>
          </div>
        ))}
      </dl>
      {/* Today's challenges: just their chips, in a row */}
      {challenge && (
        <div className="daily-info-panel__chips">
          {mechanics.length === 0 ? (
            <span className="daily-info-panel__none">
              {t("dailyChallenge.info.noChallenges")}
            </span>
          ) : (
            mechanics.map((key) => (
              <span key={key} className={`mechanic-chip mechanic-chip--${key}`}>
                {t(`mechanicChips.${key}.long`)}
              </span>
            ))
          )}
        </div>
      )}
      {result && (
        <p className="daily-info-panel__result">
          {t("dailyChallenge.yourResult", {
            points: result.score,
            place: result.place,
            players: result.players,
          })}
          <small>{t("dailyChallenge.retryNote")}</small>
        </p>
      )}
    </BabelPanel>
  );
}
