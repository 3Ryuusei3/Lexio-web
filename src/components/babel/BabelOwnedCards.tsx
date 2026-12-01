import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import useBabelStore from "../../store/useBabelStore";
import { CARD_BY_ID, type OwnedCard } from "../../modes/babel/cards";

interface Props {
  /** Pick mode (exorcist / blacksmith): only these cards, clickable */
  selectable?: string[];
  onSelect?: (cardId: string) => void;
  /** The one chosen (it still needs confirming) */
  selectedId?: string | null;
  /** Two columns: advantages | pacts */
  split?: boolean;
  /** Card just picked: tagged NUEVA */
  newCardId?: string | null;
}

/** The cards the player has (advantages and pacts) */
export default function BabelOwnedCards({
  selectable,
  onSelect,
  selectedId = null,
  split = false,
  newCardId,
}: Props) {
  const { t } = useTranslation();
  const cards = useBabelStore((s) => s.cards);
  const shown = selectable ? cards.filter((c) => selectable.includes(c.id)) : cards;

  if (shown.length === 0) {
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
          onClick={onSelect ? () => onSelect(c.id) : undefined}
        />
      ))}
    </div>
  );

  if (!split) return <div className="babel-owned">{list(shown)}</div>;

  const advantages = shown.filter((c) => CARD_BY_ID[c.id]?.kind === "advantage");
  const pacts = shown.filter((c) => CARD_BY_ID[c.id]?.kind === "pact");
  return (
    <div className="babel-owned babel-owned--split">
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
    </div>
  );
}
