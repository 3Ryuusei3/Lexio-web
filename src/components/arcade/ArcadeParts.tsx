/**
 * INFINITO arcade between rounds: the pieces its screens share (lives and
 * streak on top, the era's strip, the round's numbers, what comes next and
 * its challenges, the era's rules). They use BABEL's classes: the same look.
 */
import { useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import DifficultyTag from "../../atoms/DifficultyTag";
import StatBox from "../../atoms/StatBox";
import { HeartIcon } from "../../atoms/BabelFloorBar";
import MechanicsModal from "../../atoms/MechanicsModal";
import closeIcon from "../../assets/close.svg";
import { Tiles } from "../../atoms/onboarding/parts";
import { usePlayLanguage } from "../../i18n/playLanguage";
import useArcadeStore from "../../store/useArcadeStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useArcadeEraRules from "../../hooks/useArcadeEraRules";
import {
  ERA_SIZE,
  eraLevels,
  eraOf,
  isInfiniteEra,
  isThreshold,
  levelInEra,
  newMechanicAt,
} from "../../modes/arcade/eras";
import { LAST_FIXED_ERA, NO_GAIN_FROM, type EraRuleId, type EraRuleKind } from "../../modes/arcade/eraRules";
import EraRuleChips from "../../atoms/EraRuleChips";
import { activeMechanics, arcadeObjectivePct } from "../../modes/arcade";
import { groupGoalDelta, useGroupSize } from "../../modes/groupGoal";
import type { MechanicKey } from "../../modes/types";

import { fmtRacha } from "../../modes/arcade/scoring";

export { fmtRacha };
export const fmtNum = (n: number) => n.toLocaleString("es-ES");

/** The era's name: "ERA 3" or "ERA INFINITA" */
export function useEraName() {
  const { t } = useTranslation();
  return (era: number) =>
    isInfiniteEra(era) ? t("arcade.eraInfinite", { era }) : t("arcade.era", { era });
}

/** Lives and streak at the top of the box (like BABEL's lives and coins) */
export function ArcadeTopPills() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const run = useArcadeStore((s) => s.run);
  const gameDifficulty = useGameStore((s) => s.gameDifficulty);
  const lives = (
    <span className="babel-purse__lives" title={t("arcade.statLives")}>
      <HeartIcon /> {run.lives}
    </span>
  );
  const racha = (
    <span className="babel-purse__coins arcade-purse__racha" title={t("arcade.statRacha")}>
      {!isMobile && t("arcade.rachaShort")} {run.streak}
      {run.racha > 1 && <small> {fmtRacha(run.racha)}</small>}
    </span>
  );
  if (isMobile) {
    return (
      <div className="babel-purse arcade-purse babel-purse--corner">
        {lives}
        {racha}
      </div>
    );
  }
  // Desktop: difficulty and lives on the left, the streak on the right
  return (
    <>
      <div className="difficulty-tag babel-top-purse">
        <DifficultyTag gameDifficulty={gameDifficulty} />
        <div className="babel-purse arcade-purse babel-purse--pills">{lives}</div>
      </div>
      <div className="babel-top-purse arcade-top-racha">
        <div className="babel-purse arcade-purse babel-purse--pills">{racha}</div>
      </div>
    </>
  );
}

/** Just the difficulty on top (the end screen) */
export function ArcadeDifficultyOnly() {
  const gameDifficulty = useGameStore((s) => s.gameDifficulty);
  return (
    <div className="difficulty-tag">
      <DifficultyTag gameDifficulty={gameDifficulty} />
    </div>
  );
}

/** Phones, the end screens: the mode and difficulty as a line over the
 *  era's strip (the corner tag didn't fit beside the header's buttons) */
export function ArcadeModeLine() {
  const { t } = useTranslation();
  const gameDifficulty = useGameStore((s) => s.gameDifficulty);
  return (
    // (the difficulty as the same tag as everywhere, centred)
    <div className="arcade-mode-line" aria-label={t("modes.arcade")}>
      <DifficultyTag gameDifficulty={gameDifficulty} />
    </div>
  );
}

/**
 * The era as a strip of its five levels (the last one, the threshold, with
 * a star) and the one played or next marked.
 */
