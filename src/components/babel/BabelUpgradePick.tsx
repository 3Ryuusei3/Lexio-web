import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import useMobileLayout from "../../hooks/useMobileLayout";
import useBabelStore from "../../store/useBabelStore";
import { CARD_BY_ID, canUpgrade } from "../../modes/babel/cards";

/** What improving a card does, in words: an advantage's better effect, or
 *  the perk a pact gains (same punishment and multiplier) */
export function useUpgradeText() {
  const { t } = useTranslation();
  return (cardId: string) => {
    const card = CARD_BY_ID[cardId];
    if (!card) return { before: "", after: "" };
    // A pact: same punishment and multiplier, and a perk
    if (card.kind === "pact") {
      return {
        before: t(`babel.cards.${cardId}.desc`),
        after: t(`babel.cards.${cardId}.perk`),
      };
    }
    return {
      before: t(`babel.cards.${cardId}.desc`),
      after: t(`babel.cards.${cardId}.descUp`),
    };
  };
}

/** The cards that can be improved, each one saying what it becomes */
export default function BabelUpgradePick({
  onPick,
  selected,
}: {
  onPick?: (cardId: string) => void;
  selected?: string | null;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const cards = useBabelStore((s) => s.cards).filter(canUpgrade);
  const text = useUpgradeText();
  return (
    <div className="babel-choice babel-upgrade-pick">
      {cards.map((c) => (
        <BabelCard
          key={c.id}
          cardId={c.id}
          power={c.power}
          variant={isMobile ? "wide" : "tall"}
          selected={selected === c.id}
          onClick={onPick ? () => onPick(c.id) : undefined}
          footer={
            <span className="babel-upgrade-preview">
              <small>{t("babel.upgrade.becomes")}</small>
              {text(c.id).after}
            </span>
          }
        />
      ))}
    </div>
  );
}
