import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import useMobileLayout from "../../hooks/useMobileLayout";
import useBabelStore from "../../store/useBabelStore";
import { CARD_BY_ID, canUpgrade } from "../../modes/babel/cards";
import { softerPact } from "../../modes/babel/useCardText";

/** What improving a card does, in words: an advantage's better effect, or
 *  the perk a pact gains (same punishment and multiplier; or a smaller
 *  punishment) */
export function useUpgradeText() {
  const { t, i18n } = useTranslation();
  return (cardId: string) => {
    const card = CARD_BY_ID[cardId];
    if (!card) return { before: "", after: "" };
    // A pact: same punishment and multiplier, and a perk
    if (card.kind === "pact") {
      return {
        before: t(`babel.cards.${cardId}.desc`),
        after: t(softerPact(i18n, cardId) ?? `babel.cards.${cardId}.perk`),
      };
    }
    return {
      before: t(`babel.cards.${cardId}.desc`),
      after: t(`babel.cards.${cardId}.descUp`),
    };
  };
}

/** The cards to improve, by how many there are: more than four, lower ones
 *  with only what each becomes, so that they all fit the window */
export const forgeGrid = (many: number) => ({
  className: `babel-choice--forge ${many > 4 ? "is-many" : ""} ${many > 8 ? "is-crowded" : ""} ${many > 10 ? "is-packed" : ""}`,
  style:
    many > 4
      ? ({
          // (more than ten: wider ones, so three rows of them are lower)
          "--cols": many > 10 ? 4 : many > 8 ? 5 : many > 6 ? 4 : 3,
          "--card": many > 10 ? "14.5rem" : many > 8 ? "11.25rem" : "14rem",
        } as React.CSSProperties)
      : undefined,
});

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
  const grid = forgeGrid(cards.length);
  return (
    <div className={`babel-choice babel-upgrade-pick ${grid.className}`} style={grid.style}>
      {cards.map((c) => (
        <BabelCard
          key={c.id}
          cardId={c.id}
          power={c.power}
          variant={isMobile || cards.length > 4 ? "wide" : "tall"}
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
