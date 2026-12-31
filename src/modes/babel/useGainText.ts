import { useTranslation } from "react-i18next";

import { cardHelp, isUnplayed, nothingLabel, type CardRow, type RunCards } from "./cardGains";

/** What a card gave, in words: the same in the list and in its window */
export default function useGainText() {
  const { t, i18n } = useTranslation();
  /** +1.234 · −50 */
  const signed = (n: number) =>
    `${n < 0 ? "−" : "+"}${new Intl.NumberFormat(i18n.language, {
      useGrouping: "always",
    } as unknown as Intl.NumberFormatOptions).format(Math.abs(n))}`;

  /** What it gave besides points (`numbers`: its seconds and coins too);
   *  nothing at all: how it helped, or that it gave nothing */
  const besides = ({ id, gain, floor }: CardRow, run: RunCards, numbers = true) => {
    const amounts = [
      ...(gain.seconds ? [`${signed(gain.seconds)} ${t("common.seconds")}`] : []),
      ...(gain.coins ? [t("babel.gains.coins", { count: Math.abs(gain.coins), n: signed(gain.coins) })] : []),
    ];
    const parts = numbers ? [...amounts] : [];
    const help = cardHelp(id);
    const gave = amounts.length > 0 || gain.points !== 0;
    if (!gave && run.live && isUnplayed({ floor }, run.floors)) parts.push(t("babel.gains.unplayed"));
    else if (help !== "none") parts.push(t(`babel.gains.${help}`));
    else if (!gave) {
      const key = nothingLabel(id, run.floors);
      // (it may still give something)
      parts.push(t(`babel.gains.${run.live && key === "nothing" ? "nothingYet" : key}`));
    }
    return parts.join(" · ");
  };
  /** Where it was taken: PISO 3, or PISOS 4 Y 8 (a crown from each elite) */
  const taken = ({ taken: floors }: Pick<CardRow, "taken">) =>
    floors.length > 1
      ? t("babel.gains.onFloors", { list: floors.slice(0, -1).join(", "), last: floors[floors.length - 1] })
      : t("babel.gains.onFloor", { n: floors[0] });
  return { signed, besides, taken };
}
