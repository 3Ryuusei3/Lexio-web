/**
 * Pieces of the admin page (/admin): a sortable table, number tiles, bars,
 * a button that asks twice. Plain on purpose: a tool, not the game.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

export interface Column<T> {
  key: string;
  label: string;
  value: (row: T) => string | number | null | undefined;
  render?: (row: T) => ReactNode;
  align?: "left" | "right";
  /** Width hint, in ch */
  width?: number;
}

/** A table that sorts by any column (tap its head) and shows a total row */
export function Table<T>({
  rows,
  columns,
  rowKey,
  onRow,
  initialSort,
  limit,
  totals,
  empty,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T, i: number) => string | number;
  onRow?: (row: T) => void;
  initialSort?: { key: string; desc?: boolean };
  limit?: number;
  totals?: Record<string, ReactNode>;
  empty?: string;
}) {
  const { t } = useTranslation();
  const [sort, setSort] = useState(initialSort ?? null);
  const [shown, setShown] = useState(limit ?? Infinity);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    return [...rows].sort((a, b) => {
      const va = col.value(a);
      const vb = col.value(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      const r = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb));
      return sort.desc ? -r : r;
    });
  }, [rows, columns, sort]);

  if (!rows.length) return <p className="adm-empty">{empty ?? t("admin.page.empty")}</p>;
  return (
    <div className="adm-table-wrap">
      <table className="adm-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={c.align === "left" ? "is-left" : ""}
                style={c.width ? { minWidth: `${c.width}ch` } : undefined}
                onClick={() =>
                  setSort((s) => (s?.key === c.key ? { key: c.key, desc: !s.desc } : { key: c.key, desc: true }))
                }
              >
                {c.label}
                {sort?.key === c.key ? (sort.desc ? " ↓" : " ↑") : ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, shown).map((r, i) => (
            <tr key={rowKey(r, i)} className={onRow ? "is-link" : ""} onClick={onRow ? () => onRow(r) : undefined}>
              {columns.map((c) => (
                <td key={c.key} className={c.align === "left" ? "is-left" : ""}>
                  {c.render ? c.render(r) : (c.value(r) ?? "–")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {totals && (
          <tfoot>
            <tr>
              {columns.map((c) => (
                <td key={c.key} className={c.align === "left" ? "is-left" : ""}>
                  {totals[c.key] ?? ""}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
      {sorted.length > shown && (
        <button type="button" className="adm-btn adm-more" onClick={() => setShown((n) => n + (limit ?? 100))}>
          {t("admin.page.more", { n: sorted.length - shown })}
        </button>
      )}
    </div>
  );
}

export function Kpis({
  items,
}: {
  items: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" }[];
}) {
  return (
    <dl className="adm-kpis">
      {items.map((k) => (
        <div key={k.label}>
          <dt>{k.label}</dt>
          <dd className={k.tone ? `is-${k.tone}` : undefined}>{k.value}</dd>
          {k.sub != null && <small>{k.sub}</small>}
        </div>
      ))}
    </dl>
  );
}

/** Stacked bars (one per label) with a legend; hover shows the numbers */
export function Bars({
  bars,
  series,
  height = 140,
}: {
  bars: { label: string; values: Record<string, number> }[];
  series: { key: string; label: string; color: string }[];
  height?: number;
}) {
  const max = Math.max(1, ...bars.map((b) => series.reduce((n, s) => n + (b.values[s.key] ?? 0), 0)));
  const w = 10;
  return (
    <figure className="adm-bars">
      <div className="adm-bars__plot">
        <span className="adm-bars__max">{max}</span>
        <svg viewBox={`0 0 ${bars.length * w} 100`} preserveAspectRatio="none" style={{ height }}>
          {bars.map((b, i) => {
            let y = 100;
            const total = series.reduce((n, s) => n + (b.values[s.key] ?? 0), 0);
            return (
              <g key={b.label}>
                <title>
                  {`${b.label}: ${total}` +
                    series
                      .filter((s) => b.values[s.key])
                      .map((s) => `\n${s.label}: ${b.values[s.key]}`)
                      .join("")}
                </title>
                <rect x={i * w} y={0} width={w} height={100} className="adm-bars__hit" />
                {series.map((s) => {
                  const v = b.values[s.key] ?? 0;
                  if (!v) return null;
                  const h = (v / max) * 98;
                  y -= h;
                  return <rect key={s.key} x={i * w + 1} y={y} width={w - 2} height={h} fill={s.color} />;
                })}
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption>
        <span className="adm-bars__axis">
          <span>{bars[0]?.label}</span>
          <span>{bars[bars.length - 1]?.label}</span>
        </span>
        <span className="adm-legend">
          {series.map((s) => (
            <span key={s.key}>
              <i style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </span>
      </figcaption>
    </figure>
  );
}

/** Horizontal bars: label, bar, number (a share of the biggest) */
export function HBars({ rows }: { rows: { label: string; value: number; sub?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="adm-hbars">
      {rows.map((r) => (
        <li key={r.label}>
          <span className="adm-hbars__label">{r.label}</span>
          <span className="adm-hbars__bar">
            <i style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="adm-hbars__value">
            {r.value}
            {r.sub ? <small> {r.sub}</small> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Asks once more before doing it (no browser dialogs) */
export function Confirm({
  label,
  confirm,
  onConfirm,
  danger,
  disabled,
}: {
  label: string;
  confirm: string;
  onConfirm: () => Promise<unknown> | void;
  danger?: boolean;
  disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const id = window.setTimeout(() => setAsking(false), 4000);
    return () => window.clearTimeout(id);
  }, [asking]);
  return (
    <button
      type="button"
      className={`adm-btn ${danger || asking ? "is-danger" : ""}`}
      disabled={disabled || busy}
      onClick={async () => {
        if (!asking) return setAsking(true);
        setAsking(false);
        setBusy(true);
        try {
          await onConfirm();
        } finally {
          setBusy(false);
        }
      }}
    >
      {asking ? confirm : label}
    </button>
  );
}

/** A section's block with a title and optional actions on the right */
export function Panel({
  title,
  hint,
  actions,
  children,
}: {
  title: string;
  /** One plain line saying what it shows */
  hint?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="adm-panel">
      <header>
        <h2>{title}</h2>
        {actions && <div className="adm-panel__actions">{actions}</div>}
      </header>
      {hint && <p className="adm-panel__hint">{hint}</p>}
      {children}
    </section>
  );
}

/** Detail kept folded: only for who wants to dig */
export function MoreData({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <details className="adm-more-data" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{open ? t("admin.page.lessData") : t("admin.page.moreData")}</summary>
      {open && <div className="adm-more-data__body">{children}</div>}
    </details>
  );
}

/** Segmented choice (period, filter) */
export function Choice<K extends string | number>({
  value,
  options,
  onChange,
}: {
  value: K;
  options: { key: K; label: string }[];
  onChange: (k: K) => void;
}) {
  return (
    <span className="adm-choice" role="tablist">
      {options.map((o) => (
        <button
          key={String(o.key)}
          type="button"
          role="tab"
          aria-selected={o.key === value}
          className={o.key === value ? "is-on" : ""}
          onClick={() => onChange(o.key)}
        >
          {o.label}
        </button>
      ))}
    </span>
  );
}

export function Status({ loading, error }: { loading: boolean; error?: string }) {
  const { t } = useTranslation();
  if (error) return <p className="adm-error">{t("admin.page.error")}: {error}</p>;
  if (loading) return <p className="adm-empty">{t("admin.page.loading")}</p>;
  return null;
}

