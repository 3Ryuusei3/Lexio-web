import { useTranslation } from "react-i18next";

import { bonusAmount, CARD_BY_ID, isBonusCard, type OwnedCard } from "./cards";
import { eventDescKey, eventRewardParams, type EventReward } from "./eventRewards";

/** An improved pact that punishes less instead of gaining a perk (Barra
 *  pesada): its text, that takes the place of the usual one (null: any other) */
export const softerPact = (i18n: { exists: (key: string) => boolean }, id: string, halved = false) => {
  const key = `babel.cards.${id}.${halved ? "descHalfUp" : "descUp"}`;
  return CARD_BY_ID[id]?.kind === "pact" && i18n.exists(key) ? key : null;
};

/** What one of your cards (or a reward of the event) does, as you have it:
 *  improved, halved, stacked */
export default function useCardText() {
  const { t, i18n } = useTranslation();
  return (c: OwnedCard | EventReward): string => {
    if ("tier" in c) return t(eventDescKey(c.id, c.tier), eventRewardParams(c, i18n.language));
    const key = `babel.cards.${c.id}`;
    if (isBonusCard(c.id)) return t(`${key}.desc`, { n: bonusAmount(c.id, c.power ?? 1) });
    const card = CARD_BY_ID[c.id];
    const softer = c.upgraded && softerPact(i18n, c.id, (c.power ?? 1) < 1);
    if (softer) return t(softer);
    const desc = t((c.power ?? 1) < 1 ? `${key}.descHalf` : c.upgraded && card?.upgradable ? `${key}.descUp` : `${key}.desc`, {
      defaultValue: t(`${key}.desc`),
    });
    return c.upgraded && card?.kind === "pact" ? `${desc} · ${t("babel.upgrade.perk")}: ${t(`${key}.perk`)}` : desc;
  };
}
