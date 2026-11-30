import { useTranslation } from "react-i18next";

interface LevelJumpProps {
  /** Level just played */
  from: number;
  /** Level to play next */
  to: number;
  /** Word on the stickers (default "NIVEL"; BABEL: "PISO") */
  label?: string;
  /** Without the "+n" over the arrow */
  hidePlus?: boolean;
}

/**
 * How far the player moved: "NIVEL 3 → NIVEL 8" as two stickers and the
 * jump (+5) between them.
 */
export default function LevelJump({ from, to, label, hidePlus = false }: LevelJumpProps) {
  const { t } = useTranslation();
  const jump = to - from;
  const word = label ?? t("lobby.level");

  return (
    <div className="level-jump" aria-label={`${t("lobby.youAdvanced")} ${jump}`}>
      <span className="level-jump__level">
        <small>{word}</small>
        {from}
      </span>
      <span className="level-jump__arrow" aria-hidden="true">
        {!hidePlus && <span className="level-jump__plus">+{jump}</span>}
        <svg viewBox="0 0 40 16">
          <path d="M2 8h32m-7-6 7 6-7 6" />
        </svg>
      </span>
      <span className="level-jump__level level-jump__level--next">
        <small>{word}</small>
        {to}
      </span>
    </div>
  );
}
