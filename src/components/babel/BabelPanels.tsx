import { useState } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import { BabelMini } from "../../atoms/BabelCard";
import { BabelCardsModal } from "../../atoms/BabelFloorBar";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import { CARD_BY_ID, computeEffects } from "../../modes/babel/cards";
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
export function BabelCardsPanel({ newCardId }: { newCardId?: string | null }) {
  const { t } = useTranslation();
  const cards = useBabelStore((s) => s.cards);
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
              return (
                <li
                  key={c.id}
                  className={`babel-cards-panel__item is-${kind} ${c.id === newCardId ? "is-new" : ""}`}
                >
                  <BabelMini cardId={c.id} />
                  <span className="babel-cards-panel__text">
                    <strong>
                      {t(`babel.cards.${c.id}.name`)}
                      {c.id === newCardId && (
                        <span className="babel-card__badge">{t("babel.new")}</span>
                      )}
                    </strong>
                    <small>
                      {t(
                        c.upgraded && CARD_BY_ID[c.id]?.upgradable
                          ? `babel.cards.${c.id}.descUp`
                          : `babel.cards.${c.id}.desc`,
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
      <BabelCardsModal open={open} onClose={() => setOpen(false)} newCardId={newCardId} />
    </BabelPanel>
  );
}

/** What comes next: letters, goal, time and challenges of the next floor */
export function BabelNextPanel({ floor }: { floor: number }) {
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
  const [cMin, cMax] = spec.challenges.map((n) =>
    Math.max(0, n - (e.shield ? 1 : 0)),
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
      ? { key: "life", label: label("bossLife"), value: `${spec.objective} %` }
      : {
          key: "goal",
          label: label("goal"),
          value: `${floorObjective(floor, gameDifficulty, e)} %`,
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

  return (
    <BabelPanel
      tone={isBoss ? "pink" : "orange"}
      label={isBoss ? t("babel.stats.nextBoss") : t("babel.stats.next", { floor })}
      className="babel-next-panel"
    >
      {isBoss && bossId && (
        <strong className="babel-next-panel__boss">
          {t(`babel.bosses.${bossId}.name`)}
        </strong>
      )}
      <dl className="babel-next-panel__grid">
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
