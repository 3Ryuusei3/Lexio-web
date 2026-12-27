/**
 * Pieces of the admin page (/admin): a sortable table, number tiles, bars,
 * a button that asks twice. Plain on purpose: a tool, not the game.
 * Whatever leads somewhere is a real link (`to`, see ./nav): it can be opened
 * in another tab and the browser's back returns.
 */
import { Fragment, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { DIFFICULTY_COLORS, MODE_COLORS, useFmt } from "./hooks";
import { ModeSymbol } from "./icons";
import { go } from "./nav";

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
  to,
  detail,
  initialSort,
  limit,
  totals,
  empty,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T, i: number) => string | number;
  /** Where a row leads: the whole row, and its first text column as a link */
  to?: (row: T) => string | null | undefined;
  /** …or what it unfolds under it (null: nothing) */
  detail?: (row: T) => (() => ReactNode) | null;
  initialSort?: { key: string; desc?: boolean };
  limit?: number;
  totals?: Record<string, ReactNode>;
  empty?: string;
}) {
  const { t } = useTranslation();
  const [sort, setSort] = useState(initialSort ?? null);
  const [shown, setShown] = useState(limit ?? Infinity);
  const [open, setOpen] = useState<ReadonlySet<string | number>>(new Set());
  const toggle = (key: string | number) =>
    setOpen((was) => {
      const now = new Set(was);
      if (!now.delete(key)) now.add(key);
      return now;
    });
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
  const linkKey = (columns.find((c) => c.align === "left") ?? columns[0]).key;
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
          {sorted.slice(0, shown).map((r, i) => {
            const link = to?.(r);
            const more = link ? null : detail?.(r);
            const key = rowKey(r, i);
            const isOpen = !!more && open.has(key);
            return (
              <Fragment key={key}>
              <tr
                className={link || more ? `is-link ${isOpen ? "is-open" : ""}` : ""}
                // (its own links and buttons do their thing)
                onClick={link || more ? (e) => !(e.target as Element).closest("a, button") && (link ? go(link) : toggle(key)) : undefined}
              >
                {columns.map((c) => {
                  const cell = c.render ? c.render(r) : (c.value(r) ?? "–");
                  return (
                    <td key={c.key} className={c.align === "left" ? "is-left" : ""}>
                      {link && c.key === linkKey ? (
                        <a className="adm-row-link" href={link}>
                          {cell}
                        </a>
                      ) : more && c.key === linkKey ? (
                        <button type="button" className="adm-row-open" aria-expanded={isOpen} onClick={() => toggle(key)}>
                          {cell}
                        </button>
                      ) : (
                        cell
                      )}
                    </td>
                  );
                })}
              </tr>
              {isOpen && (
                <tr className="adm-table__more">
                  <td colSpan={columns.length}>
                    <div>{more()}</div>
                  </td>
                </tr>
              )}
              </Fragment>
            );
          })}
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

/** The shape of the period behind a number, day by day */
function Spark({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const at = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${30 - (v / max) * 27}`);
  return (
    <svg className="adm-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={`0,30 ${at.join(" ")} 100,30`} />
      <polyline points={at.join(" ")} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const tint = (color?: string) => (color ? ({ "--c": color } as CSSProperties) : undefined);

export function Kpis({
  items,
  color,
}: {
  /** The tiles' colour (a mode's, a section's), unless one has its own */
  color?: string;
  items: {
    label: string;
    value: ReactNode;
    sub?: ReactNode;
    tone?: "good" | "bad";
    color?: string;
    /** Day by day, drawn small at the foot */
    trend?: number[];
    /** What it's made of */
    to?: string;
    /** Against the period before (0.1 = 10% more); null: nothing to compare */
    change?: number | null;
  }[];
}) {
  const { t } = useTranslation();
  return (
    <dl className="adm-kpis">
      {items.map((k) => (
        <div key={k.label} className={k.to ? "is-link" : undefined} style={tint(k.color ?? color)}>
          <dt>{k.to ? <a href={k.to}>{k.label}</a> : k.label}</dt>
          <dd className={k.tone ? `is-${k.tone}` : undefined}>
            {k.value}
            {k.change != null && Math.abs(k.change) >= 0.005 && (
              <span className={`adm-change ${k.change > 0 ? "is-up" : "is-down"}`} title={t("admin.page.vsBefore")}>
                {k.change > 0 ? "▲" : "▼"} {Math.round(Math.abs(k.change) * 100)}%
              </span>
            )}
          </dd>
          {k.sub != null && <small>{k.sub}</small>}
          {k.trend && k.trend.length > 1 && <Spark values={k.trend} />}
        </div>
      ))}
    </dl>
  );
}

/** Stacked bars (one per label) with a legend; the numbers of the one under
 *  the mouse, over them; tapping one leads to its games. (The links aren't
 *  tab stops, there can be hundreds: the tables have the same ones) */
export function Bars({
  bars,
  series,
  height = 150,
}: {
  bars: { label: string; values: Record<string, number>; to?: string }[];
  series: { key: string; label: string; color: string; to?: string }[];
  height?: number;
}) {
  const [over, setOver] = useState<number | null>(null);
  const total = (b: (typeof bars)[number]) => series.reduce((n, s) => n + (b.values[s.key] ?? 0), 0);
  const on = over === null ? null : bars[over];
  const max = Math.max(1, ...bars.map(total));
  return (
    <figure className="adm-bars">
      <p className="adm-bars__tip">
        {on && (
          <>
            <b>{on.label}</b> {total(on)}
            {series.length > 1 &&
              series
                .filter((s) => on.values[s.key])
                .map((s) => (
                  <span key={s.key}>
                    <i style={{ background: s.color }} />
                    {s.label} {on.values[s.key]}
                  </span>
                ))}
          </>
        )}
      </p>
      <div className={`adm-bars__plot ${bars.length > 100 ? "is-dense" : ""}`} style={{ height }} onMouseLeave={() => setOver(null)}>
        <span className="adm-bars__max">{max}</span>
        {bars.map((b, i) => {
          const n = total(b);
          const stack = (
            <span className="adm-bars__stack" style={{ height: `${(n / max) * 100}%` }}>
              {series.map((s) => {
                const v = b.values[s.key] ?? 0;
                return v ? <i key={s.key} style={{ flexGrow: v, background: s.color }} /> : null;
              })}
            </span>
          );
          const common = { className: "adm-bars__bar", title: `${b.label}: ${n}`, onMouseEnter: () => setOver(i) };
          return b.to && n > 0 ? (
            <a key={b.label} {...common} href={b.to} tabIndex={-1}>
              {stack}
            </a>
          ) : (
            <span key={b.label} {...common}>
              {stack}
            </span>
          );
        })}
      </div>
      <figcaption>
        <span className="adm-bars__axis">
          <span>{bars[0]?.label}</span>
          <span>{bars[bars.length - 1]?.label}</span>
        </span>
        {series.length > 1 && (
          <span className="adm-legend">
            {series.map((s) => (
              <span key={s.key}>
                <i style={{ background: s.color }} />
                {s.to ? <a href={s.to}>{s.label}</a> : s.label}
              </span>
            ))}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

/** Horizontal bars: label, bar, number (a share of the biggest) */
export function HBars({
  rows,
  color,
  empty,
}: {
  rows: { label: string; value: number; sub?: string; to?: string; color?: string }[];
  color?: string;
  empty?: string;
}) {
  const { t } = useTranslation();
  if (!rows.length) return <p className="adm-empty">{empty ?? t("admin.page.empty")}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="adm-hbars">
      {rows.map((r) => (
        <li key={r.label} className={r.to && r.value ? "is-link" : undefined}>
          <span className="adm-hbars__label">{r.to && r.value ? <a href={r.to}>{r.label}</a> : r.label}</span>
          <span className="adm-hbars__bar">
            <i style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? color }} />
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

/** A share, with its little bar (nothing to divide by: –). `top`: the share
 *  that fills it, when they are all small */
export function Rate({ a, b = 1, color, top = 1 }: { a: number; b?: number; color?: string; top?: number }) {
  if (!b) return <>–</>;
  const v = a / b;
  return (
    <span className="adm-rate">
      <i style={{ width: `${Math.max(0, Math.min(1, v / (top || 1))) * 32}px`, background: color }} />
      {Math.round(v * 100)}%
    </span>
  );
}

/** A mode with its symbol and colour, as in the game */
export function ModeName({ mode }: { mode: string }) {
  const { t } = useTranslation();
  return (
    <>
      <span className="adm-mode" style={{ color: MODE_COLORS[mode] }}>
        <ModeSymbol mode={mode} />
      </span>
      {t(`admin.modes.${mode}`, { defaultValue: mode })}
    </>
  );
}

/** A difficulty with its colour in the game */
export function Difficulty({ d }: { d?: string | null }) {
  const f = useFmt();
  return (
    <>
      {d && DIFFICULTY_COLORS[d] && <i className="adm-dot" style={{ background: DIFFICULTY_COLORS[d] }} />}
      {f.difficulty(d)}
    </>
  );
}

/** A player's initial on a tile, always the same colour for the same name */
export function Avatar({ name }: { name?: string | null }) {
  const text = (name ?? "").trim() || "?";
  const hue = [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span className="adm-avatar" style={{ background: `hsl(${hue}, 62%, 72%)` }} aria-hidden="true">
      {text[0]}
    </span>
  );
}

/** A dropdown; its arrow is the wrapper's (the browser's sticks to the edge) */
export function Select({ label, value, options, onChange }: { label: string; value: string; options: { key: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <span className={`adm-select ${value ? "is-on" : ""}`}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{label}</option>
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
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

