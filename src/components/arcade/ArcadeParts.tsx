/**
 * INFINITO arcade between rounds: the pieces its screens share (lives on
 * top, the round's numbers, what comes next and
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
  eraOf,
  isThreshold,
  levelInEra,
  newMechanicAt,
} from "../../modes/arcade/eras";
import { LAST_FIXED_ERA, NO_GAIN_FROM, ruleParams, type EraRuleId, type EraRuleKind } from "../../modes/arcade/eraRules";
import { activeMechanics, arcadeObjectivePct, arcadeRoundTime } from "../../modes/arcade";
import { groupGoalDelta, useGroupSize } from "../../modes/groupGoal";
import type { MechanicKey } from "../../modes/types";
import EraRuleArt from "./EraRuleArt";

export const fmtNum = (n: number) => n.toLocaleString("es-ES");

/** The era's name: "ERA 3" (every era is just its number) */
export function useEraName() {
  const { t } = useTranslation();
  return (era: number) => t("arcade.era", { era });
}

/** Lives at the top of the box (like BABEL's lives and coins): only a
 *  saved game from before still has one (no era gives them now) */
export function ArcadeTopPills() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const run = useArcadeStore((s) => s.run);
  const gameDifficulty = useGameStore((s) => s.gameDifficulty);
  const lives =
    run.lives > 0 ? (
      <span className="babel-purse__lives" title={t("arcade.statLives")}>
        <HeartIcon /> {run.lives}
      </span>
    ) : null;
  if (isMobile) {
    return lives && <div className="babel-purse arcade-purse babel-purse--corner">{lives}</div>;
  }
  // Desktop: difficulty and lives on the left
  return (
    <div className="difficulty-tag babel-top-purse">
      <DifficultyTag gameDifficulty={gameDifficulty} />
      {lives && <div className="babel-purse arcade-purse babel-purse--pills">{lives}</div>}
    </div>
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

/** Phones, the end screens: the difficulty on the box's top edge, in its
 *  corner (a line of its own took room) */
export function ArcadeModeLine() {
  const { t } = useTranslation();
  const gameDifficulty = useGameStore((s) => s.gameDifficulty);
  return (
    <div className="arcade-mode-line" aria-label={t("modes.arcade")}>
      <DifficultyTag gameDifficulty={gameDifficulty} />
    </div>
  );
}

/** The run's numbers in a row: this round, total, time, era (lives are
 *  the pill on top) */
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
        value={eraOf(level)}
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
  const time = arcadeRoundTime(level, gameTime, effects, groupSize);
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

/** The next level's challenges, as in the game: just their tags (the one it
 *  brings for the first time marked); each opens its explanation */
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
        <ul className="reto-tags">
          {active.map((k) => (
            <RetoTag key={k} id={k} isNew={k === fresh} />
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

/** A challenge: the game's tag; a tap explains it (the same window as
 *  everywhere) */
function RetoTag({ id, isNew = false }: { id: MechanicKey; isNew?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <li className={isNew ? "is-new" : ""}>
      <button type="button" className={`mechanic-chip mechanic-chip--${id}`} onClick={() => setOpen(true)}>
        {t(`mechanicChips.${id}.short`)}
      </button>
      {isNew && <span className="babel-card__badge">{t("arcade.new")}</span>}
      {/* (only looked at here: the new one's card still comes at EMPEZAR) */}
      <MechanicsModal isOpen={open} setModalOpen={setOpen} mechanicType={id} />
    </li>
  );
}

// ── The era's rules: one for, one against ────────────────────────────────

/** A rule of the era: its drawing (it plays once, one card after another)
 *  and its name, ▲ for or ▼ against; a tap says what it does. `beside`: the
 *  rule next to it. Its name is there too, unseen, so that both names take
 *  the same lines and the row's drawings stay level */
function EraRuleCard({ id, kind, order, beside, isNew = false }: { id: EraRuleId; kind: EraRuleKind; order: number; beside?: EraRuleId; isNew?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <li className={`era-rule era-rule--${kind}`}>
      <button type="button" className="era-rule__button" onClick={() => setOpen(true)}>
        <EraRuleArt id={id} delay={0.2 + order * 0.7} />
        <strong>
          <span>
            <i aria-hidden="true">{kind === "good" ? "▲" : "▼"}</i> {t(`arcade.rules.${id}.name`)}
          </span>
          {beside && (
            <span className="era-rule__beside" aria-hidden="true">
              <i>▲</i> {t(`arcade.rules.${beside}.name`)}
            </span>
          )}
        </strong>
      </button>
      {isNew && <span className="babel-card__badge">{t("arcade.new")}</span>}
      <EraRuleModal id={id} kind={kind} isOpen={open} onClose={() => setOpen(false)} />
    </li>
  );
}

/** Rules whose window has an example with the game's tiles, not the drawing,
 *  and a longer text */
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

/** A rule's window: its name, its drawing (or an example) and what it does */
function EraRuleModal({ id, kind, isOpen, onClose }: { id: EraRuleId; kind: EraRuleKind; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const language = usePlayLanguage();
  const groupSize = useGroupSize();
  if (!isOpen) return null;
  const example = RULE_EXAMPLES[id];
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
        <span className="mechanic-card__kicker">{t(kind === "good" ? "arcade.ruleGood" : "arcade.ruleBad")}</span>
        <h2 className="won">{t(`arcade.rules.${id}.name`)}</h2>
        <div className="mechanic-card__example">{example ? example(language) : <EraRuleArt id={id} />}</div>
        <p className="mechanic-card__what">
          {example ? t(`arcade.rules.${id}.more`) : t(`arcade.rules.${id}.desc`, ruleParams(groupSize))}
        </p>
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
  const cards = (["good", "bad"] as const).flatMap((kind) => rules[kind].map((id) => ({ id, kind })));
  return (
    <BabelPanel tone="orange" label={t("arcade.rulesTitle", { name: eraName(era) })} className="arcade-rules-panel">
      {cards.length > 0 ? (
        <ul className="era-rules">
          {cards.map(({ id, kind }, i) => (
            <EraRuleCard key={id} id={id} kind={kind} order={i} beside={cards[i ^ 1]?.id} isNew={fresh.has(id)} />
          ))}
        </ul>
      ) : (
        // (era 1: no rules, PISTAS RÁPIDAS's hints as its base)
        <ul className="arcade-retos arcade-rules">
          <li className="arcade-reto arcade-rule arcade-rule--good">
            <span className="arcade-reto__tile arcade-rule__tile" aria-hidden="true">
              ▲
            </span>
            <span className="arcade-reto__text">
              <strong>{t("arcade.rulesNone")}</strong>
              <small>{t("arcade.rulesNoneDesc")}</small>
            </span>
          </li>
        </ul>
      )}
      {/* (drawn every era from era 11; before, the same every game) */}
      {(era > LAST_FIXED_ERA || era >= NO_GAIN_FROM) && (
        <span className="babel-next-panel__tag">
          {[era > LAST_FIXED_ERA && t("arcade.rulesInfinite"), era >= NO_GAIN_FROM && t("arcade.rulesNoGain")]
            .filter(Boolean)
            .join(" · ")}
        </span>
      )}
    </BabelPanel>
  );
}
