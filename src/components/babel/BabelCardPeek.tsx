/**
 * One of your cards, whole: what it does, what it has given (in all and floor
 * by floor) and its family. A tap on it in any list opens it: on a phone, in
 * a drawer; on a computer, in a window, or beside the list in TUS CARTAS.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import Chevron from "../../atoms/Chevron";
import BabelCard, { BabelEventRewardCard, type BabelCardVariant } from "../../atoms/BabelCard";
import { FamilyGlyph } from "../../atoms/BabelGlyph";
import Drawer from "../../atoms/Drawer";
import Modal from "../../atoms/Modal";
import StatBox from "../../atoms/StatBox";
import useMobileLayout from "../../hooks/useMobileLayout";
import useSwipe from "../../hooks/useSwipe";
import { cardRows, floorBars, isUnplayed, type CardOrder, type CardRow, type FloorBars, type RunCards } from "../../modes/babel/cardGains";
import { CARD_BY_ID, cardFamilies, familyCounts, type OwnedCard } from "../../modes/babel/cards";
import useGainText from "../../modes/babel/useGainText";

/** Its family and how many of its cards you have, in one line (the user:
 *  there was too much to read, and it made phones scroll) */
function Families({ cardId, owned }: { cardId: string; owned: OwnedCard[] }) {
  const { t } = useTranslation();
  const families = CARD_BY_ID[cardId]?.bonus ? [] : cardFamilies(cardId);
  const counts = familyCounts(owned);
  if (!families.length) return null;
  return (
    <div className="babel-card-peek__families">
      <ul>
        {families.map((f) => (
          <li key={f}>
            <span className={`babel-family babel-family--${f}`} aria-hidden="true">
              <FamilyGlyph family={f} />
            </span>
            <strong>{t(`babel.families.${f}`)}</strong>
            <small>{t("babel.familyInfo.owned", { count: counts[f] ?? 0 })} · {t("babel.familyInfo.desc")}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The floor it gave most (or took most) on */
const bestBar = (bars: FloorBars["bars"]) =>
  bars.reduce((a, b) => (Math.abs(b.value) > Math.abs(a.value) ? b : a));

/** What it gave on each floor: a bar up (or down, if it took points), each
 *  with its number (asked for by the user: there was no telling how much).
 *  Over them, one floor said whole, with its part of the floor's points: the
 *  best one, or the one tapped (or under the mouse) */
function FloorChart({ of, bars, taken }: FloorBars & { taken: number[] }) {
  const { t, i18n } = useTranslation();
  const isMobile = useMobileLayout();
  const { signed } = useGainText();
  const best = bestBar(bars);
  // (phones: 12.258 is wider than its bar's place)
  const short = (n: number) => {
    const thousands = isMobile && Math.abs(n) >= 10000;
    const text = new Intl.NumberFormat(i18n.language, {
      useGrouping: "always",
      maximumFractionDigits: 1,
    } as unknown as Intl.NumberFormatOptions).format(Math.abs(thousands ? n / 1000 : n));
    return `${n < 0 ? "−" : ""}${text}${thousands ? "k" : ""}`;
  };
  const [picked, setPicked] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const shown = bars.find((b) => b.key === (over ?? picked)) ?? best;
  const up = Math.max(0, ...bars.map((b) => b.value));
  const down = Math.max(0, ...bars.map((b) => -b.value));
  const name = (b: (typeof bars)[number]) =>
    b.bonus ? t("history.bonusFloor") : t("babel.gains.onFloor", { n: b.floor });
  const says = (b: (typeof bars)[number]) =>
    b.state === "before"
      ? t("babel.gains.before")
      : b.state === "ahead"
        ? t("babel.gains.ahead")
        : `${signed(b.value)}${of === "points" ? "" : ` ${of === "seconds" ? t("common.seconds") : t("babel.coins")}`}`;
  return (
    <figure className={`babel-floors ${down ? "has-minus" : ""}`} style={{ "--up": up, "--down": down } as React.CSSProperties}>
      <figcaption>
        <span>{t(`babel.gains.perFloor.${of}`)}</span>
        <span className="babel-floors__says" aria-live="polite">
          {name(shown)}: <b>{says(shown)}</b>
          {shown.share > 0 && ` · ${t("babel.gains.floorShare", { n: shown.share })}`}
        </span>
      </figcaption>
      <div className="babel-floors__bars" onMouseLeave={() => setOver(null)}>
        {bars.map((b) => (
          <button
            key={b.key}
            type="button"
            className={`babel-floors__bar is-${b.state} ${b.value < 0 ? "is-minus" : ""} ${b.key === shown.key ? "is-shown" : ""} ${!b.bonus && taken.includes(b.floor) ? "is-taken" : ""}`}
            style={{ "--v": Math.abs(b.value) } as React.CSSProperties}
            onClick={() => setPicked(b.key)}
            onMouseEnter={() => setOver(b.key)}
            aria-label={`${name(b)}: ${says(b)}`}
          >
            <span className="babel-floors__plot" aria-hidden="true">
              {b.value !== 0 && <i />}
              {b.state === "played" && <b>{short(b.value)}</b>}
            </span>
            <span className="babel-floors__n" aria-hidden="true">
              {b.bonus ? "+" : b.floor}
            </span>
          </button>
        ))}
      </div>
    </figure>
  );
}

/** The card, its numbers and its family. On a computer, some more of them */
export function BabelCardDetail({ row, run, variant }: { row: CardRow; run: RunCards; variant: BabelCardVariant }) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const { signed, besides, taken } = useGainText();
  const { card, reward, gain } = row;
  const bars = useMemo(() => floorBars(row, run), [row, run]);
  // (nothing to count yet, or a run that kept no floors: only the card)
  const counted = run.floors.length > 0;
  const played = run.floors.filter((f) => f.passed !== false && f.floor > (row.floor ?? 0)).length;
  const share = run.total > 0 ? Math.round((gain.points / run.total) * 100) : 0;
  const other = besides(row, run, false);
  const showPoints = gain.points !== 0 || !bars;
  const showAverage = gain.points !== 0 && played > 1;
  const best = !isMobile && gain.points > 0 && played > 1 && bars?.of === "points" ? bestBar(bars.bars) : null;
  // (its place among your cards, by points)
  const rows = useMemo(() => cardRows(run, "points"), [run]);
  const place = !isMobile && gain.points > 0 && rows.length > 1 ? rows.findIndex((r) => r.id === row.id) + 1 : 0;
  const boxes = [showPoints, gain.seconds, gain.coins, showAverage, best, place, !isMobile && played > 0, row.taken.length].filter(Boolean).length;
  // (rows as even as they can be: never one box alone)
  const perRow = boxes <= 3 ? boxes : boxes === 4 && isMobile ? 2 : boxes === 4 || boxes >= 7 ? 4 : 3;
  return (
    <>
      {card ? (
        <BabelCard
          cardId={card.id}
          upgraded={card.upgraded}
          power={card.power}
          count={card.count}
          spent={card.spent}
          variant={variant}
        />
      ) : (
        reward && <BabelEventRewardCard reward={reward} variant={variant} />
      )}
      <div className="babel-card-stats">
        {counted && (
          <div className="babel-card-stats__boxes" style={{ "--per-row": perRow } as React.CSSProperties}>
            {showPoints && (
              <StatBox
                size="sm"
                accent={gain.points < 0 ? "pink" : "green"}
                label={t("babel.gains.points")}
                value={gain.points ? signed(gain.points) : "0"}
                note={share > 0 ? t("babel.gains.share", { n: share }) : undefined}
              />
            )}
            {gain.seconds !== 0 && (
              <StatBox size="sm" accent="cyan" label={t("babel.gains.time")} value={`${signed(gain.seconds)}\u00a0${t("common.seconds")}`} />
            )}
            {gain.coins !== 0 && (
              <StatBox size="sm" accent="orange" label={t("babel.coins")} value={signed(gain.coins)} />
            )}
            {showAverage && (
              <StatBox size="sm" accent="white" label={t("babel.gains.average")} value={signed(Math.round(gain.points / played))} />
            )}
            {best && (
              <StatBox
                size="sm"
                accent="white"
                label={t("babel.gains.best")}
                value={signed(best.value)}
                note={best.bonus ? t("history.bonusFloor") : t("babel.gains.onFloor", { n: best.floor })}
              />
            )}
            {place > 0 && (
              <StatBox size="sm" accent="white" label={t("babel.gains.place")} value={t("babel.gains.placeOf", { n: place, total: rows.length })} />
            )}
            {!isMobile && played > 0 && (
              <StatBox size="sm" accent="white" label={t("babel.gains.floorsWith")} value={played} />
            )}
            {row.taken.length > 0 && (
              <StatBox size="sm" accent="yellow" label={t("babel.gains.taken")} value={taken(row)} />
            )}
          </div>
        )}
        {bars && <FloorChart key={row.id} {...bars} taken={row.taken} />}
        {counted && other && (
          <p className="babel-card-stats__other">
            {run.live && isUnplayed(row, run.floors) ? t("babel.gains.unplayedLong") : other}
          </p>
        )}
        {card && <Families cardId={card.id} owned={run.cards} />}
      </div>
    </>
  );
}

/** One of your cards in a window of its own; ‹ › (or a swipe, or the arrow
 *  keys) go through the others, in the order of the list it was opened from */
export default function BabelCardPeek({
  id: first,
  run,
  order = "points",
  onClose,
}: {
  id: string;
  run: RunCards;
  order?: CardOrder;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const [id, setId] = useState(first);
  const rows = useMemo(() => cardRows(run, order), [run, order]);
  const at = rows.findIndex((r) => r.id === id);
  // (round: after the last one, the first)
  const go = (step: -1 | 1) => rows.length > 1 && setId(rows[(at + step + rows.length) % rows.length].id);
  const swipe = useSwipe(go);

  // Before the page's own keys (← → change of screen between floors)
  const latest = useRef(go);
  latest.current = go;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      latest.current(e.key === "ArrowLeft" ? -1 : 1);
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const row = rows[at];
  if (!row) return null;
  const label = t(row.card ? `babel.cards.${id}.name` : `babel.event.${id}.name`);
  const arrow = (step: -1 | 1) => (
    <button
      type="button"
      className="btn btn--ghost btn--xs babel-card-peek__arrow"
      onClick={() => go(step)}
      aria-label={t(step < 0 ? "babel.gains.prevCard" : "babel.gains.nextCard")}
    >
      <Chevron back={step < 0} className="history__chevron" />
    </button>
  );
  const nav = rows.length > 1 && (
    <>
      {arrow(-1)}
      <span className="word-why__at">{t("wordPoints.why.at", { n: at + 1, total: rows.length })}</span>
      {arrow(1)}
    </>
  );
  const detail = <BabelCardDetail key={id} row={row} run={run} variant="tall" />;
  if (isMobile)
    // (the card has its name: no title over it)
    return (
      <Drawer className="babel-card-peek" title={label} heading={null} onClose={onClose} foot={nav}>
        <div className="babel-card-peek__body" {...swipe}>
          {detail}
        </div>
      </Drawer>
    );
  return (
    <Modal className="babel-card-peek" label={label} onClose={onClose}>
      {detail}
      {nav && <div className="babel-card-peek__nav">{nav}</div>}
    </Modal>
  );
}
