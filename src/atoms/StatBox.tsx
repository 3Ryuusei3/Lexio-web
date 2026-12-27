interface StatBoxProps {
  label: string;
  value: string | number;
  valueClassName?: string;
  size?: "sm" | "md";
  /** Highlight the whole tile (good result / penalty) */
  tone?: "good" | "bad";
  /** What changed this level, shown small after the value: "+48", "−2s" */
  delta?: string;
  /** Colour of the tile's band and number (inside a .stat-grid) */
  accent?: "yellow" | "cyan" | "red" | "orange" | "green" | "white" | "pink";
  /** Small symbol right after the number (coins, lives…) */
  icon?: React.ReactNode;
  /** One small line under the number ("74 + 36 POR TIEMPO") */
  note?: string;
}

/** Dark tile: small label on top, big yellow number */
export default function StatBox({
  label,
  value,
  valueClassName = "",
  size = "md",
  tone,
  delta,
  accent,
  icon,
  note,
}: StatBoxProps) {
  const sizeClass = size === "sm" ? "score__container--box-sm" : "";

  return (
    <div
      className={`score__container--box ${sizeClass} stat-box ${tone ? `stat-box--${tone}` : ""} ${accent ? `stat-box--${accent}` : ""} ${icon ? "stat-box--symbol" : ""}`}
    >
      <p>{label}</p>
      {/* (its length, a symbol as two more: long numbers shrink to fit the
          tile on phones) */}
      <h3 className={valueClassName} data-len={Math.min(String(value).length + (icon ? 2 : 0), 8)}>
        {value}
        {icon && (
          <span className="stat-box__icon" aria-hidden="true">
            {icon}
          </span>
        )}
        {delta && <small className="stat-delta">({delta})</small>}
      </h3>
      {note && <small className="stat-box__note">{note}</small>}
    </div>
  );
}