export function ArcadeEraStrip({
  level,
  mark = "next",
  head = true,
  rules: showRules = true,
}: {
  /** The level played (mark "lost" / "repeat") or the next one ("next") */
  level: number;
  mark?: "next" | "lost" | "repeat" | "done";
  /** Its name (and rules, `rules`) beside it */
  head?: boolean;
  /** The rules' chips by the name (off: the RETOS panel lists them) */
  rules?: boolean;
}) {
  const { t } = useTranslation();
  const eraName = useEraName();
  const era = eraOf(level);
  const { rules } = useArcadeEraRules(era, true);
  const [first] = eraLevels(era);
  const levels = Array.from({ length: ERA_SIZE }, (_, i) => first + i);
  return (
    <div className="arcade-era-strip">
      {head && (
        <span className="arcade-era-strip__head">
          <span className="arcade-era-strip__name">{eraName(era)}</span>
          {showRules && <EraRuleChips rules={rules} />}
        </span>
      )}
      <div className="babel-tower arcade-era-strip__tower" aria-hidden="true">
        {levels.map((l) => {
          const done = mark === "done" ? l <= level : l < level;
          const here = l === level && mark !== "done";
          const cls = [
            "babel-tower__floor",
            done && "is-done",
            here && mark === "next" && "is-next",
            here && (mark === "lost" || mark === "repeat") && "is-lost",
            isThreshold(l) && !done && !here && "is-boss",
            // (the threshold keeps its colour and star once passed)
            isThreshold(l) && done && "is-threshold-done",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <span key={l} className={cls} title={isThreshold(l) ? t("arcade.threshold") : undefined}>
              {here && mark !== "next" ? "✕" : isThreshold(l) && !done ? "★" : isThreshold(l) ? `★ ${l}` : l}
              {here && mark === "next" && (
                <span className="babel-tower__next" aria-hidden="true">
                  ▼
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** The run's numbers in a row: this round, total, time, era (lives and the
 *  streak are the pills on top) */
export function ArcadeStats({ points, pointsLabel }: { points: number; pointsLabel?: string }) {
  const { t } = useTranslation();
  const run = useArcadeStore((s) => s.run);
  const level = useGameStore((s) => s.level);
  const last = useArcadeStore((s) => s.last);
  return (
    <div className="stat-grid babel-v4-stats arcade-stats">
      <StatBox accent="yellow" label={pointsLabel ?? t("arcade.statPoints")} value={fmtNum(points)} size="sm" />
      <StatBox accent="cyan" label={t("arcade.statTotal")} value={fmtNum(run.score)} size="sm" />
      <StatBox accent="white" label={t("arcade.statLevel")} value={last?.level ?? level} size="sm" />
      <StatBox
        accent="orange"
        label={t("arcade.statEra")}
        value={isInfiniteEra(eraOf(level)) ? `${eraOf(level)} ∞` : eraOf(level)}
        size="sm"
      />
    </div>
  );
}

/** What the next level brings: letters, goal, time and challenges */
export function ArcadeNextPanel() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const level = useGameStore((s) => s.level);
  const gameTime = useGameStore((s) => s.gameTime);
  const randomWord = useGameStore((s) => s.randomWord);
  const mechanics = useGameStore((s) => s.gameMechanics);
  // (with what its era's rules change: the goal, RELOJ GENEROSO's seconds)
  const { effects } = useArcadeEraRules(level);
  const active = activeMechanics(mechanics);
  const long = !isMobile;
  const label = (k: string) => t(`arcade.next.${k}${long ? "Long" : ""}`);
  // (a room's phone: the host's word, how many letters it has)
  const isRoomPlayer = useGameStore((s) => s.players === "multi" && s.role === "player");
  const roomLetters = useArcadeStore((s) => s.roomLetters);
  const wordLength = isRoomPlayer ? roomLetters : randomWord ? randomWord.length : null;
  const letters = wordLength ? wordLength + (mechanics.fake ? 1 : 0) : null;
  const groupSize = useGroupSize();
  const goal = arcadeObjectivePct(level, effects, groupGoalDelta(groupSize));
  const time = gameTime + effects.extraSeconds;
  const cells = [
    { key: "letters", label: label("letters"), value: letters ?? "…" },
    { key: "goal", label: label("goal"), value: `${goal} %` },
    { key: "time", label: label("time"), value: `${time} ${t("common.seconds")}` },
    { key: "challenges", label: label("challenges"), value: active.length },
  ];
  return (
    <BabelPanel
      tone={isThreshold(level) ? "pink" : "yellow"}
      label={isThreshold(level) ? t("arcade.next.threshold", { level }) : t("arcade.next.title", { level })}
      className="babel-next-panel arcade-next-panel"
    >
      <dl className="babel-next-panel__grid" data-cells={cells.length} style={{ "--cells": cells.length } as React.CSSProperties}>
        {cells.map((c) => (
          <div key={c.key} className={`babel-next-panel__cell is-${c.key}`}>
            <dt>{c.label}</dt>
            <dd>{c.value}</dd>
          </div>
        ))}
      </dl>
      <span className="babel-next-panel__tag">
        {isThreshold(level)
          ? t("arcade.next.thresholdTag")
          : levelInEra(level) === 1
            ? t("arcade.next.newEraTag")
            : t("arcade.next.after", { level: level + 1 })}
      </span>
    </BabelPanel>
  );
}

/** The next level's challenges, one line each (the one it brings for the
 *  first time marked); each opens its explanation */
export function ArcadeRetosPanel() {
  const { t } = useTranslation();
  const level = useGameStore((s) => s.level);
  const mechanics = useGameStore((s) => s.gameMechanics);
  const order = useArcadeStore((s) => s.run.order);
  const active = activeMechanics(mechanics);
  const fresh = newMechanicAt(level, order);
  return (
    <BabelPanel
      tone="cyan"
      label={t("arcade.retosTitle", { level })}
      // (none: the panel shrinks to its line and the era's rules get the room)
      className={`arcade-retos-panel ${active.length === 0 ? "is-empty" : ""}`}
    >
      {active.length === 0 ? (
        <p className="babel-panel__empty">{t("arcade.retosNone")}</p>
      ) : (
        <ul className="arcade-retos">
          {active.map((k) => (
            <RetoRow key={k} id={k} isNew={k === fresh} />
          ))}
        </ul>
      )}
    </BabelPanel>
  );
}

/** The new challenges whose card has been seen this game (game seed +
 *  level): the level doesn't start before it (StartButton) */
const seenNew = new Set<string>();
export const newChallengeKey = (seed: number, level: number) => `${seed}:${level}`;
export const markNewChallengeSeen = (key: string) => seenNew.add(key);
export const newChallengeSeen = (key: string) => seenNew.has(key);

/** The new challenge of the next level whose card hasn't been seen yet
 *  (null: none, or seen) */
export function usePendingNewChallenge(): { id: MechanicKey; key: string } | null {
  const level = useGameStore((s) => s.level);
  const mechanics = useGameStore((s) => s.gameMechanics);
  const order = useArcadeStore((s) => s.run.order);
  const seed = useArcadeStore((s) => s.run.ruleSeed);
  const fresh = newMechanicAt(level, order);
  if (!fresh || !activeMechanics(mechanics).includes(fresh)) return null;
  const key = newChallengeKey(seed, level);
  return newChallengeSeen(key) ? null : { id: fresh, key };
}

/** A challenge: its colour, name and what it does; a tap explains it (the
 *  same window as everywhere) */
export function RetoRow({ id, isNew = false }: { id: MechanicKey; isNew?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <li className={`arcade-reto arcade-reto--${id} ${isNew ? "is-new" : ""}`}>
      <button type="button" className="arcade-reto__button" onClick={() => setOpen(true)}>
        <span className={`arcade-reto__tile mechanic-chip--${id}`} aria-hidden="true" />
        <span className="arcade-reto__text">
          <strong>
            {t(`mechanicChips.${id}.short`)}
            {isNew && <span className="babel-card__badge">{t("arcade.new")}</span>}
          </strong>
          <small>{t(`arcade.retoDesc.${id}`)}</small>
        </span>
        <span className="arcade-reto__more" aria-hidden="true">
          ?
        </span>
      </button>
      <MechanicsModal
        isOpen={open}
        setModalOpen={setOpen}
        mechanicType={id}
        // (only looked at here: the new one's card still comes at EMPEZAR,
        // and only its ENTENDIDO, ¡A JUGAR! counts as seen)
      />
    </li>
  );
}

// ── The era's rules: one for, one against ────────────────────────────────

/** A rule of the era: gold ▲ for, pink ▼ against; its name and what it does */
export function EraRuleRow({ id, kind, isNew = false }: { id: EraRuleId; kind: EraRuleKind; isNew?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // (a rule with a longer explanation, e.g. FICHA DE ORO: a tap opens it)
  const explained = !!RULE_EXAMPLES[id];
  const body = (
    <>
      <span className="arcade-reto__tile arcade-rule__tile" aria-hidden="true">
        {kind === "good" ? "▲" : "▼"}
      </span>
      <span className="arcade-reto__text">
        <strong>
          {t(`arcade.rules.${id}.name`)}
          {isNew && <span className="babel-card__badge">{t("arcade.new")}</span>}
          <span className="arcade-rule__kind">{t(kind === "good" ? "arcade.ruleGood" : "arcade.ruleBad")}</span>
        </strong>
        <small>{t(`arcade.rules.${id}.desc`)}</small>
      </span>
    </>
  );
  return (
    <li className={`arcade-reto arcade-rule arcade-rule--${kind} ${isNew ? "is-new" : ""} ${explained ? "is-explained" : ""}`}>
      {explained ? (
        <>
          <button type="button" className="arcade-reto__button" onClick={() => setOpen(true)}>
            {body}
            <span className="arcade-reto__more" aria-hidden="true">
              ?
            </span>
          </button>
          <EraRuleModal id={id} isOpen={open} onClose={() => setOpen(false)} />
        </>
      ) : (
        body
      )}
    </li>
  );
}

/** Rules that need more than a line: an example with the game's tiles */
const RULE_EXAMPLES: Partial<Record<EraRuleId, (language: string) => JSX.Element>> = {
  // FICHA DE ORO: the tile with the X sticker, and a word that uses it ×2
  // (in the language played)
  goldTile: (language) => {
    const [board, word, x] = language === "en" ? ["star", "RATS", 0] : ["casa", "SACA", 2];
    return (
      <div className="era-rule-ex">
        <Tiles word={board} cls={{ [x]: "lexio-x" }} size="sm" points={false} />
        <span className="era-rule-ex__word">
          <span className="word__lexio-tag">×2</span>
          {word}
        </span>
      </div>
    );
  },
};

/** A rule's card: its name, the example and the long explanation */
function EraRuleModal({ id, isOpen, onClose }: { id: EraRuleId; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const language = usePlayLanguage();
  const example = RULE_EXAMPLES[id];
  if (!isOpen || !example) return null;
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content mechanic-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t(`arcade.rules.${id}.name`)}
      >
        <button type="button" className="modal__close btn btn--lost btn--xs" onClick={onClose} aria-label={t("common.close")}>
          <img src={closeIcon} alt="close" width={16} height={16} />
        </button>
        <span className="mechanic-card__kicker">{t("arcade.ruleGood")}</span>
        <h2 className="won">{t(`arcade.rules.${id}.name`)}</h2>
        <div className="mechanic-card__example">{example(language)}</div>
        <p className="mechanic-card__what">{t(`arcade.rules.${id}.more`)}</p>
        <div className="modal__footer">
          <button type="button" onClick={onClose} className="btn modal__primary" autoFocus>
            {t("common.understood")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** What an era brings: its rules, for and against (the era's end shows the
 *  next one's) */
export function ArcadeEraRulesPanel({ era }: { era: number }) {
  const { t } = useTranslation();
  const eraName = useEraName();
  const { rules, fresh } = useArcadeEraRules(era, true);
  const levels = eraLevels(era);
  return (
    <BabelPanel tone="orange" label={t("arcade.rulesTitle", { name: eraName(era) })} className="arcade-rules-panel">
      <ul className="arcade-retos arcade-rules">
        {rules.good.map((id) => (
          <EraRuleRow key={id} id={id} kind="good" isNew={fresh.has(id)} />
        ))}
        {rules.bad.map((id) => (
          <EraRuleRow key={id} id={id} kind="bad" isNew={fresh.has(id)} />
        ))}
      </ul>
      {isInfiniteEra(era) && (
        <span className="babel-next-panel__tag">
          {t("arcade.rulesLevels", { from: levels[0], to: levels[levels.length - 1] })}
          {/* (drawn every era from era 11; before, the same every game) */}
          {era > LAST_FIXED_ERA && ` · ${t("arcade.rulesInfinite")}`}
          {era >= NO_GAIN_FROM && ` · ${t("arcade.rulesNoGain")}`}
        </span>
      )}
    </BabelPanel>
  );
}
