import { useState } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import { BossInfoButton } from "../../atoms/BabelBossInfo";
import StatBox from "../../atoms/StatBox";
import { formatMultiplier } from "../../atoms/BabelCard";
import {
  floorClimbPoints,
  floorCoinPoints,
  perfectBonus,
  floorTimeBonus,
  runMultiplier,
  runPoints,
} from "../../modes/babel/economy";
import { BabelMini } from "../../atoms/BabelCard";
import { BabelCardsModal, Coin, HeartIcon } from "../../atoms/BabelFloorBar";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import { CARD_BY_ID, computeEffects, unspent } from "../../modes/babel/cards";
import {
  BOSS_FLOOR,
  EVENT_AFTER_FLOORS,
  SHOP_AFTER_FLOORS,
  floorBoard,
  floorObjective,
  floorSpec,
  floorTime,
} from "../../modes/babel/floors";

/** "Tus cartas": each card as a short line (tile, name, effect); the
 *  whole list in a window */
export function BabelCardsPanel({
  newCardId,
  newCardIds = [],
}: {
  newCardId?: string | null;
  /** Several new ones (the antesala: what was picked or bought) */
  newCardIds?: string[];
}) {
  const { t } = useTranslation();
  const cards = useBabelStore((s) => s.cards);
  const isNew = (id: string) => id === newCardId || newCardIds.includes(id);
  const [open, setOpen] = useState(false);
  return (
    <BabelPanel
      tone="cyan"
      label={t("babel.tabs.owned", { n: cards.length })}
      className="babel-cards-panel"
    >
      {cards.length === 0 ? (
        <p className="babel-panel__empty">{t("babel.effects.none")}</p>
      ) : (
        <>
          <ul className="babel-cards-panel__list">
            {cards.map((c) => {
              const kind = CARD_BY_ID[c.id]?.kind ?? "advantage";
              // One-use cards: crossed out when used, "×2" with several
              const left = c.count === undefined ? null : unspent(c);
              return (
                <li
                  key={c.id}
                  className={`babel-cards-panel__item is-${kind} ${isNew(c.id) ? "is-new" : ""} ${left !== null && left <= 0 ? "is-spent" : ""}`}
                >
                  <BabelMini cardId={c.id} />
                  <span className="babel-cards-panel__text">
                    <strong>
                      {left !== null && left <= 0 ? (
                        <s>{t(`babel.cards.${c.id}.name`)}</s>
                      ) : (
                        t(`babel.cards.${c.id}.name`)
                      )}
                      {left !== null && left > 1 && (
                        <span className="babel-card__count">×{left}</span>
                      )}
                      {left !== null && left <= 0 && (
                        <span className="babel-card__badge">
                          {t("babel.used")}
                        </span>
                      )}
                      {isNew(c.id) && (
                        <span className="babel-card__badge">
                          {t("babel.new")}
                        </span>
                      )}
                    </strong>
                    <small>
                      {t(
                        (c.power ?? 1) < 1
                          ? `babel.cards.${c.id}.descHalf`
                          : c.upgraded && CARD_BY_ID[c.id]?.upgradable
                            ? `babel.cards.${c.id}.descUp`
                            : `babel.cards.${c.id}.desc`,
                        { defaultValue: t(`babel.cards.${c.id}.desc`) },
                      )}
                    </small>
                  </span>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="babel-panel__link"
            onClick={() => setOpen(true)}
          >
            {t("babel.panels.seeAll")}
          </button>
        </>
      )}
      <BabelCardsModal
        open={open}
        onClose={() => setOpen(false)}
        newCardId={newCardId}
      />
    </BabelPanel>
  );
}

/** What comes next: letters, goal, time and challenges of the next floor */
export function BabelNextPanel({
  floor,
  stopFirst = null,
}: {
  floor: number;
  /** The shop or event comes before that floor (floor's summary) */
  stopFirst?: "shop" | "event" | null;
}) {
  const { t } = useTranslation();
  const cards = useBabelStore((s) => s.cards);
  const extraTime = useBabelStore((s) => s.extraTime);
  const carriedSeconds = useBabelStore((s) => s.carriedSeconds);
  const bossId = useBabelStore((s) => s.bossId);
  const gameDifficulty = useGameStore((s) => s.gameDifficulty);
  // Desktop has room for "PRÓXIMO OBJETIVO"; phones keep "OBJETIVO"
  const long = !useMobileLayout();
  const label = (key: string) => t(`babel.next.${key}${long ? "Long" : ""}`);
  const e = computeEffects(cards);
  const isBoss = floor >= BOSS_FLOOR;
  const spec = floorSpec(floor, gameDifficulty);
  const { minLen = 0, maxLen = 0 } = floorBoard(floor, e).strict ?? {};
  // Paraguas: the next floor without challenges (the pacts' stay)
  const umbrella = useBabelStore((s) => s.umbrellaPending);
  const [cMin, cMax] = spec.challenges.map((n) =>
    umbrella ? 0 : Math.max(0, n - e.shield),
  );
  const forced = e.forceMechanics.length;
  const after =
    SHOP_AFTER_FLOORS.includes(floor) && !e.noShop
      ? t("babel.stats.thenShop")
      : EVENT_AFTER_FLOORS.includes(floor)
        ? t("babel.stats.thenEvent")
        : null;

  const cells = [
    {
      key: "letters",
      label: label("letters"),
      value: minLen === maxLen ? `${minLen}` : `${minLen}–${maxLen}`,
    },
    isBoss
      ? {
          key: "life",
          label: label("bossLife"),
          // Talón de Aquiles (event): −20 %
          value: `${useBabelStore.getState().bossWeak ? Math.round(spec.objective * 0.8) : spec.objective} %`,
        }
      : {
          key: "goal",
          label: label("goal"),
          value: `${floorObjective(floor, gameDifficulty, e, !useBabelStore.getState().multi)} %`,
        },
    {
      key: "time",
      label: label("time"),
      value: `${floorTime(floor, gameDifficulty, e, carriedSeconds + extraTime)} ${t("common.seconds")}`,
    },
    ...(isBoss
      ? []
      : [
          {
            key: "challenges",
            label: label("challenges"),
            value:
              cMax + forced === 0
                ? "0"
                : cMin === cMax
                  ? `${cMin + forced}`
                  : `${cMin + forced}–${cMax + forced}`,
          },
        ]),
  ];

  // The shop / event comes first: only that (the boss or floor after it is
  // shown on its own screen, right before playing it)
  if (stopFirst) {
    return (
      <div className={`babel-next-stop babel-next-stop--${stopFirst}`}>
        {t(stopFirst === "shop" ? "babel.stats.nextShop" : "babel.stats.nextEvent")}
      </div>
    );
  }

  return (
    <BabelPanel
      tone={isBoss ? "pink" : "orange"}
      label={isBoss ? t("babel.stats.nextBoss") : t("babel.stats.next", { floor })}
      className="babel-next-panel"
    >
      {isBoss && bossId && (
        <div className="babel-next-panel__boss-row">
          <strong className="babel-next-panel__boss">
            {t(`babel.bosses.${bossId}.name`)}
          </strong>
          <span className="babel-next-panel__boss-desc">
            {t(`babel.bosses.${bossId}.desc`)}
          </span>
          <BossInfoButton bossId={bossId} />
        </div>
      )}
      <dl
        className="babel-next-panel__grid"
        data-cells={cells.length}
        style={{ "--cells": cells.length } as React.CSSProperties}
      >
        {cells.map((c) => (
          <div key={c.key} className={`babel-next-panel__cell is-${c.key}`}>
            <dt>{c.label}</dt>
            <dd>{c.value}</dd>
          </div>
        ))}
      </dl>
      {after && <span className="babel-next-panel__tag">{after}</span>}
    </BabelPanel>
  );
}

/** The run's numbers in a row: the last floor's points and time, the total,
 *  coins, lives and the pacts' multiplier (summary and antesala) */
export function BabelRunStats() {
  const { t } = useTranslation();
  const cards = useBabelStore((s) => s.cards);
  const coins = useBabelStore((s) => s.coins);
  const lives = useBabelStore((s) => s.lives);
  const results = useBabelStore((s) => s.results);
  const result = results[results.length - 1];
  const isMobile = useMobileLayout();
  const effects = computeEffects(cards);
  const timeBonus = result ? floorTimeBonus(result, effects) : 0;
  if (!result) return null;
  // The same numbers as the floor's score screen: the floor's points with the
  // multiplier (its yellow row) and the run's points so far (every floor × the
  // pacts, «TU PUNTUACIÓN ACTUAL»; after the first floor, the same number)
  const mult = runMultiplier(results, effects);
  const floorPoints = Math.round(
    (result.points +
      timeBonus +
      (result.perfect ? perfectBonus(effects) : 0) +
      (result.bet ?? 0) +
      floorClimbPoints(result, effects) +
      floorCoinPoints(result, effects)) *
      mult,
  );
  const runScore = runPoints(results, effects);
  return (
    <div className="stat-grid babel-v4-stats">
      <StatBox
        accent="yellow"
        label={isMobile ? t("babel.stats.thisRound") : t("babel.stats.points")}
        value={floorPoints}
        note={
          timeBonus > 0 && mult === 1
            ? t("babel.stats.pointsNote", {
                letters: result.points,
                time: timeBonus,
              })
            : undefined
        }
        size="sm"
      />
      <StatBox
        accent="cyan"
        label={t("babel.stats.total")}
        value={runScore}
        size="sm"
      />
      <StatBox
        accent="white"
        label={t("babel.stats.time_short")}
        value={`${result.timeLeft}${t("common.seconds")}`}
        size="sm"
      />
      <StatBox
        accent="orange"
        label={t("babel.coins")}
        value={coins}
        size="sm"
        icon={<Coin />}
      />
      <StatBox
        accent="green"
        label={t("babel.lives")}
        value={lives}
        size="sm"
        icon={<HeartIcon />}
      />
      <StatBox
        accent="pink"
        label={t("babel.stats.pacts")}
        value={`×${formatMultiplier(effects.scoreMultiplier)}`}
        size="sm"
      />
    </div>
  );
}
