import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { BabelMini } from "../../atoms/BabelCard";
import BabelGlyph from "../../atoms/BabelGlyph";
import SegmentedTabs from "../../atoms/SegmentedTabs";
import { cardRows, type CardOrder, type RunCards } from "../../modes/babel/cardGains";
import { CARD_BY_ID, isBonusCard, unspent } from "../../modes/babel/cards";
import { EVENT_GLYPH } from "../../modes/babel/eventRewards";
import useCardText from "../../modes/babel/useCardText";
import useGainText from "../../modes/babel/useGainText";
import BabelCardPeek from "./BabelCardPeek";

/**
 * A run's cards with what each one gave it (cardGains.ts): its points, the
 * floor it was taken on and its seconds and coins; the ones that help another
 * way say how. By points or by floor. A tap opens the card, with its numbers.
 * At the end, in the history and, while playing, in TUS CARTAS.
 */
export default function BabelCardGains({
  run,
  descriptions = false,
  newCardId,
  selectedId,
  onSelect,
}: {
  run: RunCards;
  /** With what each card does (while playing) */
  descriptions?: boolean;
  /** Just picked: tagged NUEVA */
  newCardId?: string | null;
  /** The card seen beside the list (computers), instead of in a window */
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [peek, setPeek] = useState<string | null>(null);
  const [order, setOrder] = useState<CardOrder>("points");
  const rows = useMemo(() => cardRows(run, order), [run, order]);
  const { signed, besides, taken } = useGainText();
  const text = useCardText();

  if (!rows.length) return <p className="babel-panel__empty">{t("babel.effects.none")}</p>;
  const last = run.floors[run.floors.length - 1]?.floor;
  return (
    <div className="babel-gains">
      <div className="babel-gains__head">
        <p className="babel-gains__hint">
          {run.live && last ? t("babel.gains.hintLive", { n: last }) : t("babel.gains.hint")}
        </p>
        {rows.length > 1 && (
          <SegmentedTabs
            size="sm"
            className="babel-gains__order"
            tabs={[
              { key: "points", label: t("babel.gains.byPoints") },
              { key: "floor", label: t("babel.gains.byFloor") },
            ]}
            active={order}
            onChange={setOrder}
          />
        )}
      </div>
      <ul className="babel-gains__list">
        {rows.map((r) => {
          const { card, reward, gain } = r;
          const kind = !card ? "event" : isBonusCard(card.id) ? "bonus" : (CARD_BY_ID[card.id]?.kind ?? "advantage");
          // One-use cards: crossed out when used, "×2" with several
          const left = !card || isBonusCard(card.id) || card.count === undefined ? null : unspent(card);
          const used = reward?.used || (left !== null && left <= 0);
          const name = t(card ? `babel.cards.${r.id}.name` : `babel.event.${r.id}.name`);
          const more = besides(r, run);
          return (
            <li key={r.id}>
              <button
                type="button"
                className={`babel-gains__row is-${kind} ${used ? "is-spent" : ""} ${selectedId === r.id ? "is-selected" : ""}`}
                onClick={() => (onSelect ? onSelect(r.id) : setPeek(r.id))}
                aria-pressed={onSelect ? selectedId === r.id : undefined}
              >
                {card ? (
                  <BabelMini cardId={card.id} families />
                ) : (
                  <span className="babel-mini babel-mini--event" aria-hidden="true">
                    <BabelGlyph id={EVENT_GLYPH[reward!.id]} />
                  </span>
                )}
                <span className="babel-gains__text">
                  <strong>
                    {used ? <s>{name}</s> : name}
                    {left !== null && left > 1 && <span className="babel-card__count">×{left}</span>}
                    {r.id === newCardId && <span className="babel-card__badge">{t("babel.new")}</span>}
                  </strong>
                  <small>
                    {r.taken.length > 0 && <span className="babel-gains__floor">{taken(r)}</span>}
                    {card?.upgraded && <span className="babel-card__up">{t("babel.upgraded")}</span>}
                    {used && <span>{t("babel.used")}</span>}
                    {more && <span>{more}</span>}
                  </small>
                  {descriptions && <span className="babel-gains__desc">{text(card ?? reward!)}</span>}
                </span>
                {gain.points !== 0 && <b className={gain.points < 0 ? "is-minus" : ""}>{signed(gain.points)}</b>}
              </button>
            </li>
          );
        })}
      </ul>
      {peek && <BabelCardPeek id={peek} run={run} order={order} onClose={() => setPeek(null)} />}
    </div>
  );
}
