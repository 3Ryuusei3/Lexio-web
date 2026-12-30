/**
 * BABEL's points, a floor's and the whole run's: the sum with its multiplier
 * in one line, which opens a window with where it all comes from. The number
 * alone on the screen, the rest on a tap (asked for by the user).
 */
import { useTranslation } from "react-i18next";

import Chevron from "../../atoms/Chevron";
import { formatMultiplier } from "../../atoms/BabelCard";
import useMobileLayout from "../../hooks/useMobileLayout";

export function PointsSum({
  sum,
  mult,
  shown = true,
  onOpen,
}: {
  sum: string;
  mult: number;
  /** Not yet: its room is kept */
  shown?: boolean;
  onOpen?: () => void;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  return (
    <button
      type="button"
      className={`babel-floor-sum ${shown ? "" : "is-pending"}`}
      onClick={onOpen}
      aria-hidden={!shown || undefined}
    >
      <b>{sum}</b>
      <span>
        {isMobile && t("babel.score.multipliers")} ×{formatMultiplier(mult)}
        <Chevron className="babel-floor-sum__chevron" width={4} />
      </span>
    </button>
  );
}
