import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { BabelEventRewardCard, BabelMini } from "../../atoms/BabelCard";
import BabelGlyph from "../../atoms/BabelGlyph";
import { BabelCardPeek, PeekWindow } from "./BabelPanels";
import { cardGains, cardHelp, nothingLabel, type CardGain } from "../../modes/babel/cardGains";
import { CARD_BY_ID, isBonusCard, type OwnedCard } from "../../modes/babel/cards";
import type { FloorResult, ScoreBreakdown } from "../../modes/babel/economy";
import { EVENT_GLYPH, type EventReward } from "../../modes/babel/eventRewards";

const NOTHING: CardGain = { points: 0, seconds: 0, coins: 0 };

/**
 * A run's cards at its end, with what each one gave it: the points first
 * (cardGains.ts), and the seconds and coins under its name. The ones that
 * help another way say how. A tap opens the card.
 */
export default function BabelCardGains({
  cards,
  floors,
  score,
  events,
}: {
  cards: OwnedCard[];
  floors: FloorResult[];
  score: Pick<ScoreBreakdown, "coins" | "noErrors">;
  /** The event's rewards that go on, after the cards */
  events: EventReward[];
}) {
  const { t, i18n } = useTranslation();
  const [peek, setPeek] = useState<string | null>(null);
  const gains = useMemo(() => cardGains(cards, floors, score), [cards, floors, score]);
  const num = (n: number) =>
    `${n < 0 ? "−" : "+"}${new Intl.NumberFormat(i18n.language, {
      useGrouping: "always",
    } as unknown as Intl.NumberFormatOptions).format(Math.abs(n))}`;

  const rows = [
    ...cards.map((c) => ({
      id: c.id,
      name: t(`babel.cards.${c.id}.name`),
      kind: isBonusCard(c.id) ? "bonus" : (CARD_BY_ID[c.id]?.kind ?? "advantage"),
      mini: <BabelMini cardId={c.id} families />,
      gain: gains[c.id] ?? NOTHING,
      upgraded: c.upgraded,
    })),
    ...events.map((r) => ({
      id: r.id as string,
      name: t(`babel.event.${r.id}.name`),
      kind: "event",
      mini: (
        <span className="babel-mini babel-mini--event" aria-hidden="true">
          <BabelGlyph id={EVENT_GLYPH[r.id]} />
        </span>
      ),
      gain: gains[r.id] ?? NOTHING,
      upgraded: false,
    })),
  ].sort((a, b) => b.gain.points - a.gain.points);

  /** What it gave besides points; nothing at all: how it helped */
  const besides = (id: string, g: CardGain) => {
    const parts = [
      ...(g.seconds ? [`${num(g.seconds)} ${t("common.seconds")}`] : []),
      ...(g.coins ? [t("babel.gains.coins", { count: Math.abs(g.coins), n: num(g.coins) })] : []),
    ];
    const help = cardHelp(id);
    if (help !== "none") parts.push(t(`babel.gains.${help}`));
    else if (!parts.length && !g.points) parts.push(t(`babel.gains.${nothingLabel(id, floors)}`));
    return parts.join(" · ");
  };

  if (!rows.length) return <p className="babel-panel__empty">{t("babel.effects.none")}</p>;
  const card = cards.find((c) => c.id === peek);
  const reward = events.find((r) => r.id === peek);
  return (
    <div className="babel-gains">
      <p className="babel-gains__hint">{t("babel.gains.hint")}</p>
      <ul className="babel-gains__list">
        {rows.map((r) => {
          const more = besides(r.id, r.gain);
          return (
            <li key={r.id}>
              <button type="button" className={`babel-gains__row is-${r.kind}`} onClick={() => setPeek(r.id)}>
                {r.mini}
                <span className="babel-gains__text">
                  <strong>{r.name}</strong>
                  {(more || r.upgraded) && (
                    <small>
                      {r.upgraded && <span className="babel-card__up">{t("babel.upgraded")}</span>}
                      {more}
                    </small>
                  )}
                </span>
                {r.gain.points !== 0 && (
                  <b className={r.gain.points < 0 ? "is-minus" : ""}>{num(r.gain.points)}</b>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {card && (
        <BabelCardPeek
          cardId={card.id}
          upgraded={card.upgraded}
          power={card.power}
          count={card.count}
          spent={card.spent}
          owned={cards}
          onClose={() => setPeek(null)}
        />
      )}
      {reward && (
        <PeekWindow label={t(`babel.event.${reward.id}.name`)} onClose={() => setPeek(null)}>
          <BabelEventRewardCard reward={reward} variant="tall" />
        </PeekWindow>
      )}
    </div>
  );
}
