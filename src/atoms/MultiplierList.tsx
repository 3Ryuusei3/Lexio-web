/**
 * What a BABEL multiplier is made of, each part with what it adds (they add
 * up, they don't multiply each other): a floor's (its points screen) or the
 * run's (its end).
 */
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import { CARD_BY_ID } from "../modes/babel/cards";
import type { MultiplierPart } from "../modes/babel/economy";
import useMobileLayout from "../hooks/useMobileLayout";
import { BabelMini, formatMultiplier } from "./BabelCard";

export const partName = (p: MultiplierPart, t: TFunction) =>
  CARD_BY_ID[p.id] ? t(`babel.cards.${p.id}.name`) : t(`babel.score.mult.${p.id}`, { n: p.n });

/** +0,25 (the start, a plain 1) */
export const partAdds = (p: MultiplierPart) =>
  p.id === "base" ? formatMultiplier(p.add) : `${p.add < 0 ? "−" : "+"}${formatMultiplier(Math.abs(p.add))}`;

/** Where every run starts: a flag */
const StartFlag = () => (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <path d="M5 3a1.5 1.5 0 0 1 3 0v.6h10.6a1 1 0 0 1 .8 1.6L17 8.5l2.4 3.3a1 1 0 0 1-.8 1.6H8V21a1.5 1.5 0 0 1-3 0z" />
  </svg>
);

export default function MultiplierList({
  parts,
  chips = false,
}: {
  parts: MultiplierPart[];
  /** Small: only the icons with what each adds (the cards are beside it) */
  chips?: boolean;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const many = !chips && parts.length > 7;
  return (
    <ul
      className={`babel-mults ${chips ? "babel-mults--chips" : many ? "is-many" : ""}`}
      style={{ "--rows": many ? Math.ceil(parts.length / 2) : parts.length } as React.CSSProperties}
    >
      {parts.map((p) => (
        <li key={p.id}>
          {CARD_BY_ID[p.id] ? (
            <BabelMini cardId={p.id} />
          ) : (
            <span className="babel-mults__sign" aria-hidden="true">
              {p.id === "climb" ? "▲" : p.id === "base" ? <StartFlag /> : "+"}
            </span>
          )}
          <span>{(chips || isMobile) && p.id === "climb" ? t("babel.score.mult.climbShort", { n: p.n }) : partName(p, t)}</span>
          <b>{partAdds(p)}</b>
        </li>
      ))}
    </ul>
  );
}
