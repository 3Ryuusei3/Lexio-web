import { useTranslation } from "react-i18next";

import { getLanguageConstants } from "../constant";
import BabelTower, { CrownIcon } from "./BabelTower";
import BabelCard from "./BabelCard";
import { Coin, HeartIcon } from "./BabelFloorBar";
import HiddenLetterIcon from "./HiddenLetterIcon";
import { MODE_SYMBOL } from "./ModePicker";
import userIcon from "../assets/user.svg";
import usersIcon from "../assets/users.svg";
import EraRuleChips from "./EraRuleChips";
import { ERA_SIZE } from "../modes/arcade/eras";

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
/** The challenges a daily challenge can bring (game colours) */
const DAILY_MECHANICS = ["fake", "hidden", "dark", "still", "first", "lightning"] as const;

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
            {DAILY_MECHANICS.map((key) => (
              <span key={key} className={`howto-chip howto-chip--${key}`}>
                {t(`mechanicChips.${key}.long`)}
              </span>
            ))}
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

/** A word list with some words found (the rest still hidden) */
function MiniWordList({ words, found }: { words: string[]; found: number }) {
  return (
    <ul
      className="wordlist"
      style={
        {
          "--wordlist-rows": Math.ceil(words.length / 3),
          "--wordlist-columns": 3,
        } as React.CSSProperties
      }
    >
      {words.map((w, i) => (
        <li key={w} className={`word ${i < found ? "active" : ""}`}>
          <span className="wordLetters">
            {w.split("").map((l, j) => (
              <span key={j} className="letter">
                {l.toUpperCase()}
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The home's "cómo jugar a LEXIO": the game in general (the board, the
 * words, the points, the challenges), then its three modes and rooms
 */
export function LexioInstructions(): Slide[] {
  const { t, i18n } = useTranslation();
  const es = i18n.language === "es";
  const { POINTS_PER_LETTER } = getLanguageConstants(i18n.language);
  const pts = (l: string) =>
    (POINTS_PER_LETTER as Record<string, number>)[l] ?? 1;
  const tagIcon = (src: string) => (
    <span
      className="mode-tile__tag-icon"
      style={{ "--icon": `url("${src}")` } as React.CSSProperties}
      aria-hidden="true"
    />
  );
  return [
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.lexio.board")}</h4>
          <Tiles word="bilzaas" />
          <MiniWordList
            words={
              es
                ? ["bala", "lias", "aisla", "baila", "abisal", "silaba"]
                : ["alas", "bail", "labs", "basal", "basil", "bails"]
            }
            found={3}
          />
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("instructions.pointsSystem")}</h4>
          <div className="instruction-points">
            {(es
              ? [
                  ["lost", "lowPoints", "BAILA"],
                  ["highlight", "mediumPoints", "ALZAS"],
                  ["won", "highPoints", "BALIZA"],
                ]
              : [
                  ["lost", "lowPoints", "BAIL"],
                  ["highlight", "mediumPoints", "BAZAS"],
                  ["won", "highPoints", "BLAZES"],
                ]
            ).map(([color, labelKey, word]) => (
              <div key={word} className="v-section gap-xs f-ai-c">
                <h4 className={color}>{t(`instructions.${labelKey}`)}</h4>
                <div className="word active">
                  <span className="wordLetters">
                    {word.split("").map((letter, i) => (
                      <span key={i} className="letter">
                        {letter}
                      </span>
                    ))}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.lexio.challenges")}</h4>
          <div className="selectedWord">
            <span className="selectedLetter fake">
              S<span className="letterPoints">{pts("s")}</span>
            </span>
            <span className="selectedLetter hidden">
              <HiddenLetterIcon />
              <span className="letterPoints">1</span>
            </span>
            <span className="selectedLetter still">
              I<span className="letterPoints">{pts("i")}</span>
            </span>
            <span className="selectedLetter dark">
              L<span className="letterPoints">{pts("l")}</span>
            </span>
            <span className="selectedLetter lightning">
              E<span className="letterPoints">{pts("e")}</span>
            </span>
          </div>
          <div className="howto-row">
            {(["fake", "hidden", "still", "dark", "lightning"] as const).map((key) => (
              <span key={key} className={`howto-chip howto-chip--${key}`}>
                {t(`mechanicChips.${key}.long`)}
              </span>
            ))}
          </div>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.lexio.modes")}</h4>
          <ul className="howto-modes">
            {(["arcade", "babel", "daily"] as const).map((m) => (
              <li key={m} className={`howto-mode howto-mode--${m}`}>
                <span className="howto-mode__icon" aria-hidden="true">
                  {MODE_SYMBOL[m]}
                </span>
                <span className="howto-mode__body">
                  <b>{t(`modes.${m}`)}</b>
                  <small>{t(`home.modeDesc.${m}`)}</small>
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
          <h4 className="highlight">{t("howToPlay.lexio.rooms")}</h4>
          <div className="howto-row howto-players">
            <span className="mode-tile__tag mode-tile__tag--solo">
              {tagIcon(userIcon)}
              {t("home.tags.solo")}
            </span>
            <span className="mode-tile__tag mode-tile__tag--room">
              {tagIcon(usersIcon)}
              {t("home.tags.room")}
            </span>
          </div>
        </>
      ),
    },
  ];
}

/** INFINITO arcade: eras, the goal and TERMINAR, the round's points, the
 *  streak, the LEXIO bar, time, lives and hints */
export function ArcadeInstructions(): Slide[] {
  const { t } = useTranslation();
  const strip = (
    <div className="babel-tower howto-tower howto-era">
      {Array.from({ length: ERA_SIZE }, (_, k) => k + 1).map((l) => (
        <span key={l} className={`babel-tower__floor ${l === 1 ? "is-next" : l === ERA_SIZE ? "is-boss" : ""}`}>
          {l === ERA_SIZE ? "★" : l}
        </span>
      ))}
    </div>
  );
  return [
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.arcade.eras")}</h4>
          {strip}
          <div className="howto-row">
            <span className="howto-chip howto-chip--still">{t("mechanicChips.still.short")}</span>
            <span className="howto-chip howto-chip--mirrored">{t("mechanicChips.mirrored.short")}</span>
            <span className="howto-chip howto-chip--dark">{t("mechanicChips.dark.short")}</span>
            <span className="howto-chip howto-chip--lightning">{t("mechanicChips.lightning.short")}</span>
          </div>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.arcade.rules")}</h4>
          <div className="howto-row">
            <EraRuleChips rules={{ good: ["longCombo"], bad: ["noHints"] }} />
          </div>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.arcade.goal")}</h4>
          <div className="howto-row">
            <span className="howto-chip howto-chip--score">
              {t("howToPlay.babel.points")} <b>48</b>
              <small>/45</small>
            </span>
            <span className="howto-chip howto-chip--finish">{t("arcade.finish")}</span>
          </div>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.arcade.points")}</h4>
          <p className="howto-formula">{t("howToPlay.arcade.formula")}</p>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.arcade.racha")}</h4>
          <div className="howto-row">
            <span className="howto-chip howto-chip--boss">{t("howToPlay.arcade.rachaOnTime")}</span>
            <span className="howto-chip howto-chip--boss">{t("howToPlay.arcade.rachaPerfect")}</span>
            <span className="howto-chip howto-chip--boss">{t("howToPlay.arcade.rachaLongWord")}</span>
            <span className="howto-chip howto-chip--life">{t("howToPlay.arcade.rachaLate")}</span>
          </div>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.arcade.lexio")}</h4>
          <div className="howto-row">
            <span className="howto-chip howto-chip--lexio">COMBO ×3</span>
            <span className="howto-chip howto-chip--score">X</span>
            <span className="howto-chip howto-chip--lexio is-on">{t("arcade.lexioMode", { x: 2 })}</span>
          </div>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.arcade.time")}</h4>
          <div className="howto-row">
            <span className="howto-chip howto-chip--life">
              <HeartIcon /> +1
            </span>
            <span className="howto-chip howto-chip--event">{t("howToPlay.arcade.hintChip")}</span>
          </div>
          <p className="howto-note">{t("howToPlay.arcade.classic")}</p>
        </>
      ),
    },
  ];
}
