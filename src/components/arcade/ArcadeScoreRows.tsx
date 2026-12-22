/**
 * INFINITO arcade: the rows that say where the points came from, the same
 * in a level's points and in an era's end. Each has its name, a few words
 * on what it is and its numbers; clicked, it opens (one at a time) into a
 * sentence on how to get more and two or three figures of the player's own
 * (no rules nor sums there, on purpose).
 */
import { Fragment, useState, type MouseEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

export interface ScoreRow {
  /** A group of SCORE_GROUPS, or "era" */
  key: string;
  cells: ReactNode[];
  /** What it opens into, beside the sentence */
  facts?: { label: string; value: string }[];
  /** Still to come (the level's points come one by one) */
  pending?: boolean;
}

export default function ArcadeScoreRows({
  rows,
  eraColumn = false,
  canOpen = true,
}: {
  rows: ScoreRow[];
  /** The last column is the era's (tinted) */
  eraColumn?: boolean;
  canOpen?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => (e: MouseEvent<HTMLTableRowElement>) => {
    if (!canOpen) return;
    setOpen((o) => (o === key ? null : key));
    // (with the mouse the row doesn't keep the focus: Enter goes on to the
    // next screen, as always)
    if (e.detail > 0 && document.activeElement instanceof HTMLElement && e.currentTarget.contains(document.activeElement))
      document.activeElement.blur();
  };
  return (
    <>
      {rows.map((r) => {
        const isOpen = open === r.key;
        return (
          <Fragment key={r.key}>
            <tr
              className={`arcade-era-row ${isOpen ? "is-open" : ""} ${r.pending ? "is-pending" : ""}`}
              aria-hidden={r.pending || undefined}
              onClick={toggle(r.key)}
            >
              <th scope="row">
                <button type="button" className="arcade-era-row__button" aria-expanded={isOpen}>
                  <svg className="arcade-era-row__chevron" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>
                    {t(`arcade.eraTable.${r.key}.name`)}
                    <small>{t(`arcade.eraTable.${r.key}.brief`)}</small>
                  </span>
                </button>
              </th>
              {r.cells.map((c, i) => (
                <td key={i} className={eraColumn && i === r.cells.length - 1 ? "is-era" : ""}>
                  {c}
                </td>
              ))}
            </tr>
            {isOpen && (
              <tr className="arcade-era-row__info">
                <td colSpan={r.cells.length + 1}>
                  <div className="arcade-era-row__more">
                    <span>{t(`arcade.eraTable.${r.key}.info`)}</span>
                    {r.facts?.map((f) => (
                      <span key={f.label} className="arcade-era-row__fact">
                        {f.label} <b>{f.value}</b>
                      </span>
                    ))}
                  </div>
                </td>
              </tr>
            )}
          </Fragment>
        );
      })}
    </>
  );
}
