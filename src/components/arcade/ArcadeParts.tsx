/**
 * INFINITO arcade between rounds: the pieces its screens share (lives on
 * top, the round's numbers, what comes next and
 * its challenges, the era's rules). They use BABEL's classes: the same look.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import DifficultyTag from "../../atoms/DifficultyTag";
import { HeartIcon } from "../../atoms/BabelFloorBar";
import { MechanicCardBody, MechanicChip } from "../../atoms/MechanicsModal";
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
import { BASE_RULE, LAST_FIXED_ERA, NO_GAIN_FROM, ruleParams, type EraRuleId, type EraRuleKind } from "../../modes/arcade/eraRules";
import { activeMechanics, arcadeObjectivePct, arcadeRoundTime } from "../../modes/arcade";
import { THRESHOLD_POINTS, eraPoints } from "../../modes/arcade/scoring";
import { groupGoalDelta, useGroupSize } from "../../modes/groupGoal";
import type { MechanicKey } from "../../modes/types";
import EraRuleArt from "./EraRuleArt";
import RuleWindow from "../../atoms/RuleWindow";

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

/** What the next level brings: letters, goal, time and challenges */
export function ArcadeNextPanel() {
  const { t } = useTranslation();
  const level = useGameStore((s) => s.level);
  const gameTime = useGameStore((s) => s.gameTime);
  const randomWord = useGameStore((s) => s.randomWord);
  const mechanics = useGameStore((s) => s.gameMechanics);
  // (with what its era's rules change: the goal, RELOJ GENEROSO's seconds)
  const { effects } = useArcadeEraRules(level);
  const active = activeMechanics(mechanics);
  const label = (k: string) => t(`arcade.next.${k}`);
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
  // The era's last level: what makes it different, said (asked for by the user)
  const era = eraOf(level);
  const goalBefore = arcadeObjectivePct(level - 1, effects, groupGoalDelta(groupSize));
  return (
    <BabelPanel
      tone={isThreshold(level) ? "pink" : "yellow"}
      label={isThreshold(level) ? t("arcade.next.threshold", { level }) : t("arcade.next.title", { level })}
      className="babel-next-panel arcade-next-panel"
    >
      {isThreshold(level) && (
        <p className="arcade-threshold">
          <strong>{t("arcade.next.thresholdTitle", { era })}</strong>
          {goal > goalBefore && <span>{t("arcade.next.thresholdGoal", { from: goalBefore, to: goal })}</span>}
          <span>{t("arcade.next.thresholdPrize", { points: THRESHOLD_POINTS + eraPoints(era), next: era + 1 })}</span>
        </p>
      )}
      <dl className="babel-next-panel__grid" data-cells={cells.length} style={{ "--cells": cells.length } as React.CSSProperties}>
        {cells.map((c) => (
          <div key={c.key} className={`babel-next-panel__cell is-${c.key}`}>
            <dt>{c.label}</dt>
            <dd>{c.value}</dd>
          </div>
        ))}
      </dl>
      {!isThreshold(level) && (
        <span className="babel-next-panel__tag">
          {levelInEra(level) === 1 ? t("arcade.next.newEraTag") : t("arcade.next.after", { level: level + 1 })}
        </span>
      )}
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
  const [open, setOpen] = useState<number | null>(null);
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
          {active.map((k, i) => (
            <RetoTag key={k} id={k} isNew={k === fresh} onOpen={() => setOpen(i)} />
          ))}
        </ul>
      )}
      {/* (only looked at here: the new one's card still comes at EMPEZAR) */}
      {open !== null && (
        <ArcadeCards
          cards={active.map((id) => ({ type: "challenge", id, key: id }))}
          at={open}
          onGo={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </BabelPanel>
  );
}

/** A rule of the era or a challenge, as its window tells it (its key, once
 *  seen, carries its game's seed) */
export type ArcadeCard = { key: string } & (
  | { type: "rule"; id: EraRuleId; kind: EraRuleKind; base?: boolean }
  | { type: "challenge"; id: MechanicKey }
);

/** The cards seen (news: the level doesn't start before them) */
const seenCards = new Set<string>();
const ruleKey = (seed: number, id: EraRuleId) => `${seed}:rule:${id}`;
export const isCardSeen = (card: ArcadeCard) => seenCards.has(card.key);

/** What is new in the next level and has to be seen before it starts, seen
 *  or not: the rules its era brings for the first time in the game, then its
 *  challenge */
export function useArcadeNews(): ArcadeCard[] {
  const level = useGameStore((s) => s.level);
  const mechanics = useGameStore((s) => s.gameMechanics);
  const order = useArcadeStore((s) => s.run.order);
  const seed = useArcadeStore((s) => s.run.ruleSeed);
  const { rules, fresh } = useArcadeEraRules(level);
  const news: ArcadeCard[] = [];
  if (levelInEra(level) === 1)
    for (const kind of ["good", "bad"] as const)
      for (const id of rules[kind]) if (fresh.has(id)) news.push({ type: "rule", id, kind, key: ruleKey(seed, id) });
  const challenge = newMechanicAt(level, order);
  if (challenge && activeMechanics(mechanics).includes(challenge))
    news.push({ type: "challenge", id: challenge, key: `${seed}:${level}` });
  return news;
}

/** The window of a rule or a challenge, with arrows to the ones beside it */
export function ArcadeCards({
  cards,
  at,
  onGo,
  onClose,
  news = false,
  onNext,
  nextLabel,
}: {
  cards: ArcadeCard[];
  at: number;
  onGo: (i: number) => void;
  onClose: () => void;
  /** Said to be new */
  news?: boolean;
  /** Its button goes on to something (before a level) */
  onNext?: () => void;
  nextLabel?: string;
}) {
  const { t } = useTranslation();
  const card = cards[at];
  useEffect(() => {
    seenCards.add(card.key);
  }, [card.key]);
  const nameOf = (c: ArcadeCard) =>
    c.type === "challenge"
      ? t(`mechanicInfo.${c.id}.name`)
      : t(c.base ? "arcade.welcome.hintsName" : `arcade.rules.${c.id}.name`);
  const good = card.type === "rule" && card.kind === "good";
  const kicker =
    card.type === "challenge"
      ? news && t("arcade.newChallengeKicker")
      : t(news ? (good ? "arcade.newRuleGood" : "arcade.newRuleBad") : good ? "arcade.ruleGood" : "arcade.ruleBad");
  return (
    <RuleWindow
      name={nameOf(card)}
      over={
        <>
          {kicker && (
            <span key={card.key} className="mechanic-card__kicker">
              {kicker}
            </span>
          )}
          {card.type === "challenge" && <MechanicChip id={card.id} />}
        </>
      }
      onClose={onClose}
      onNext={onNext}
      nextLabel={nextLabel}
      pages={{ labels: cards.map(nameOf), at, onGo }}
    >
      {card.type === "challenge" ? (
        <MechanicCardBody key={card.key} id={card.id} />
      ) : (
        <EraRuleBody key={card.key} id={card.id} base={card.base} />
      )}
    </RuleWindow>
  );
}

/** A challenge: the game's tag; a tap explains it (the same window as
 *  everywhere) */
function RetoTag({ id, isNew = false, onOpen }: { id: MechanicKey; isNew?: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <li className={isNew ? "is-new" : ""}>
      <button type="button" className={`mechanic-chip mechanic-chip--${id}`} onClick={onOpen}>
        {t(`mechanicChips.${id}.short`)}
      </button>
      {isNew && <span className="babel-card__badge">{t("arcade.new")}</span>}
    </li>
  );
}

// ── The era's rules: one for, one against ────────────────────────────────

/** A rule of the era: its drawing (it plays once, one card after another)
 *  and its name, ▲ for or ▼ against; a tap says what it does. `beside`: the
 *  rule next to it. Its name is there too, unseen, so that both names take
 *  the same lines and the row's drawings stay level. `base`: era 1's hints,
 *  not a rule, with their own name */
function EraRuleCard({
  id,
  kind,
  order,
  beside,
  isNew = false,
  base = false,
  onOpen,
}: {
  id: EraRuleId;
  kind: EraRuleKind;
  order: number;
  beside?: EraRuleId;
  isNew?: boolean;
  base?: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  return (
    <li className={`era-rule era-rule--${kind}`}>
      <button type="button" className="era-rule__button" onClick={onOpen}>
        <EraRuleArt id={id} delay={0.2 + order * 0.7} />
        <strong>
          <span>
            <i aria-hidden="true">{kind === "good" ? "▲" : "▼"}</i> {base ? t("arcade.welcome.hintsName") : t(`arcade.rules.${id}.name`)}
          </span>
          {beside && (
            <span className="era-rule__beside" aria-hidden="true">
              <i>▲</i> {t(`arcade.rules.${beside}.name`)}
            </span>
          )}
        </strong>
      </button>
      {isNew && <span className="babel-card__badge">{t("arcade.new")}</span>}
    </li>
  );
}

/** Rules whose window has an example with the game's tiles, not the drawing */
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

/** What a rule's window holds: its drawing (or an example) and what it does */
function EraRuleBody({ id, base = false }: { id: EraRuleId; base?: boolean }) {
  const { t } = useTranslation();
  const language = usePlayLanguage();
  const groupSize = useGroupSize();
  const example = RULE_EXAMPLES[id];
  return (
    <>
      <div className="mechanic-card__example">{example ? example(language) : <EraRuleArt id={id} />}</div>
      <p className="mechanic-card__what">
        {t(base ? "arcade.welcome.hintsDesc" : `arcade.rules.${id}.desc`, ruleParams(groupSize))}
      </p>
    </>
  );
}

/** What an era brings: its rules, for and against (the era's end shows the
 *  next one's) */
export function ArcadeEraRulesPanel({ era }: { era: number }) {
  const { t } = useTranslation();
  const eraName = useEraName();
  const { rules, fresh } = useArcadeEraRules(era, true);
  const seed = useArcadeStore((s) => s.run.ruleSeed);
  const [open, setOpen] = useState<number | null>(null);
  const cards = (["good", "bad"] as const).flatMap((kind) => rules[kind].map((id) => ({ id, kind })));
  // (looked at here, they don't come back before the level)
  const windows: ArcadeCard[] = cards.length
    ? cards.map((c) => ({ ...c, type: "rule", key: ruleKey(seed, c.id) }))
    : [{ type: "rule", id: BASE_RULE, kind: "good", base: true, key: "base" }];
  return (
    <BabelPanel tone="orange" label={t("arcade.rulesTitle", { name: eraName(era) })} className="arcade-rules-panel">
      {cards.length > 0 ? (
        <ul className="era-rules">
          {cards.map(({ id, kind }, i) => (
            <EraRuleCard key={id} id={id} kind={kind} order={i} beside={cards[i ^ 1]?.id} isNew={fresh.has(id)} onOpen={() => setOpen(i)} />
          ))}
        </ul>
      ) : (
        // (era 1: no rules, its hints)
        <ul className="era-rules era-rules--one">
          <EraRuleCard id={BASE_RULE} kind="good" order={0} base onOpen={() => setOpen(0)} />
        </ul>
      )}
      {open !== null && <ArcadeCards cards={windows} at={open} onGo={setOpen} onClose={() => setOpen(null)} />}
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
