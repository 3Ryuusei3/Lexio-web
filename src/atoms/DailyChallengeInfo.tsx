import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "./BabelPanel";
import useLanguageWords from "../hooks/useLanguageWords";
import { boardSpecAt } from "../modes/infinite";
import { canFormWord, countLetters } from "../utils";
import type DailyChallenge from "../types/DailyChallenge";

/** Today's challenges, in the order they are listed */
const MECHANICS = [
  ["fake", "has_fake_letter"],
  ["hidden", "has_hidden_letter"],
  ["dark", "has_dark_mode"],
  ["still", "has_still_mode"],
  ["first", "has_first_letter"],
] as const;

interface Props {
  challenge: DailyChallenge | null;
  alreadyPlayed: boolean;
}

/**
 * Daily challenge menu: what today's challenge brings (its difficulty,
 * letters, words to find, time and challenges), like BABEL's next floor.
 * Still loading: the same box with dashes.
 */
export default function DailyChallengeInfo({ challenge, alreadyPlayed }: Props) {
  const { t, i18n } = useTranslation();
  const { words } = useLanguageWords(challenge?.difficulty ?? "easy");

  // Words to find: the ones the game will ask for (same rule as the round)
  const wordCount = useMemo(() => {
    if (!challenge) return null;
    const [minLen, maxLen] = boardSpecAt(1, i18n.language).wordLength;
    const letters = countLetters(challenge.word);
    return words.filter(
      (w) =>
        w.length >= minLen &&
        w.length <= maxLen &&
        canFormWord(countLetters(w), letters),
    ).length;
  }, [challenge, words, i18n.language]);

  const mechanics = challenge
    ? MECHANICS.filter(([, field]) => challenge[field]).map(([key]) => key)
    : [];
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
      value: challenge ? `${challenge.word.length}` : dash,
    },
    {
      key: "words",
      label: t("dailyChallenge.info.words"),
      value: wordCount ?? dash,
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
        {challenge
          ? t(`difficulties.${challenge.difficulty}`)
          : t("dailyChallenge.info.loading")}
      </span>
      <dl className="babel-next-panel__grid daily-info-panel__grid">
        {cells.map((c) => (
          <div key={c.key} className={`babel-next-panel__cell is-${c.key}`}>
            <dt>{c.label}</dt>
            <dd>{c.value}</dd>
          </div>
        ))}
      </dl>
      <div className="daily-info-panel__challenges">
        <span className="daily-info-panel__subtitle">
          {t("dailyChallenge.info.challenges")}
        </span>
        {challenge && mechanics.length === 0 && (
          <span className="daily-info-panel__none">
            {t("dailyChallenge.info.noChallenges")}
          </span>
        )}
        {mechanics.length > 0 && (
          <ul className="daily-info-panel__list">
            {mechanics.map((key) => (
              <li key={key}>
                <span className={`mechanic-chip mechanic-chip--${key}`}>
                  {t(`mechanicChips.${key}.long`)}
                </span>
                <span className="daily-info-panel__desc">
                  {t(`dailyChallenge.info.desc.${key}`)}
                </span>
              </li>
            ))}
          </ul>
        )}
        {!challenge && <span className="daily-info-panel__none">{dash}</span>}
      </div>
      <span className="babel-next-panel__tag daily-info-panel__tag">
        {alreadyPlayed
          ? t("dailyChallenge.info.played")
          : t("dailyChallenge.info.oneRound")}
      </span>
    </BabelPanel>
  );
}
