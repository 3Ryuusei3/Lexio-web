import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "./BabelPanel";
import useLanguageWords from "../hooks/useLanguageWords";
import { boardSpecAt } from "../modes/infinite";
import { canFormWord, countLetters } from "../utils";
import type DailyChallenge from "../types/DailyChallenge";
import { dailyHasLightning } from "../utils/dailyLightning";
import { usePlayLanguage } from "../i18n/playLanguage";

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
}

/**
 * Daily challenge menu: what today's challenge brings (its difficulty,
 * letters, words to find, time and challenges), like BABEL's next floor.
 * Still loading: the same box with dashes.
 */
export default function DailyChallengeInfo({ challenge }: Props) {
  const { t } = useTranslation();
  const playLanguage = usePlayLanguage();
  const { words } = useLanguageWords(challenge?.difficulty ?? "easy");

  // Words to find: the ones the game will ask for (same rule as the round)
  const wordCount = useMemo(() => {
    // (the dictionary may still be loading: dashes until then)
    if (!challenge || words.length === 0) return null;
    const [minLen, maxLen] = boardSpecAt(1, playLanguage).wordLength;
    const letters = countLetters(challenge.word);
    return words.filter(
      (w) =>
        w.length >= minLen &&
        w.length <= maxLen &&
        canFormWord(countLetters(w), letters),
    ).length;
  }, [challenge, words, playLanguage]);

  const mechanics = challenge
    ? [
        ...MECHANICS.filter(([, field]) => challenge[field]).map(([key]) => key as string),
        ...(dailyHasLightning(challenge) ? ["lightning"] : []),
      ]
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
    </BabelPanel>
  );
}
