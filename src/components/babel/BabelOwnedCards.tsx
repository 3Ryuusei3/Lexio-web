import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import useBabelStore from "../../store/useBabelStore";
import { CARD_BY_ID, type OwnedCard, isBonusCard, listedCards } from "../../modes/babel/cards";

interface Props {
  /** Pick mode (exorcist / blacksmith): only these cards, clickable */
  selectable?: string[];
  onSelect?: (cardId: string) => void;
  /** The one chosen (it still needs confirming) */
  selectedId?: string | null;
  /** Columns: advantages | pacts (| bonuses, when there are some) */
  split?: boolean;
  /** Card just picked: tagged NUEVA */
  newCardId?: string | null;
  /** Someone else's cards (a run in the history), not the run's */
  cards?: OwnedCard[];
  /** A card tapped (to see it whole) */
  onPeek?: (card: OwnedCard) => void;
}

/** The cards the player has (advantages, pacts and the elite floors'
 *  bonuses); to pick from (selectable): never a bonus */
export default function BabelOwnedCards({
  selectable,
  onSelect,
  selectedId = null,
  split = false,
  newCardId,
  cards: given,
  onPeek,
}: Props) {
  const { t } = useTranslation();
  const own = useBabelStore((s) => s.cards);
  const all = given ?? own;
  // (relics and old bonuses: their own column)
  const bonuses = selectable
    ? []
    : all.filter((c) => isBonusCard(c.id) || CARD_BY_ID[c.id]?.kind === "relic");
  const cards = listedCards(all);
  const shown = selectable ? cards.filter((c) => selectable.includes(c.id)) : cards;

  if (shown.length + bonuses.length === 0) {
    return <p className="babel-owned__empty">{t("babel.effects.none")}</p>;
  }

  const list = (items: OwnedCard[]) => (
    <div className="babel-owned__list">
      {items.map((c) => (
        <BabelCard
          key={c.id}
          cardId={c.id}
          upgraded={c.upgraded}
          power={c.power}
          count={c.count}
          spent={c.spent}
          variant="row"
          badge={c.id === newCardId ? t("babel.new") : undefined}
          selected={selectedId === c.id}
          onClick={onSelect ? () => onSelect(c.id) : onPeek ? () => onPeek(c) : undefined}
        />
      ))}
    </div>
  );

  if (!split) return <div className="babel-owned">{list([...shown, ...bonuses])}</div>;

  const advantages = shown.filter((c) => CARD_BY_ID[c.id]?.kind === "advantage");
  const pacts = shown.filter((c) => CARD_BY_ID[c.id]?.kind === "pact");
  const strategies = shown.filter((c) => CARD_BY_ID[c.id]?.kind === "strategy");
  return (
    <div
      className={`babel-owned babel-owned--split ${bonuses.length || strategies.length ? "has-bonus" : ""} ${bonuses.length && strategies.length ? "has-strategy" : ""}`}
    >
      <section className="babel-owned__column">
        <p className="babel-owned__title babel-owned__title--advantage">
          {t("babel.owned.advantages")} ({advantages.length})
        </p>
        {advantages.length ? (
          list(advantages)
        ) : (
          <p className="babel-owned__none">{t("babel.owned.noAdvantages")}</p>
        )}
      </section>
      <section className="babel-owned__column">
        <p className="babel-owned__title babel-owned__title--pact">
          {t("babel.owned.pacts")} ({pacts.length})
        </p>
        {pacts.length ? (
          list(pacts)
        ) : (
          <p className="babel-owned__none">{t("babel.owned.noPacts")}</p>
        )}
      </section>
      {strategies.length > 0 && (
        <section className="babel-owned__column">
          <p className="babel-owned__title babel-owned__title--strategy">
            {t("babel.owned.strategies")} ({strategies.length})
          </p>
          {list(strategies)}
        </section>
      )}
      {bonuses.length > 0 && (
        <section className="babel-owned__column">
          <p className="babel-owned__title babel-owned__title--bonus">
            {t(
              bonuses.some((c) => isBonusCard(c.id)) ? "babel.owned.bonuses" : "babel.owned.relics",
            )}{" "}
            ({bonuses.length})
          </p>
          {list(bonuses)}
        </section>
      )}
    </div>
  );
}
