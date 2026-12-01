import { useTranslation } from "react-i18next";

import { getLanguageConstants } from "../constant";
import BabelTower, { CrownIcon } from "./BabelTower";
import BabelCard from "./BabelCard";
import { Coin, HeartIcon } from "./BabelFloorBar";

interface Slide {
  content: React.ReactNode;
}

/** A word as letter tiles with their points (like the first slides) */
function Tiles({ word }: { word: string }) {
  const { i18n } = useTranslation();
  const { POINTS_PER_LETTER } = getLanguageConstants(i18n.language);
  return (
    <div className="selectedWord">
      {word.split("").map((l, i) => (
        <span key={i} className="selectedLetter">
          {l.toUpperCase()}
          <span className="letterPoints">
            {(POINTS_PER_LETTER as Record<string, number>)[l] ?? 1}
          </span>
        </span>
      ))}
    </div>
  );
}

/** BABEL: the tower, the goal, the cards, coins and shop, lives, boss */
export function BabelInstructions(): Slide[] {
  const { t } = useTranslation();
  return [
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.babel.tower")}</h4>
          <BabelTower floor={1} className="howto-tower" />
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.babel.goal")}</h4>
          <div className="howto-row">
            <span className="howto-chip howto-chip--score">
              {t("howToPlay.babel.points")} <b>48</b>
              <small>/45</small>
            </span>
            <span className="howto-chip howto-chip--climb">{t("howToPlay.babel.climb")} ↑</span>
          </div>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.babel.cards")}</h4>
          <div className="howto-cards">
            <BabelCard cardId="magnet" variant="wide" />
            <BabelCard cardId="mirror" variant="wide" />
          </div>
          <p className="howto-note">{t("howToPlay.babel.cardsRoom")}</p>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.babel.coins")}</h4>
          <div className="howto-row">
            <span className="howto-chip howto-chip--coins">
              <Coin /> +3
            </span>
            <span className="howto-chip howto-chip--shop">{t("howToPlay.babel.shop")}</span>
            <span className="howto-chip howto-chip--event">{t("howToPlay.babel.event")}</span>
          </div>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.babel.lives")}</h4>
          <div className="howto-row">
            <span className="howto-chip howto-chip--life">
              <HeartIcon /> 1
            </span>
          </div>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.babel.boss")}</h4>
          <div className="howto-row">
            <span className="howto-chip howto-chip--boss">
              <CrownIcon /> {t("babel.boss")}
            </span>
          </div>
          <p className="howto-formula">{t("howToPlay.babel.score")}</p>
        </>
      ),
    },
  ];
}

/** Daily challenge: one word a day for everyone, one round, its ranking */
export function DailyInstructions(): Slide[] {
  const { t, i18n } = useTranslation();
  const word = i18n.language === "es" ? "diario" : "daily";
  const found = i18n.language === "es" ? ["aire", "radio", "diario"] : ["laid", "dial", "daily"];
  return [
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.daily.word")}</h4>
          <span className="howto-chip howto-chip--daily">
            {t("dailyChallenge.challengeNumber", { number: 123 })}
          </span>
          <Tiles word={word} />
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.daily.round")}</h4>
          <ul
            className="wordlist"
            style={{ "--wordlist-rows": 1, "--wordlist-columns": 3 } as React.CSSProperties}
          >
            {found.map((w) => (
              <li key={w} className="word active">
                <span className="wordLetters">
                  {w.split("").map((l, i) => (
                    <span key={i} className="letter">
                      {l.toUpperCase()}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.daily.challenges")}</h4>
          <div className="howto-row">
            <span className="howto-chip howto-chip--fake">
              {t("mechanics.fakeLetter").toUpperCase()}
            </span>
            <span className="howto-chip howto-chip--hidden">
              {t("mechanics.hiddenLetter").toUpperCase()}
            </span>
            <span className="howto-chip howto-chip--dark">
              {t("mechanics.darkLetter").toUpperCase()}
            </span>
          </div>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.daily.ranking")}</h4>
          <ol className="howto-ranking">
            <li>
              <span>1</span> ANA <b>412</b>
            </li>
            <li className="is-you">
              <span>2</span> {t("topScores.you")} <b>388</b>
            </li>
            <li>
              <span>3</span> LUIS <b>301</b>
            </li>
          </ol>
        </>
      ),
    },
  ];
}
