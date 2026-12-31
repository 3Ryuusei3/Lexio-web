import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import { useUpgradeText } from "./BabelUpgradePick";
import useSwipe from "../../hooks/useSwipe";
import BabelGlyph from "../../atoms/BabelGlyph";
import SlideNav from "../../atoms/SlideNav";
import { sfxAt } from "../../utils/sfx";
import BabelStage from "./BabelStage";

interface Props {
  /** Card being improved; null: closed */
  cardId: string | null;
  /** Bendición: another one improved with it, right after in the same window */
  also?: string;
  /** …and who did it: its sign over the card */
  blessed?: boolean;
  /** Changes for every new opening (the same card twice still replays) */
  resultKey?: number;
  /** Rooms: whoever steers has closed it. Here too, once all of it is seen */
  closing?: boolean;
  onClose: () => void;
}

/** Each blow of the hammer, and when the card has turned over (the same
 *  times as in babelMoments.scss) */
const BLOWS_MS = [500, 1000, 1500];
const DONE_MS = 1650;
/** The first of two stays this long, improved, before the next one's hammer */
const NEXT_MS = 1900;
/** Closed by someone else: what the last one stays */
const LEAVE_MS = 1200;

/** The sparks of a blow: where each one goes, and how far */
const SPARKS = [
  [-172, 5.5], [-148, 7], [-120, 5], [-95, 6.5], [-68, 5], [-40, 6.5], [-12, 5], [22, 6], [70, 4.5], [118, 5], [155, 6],
];

/** Blacksmith: three blows of the hammer on the card, sparks flying, and it
 *  turns over, improved; under it, the change. With two, one after the other
 *  and then arrows between them; it can't be closed until both are done (in
 *  a room, closing it after the first took the second from everyone) */
export default function BabelUpgradeModal({ cardId, resultKey, ...rest }: Props) {
  if (!cardId) return null;
  return <Hammer key={`${cardId}:${resultKey}`} cardId={cardId} {...rest} />;
}

function Hammer({ cardId: first, also, blessed = false, closing = false, onClose }: Omit<Props, "cardId" | "resultKey"> & { cardId: string }) {
  const { t } = useTranslation();
  const cards = also ? [first, also] : [first];
  /** How many have been under the hammer, and the one on screen */
  const [struck, setStruck] = useState(0);
  const [at, setAt] = useState(0);
  const all = struck >= cards.length;
  const done = at < struck;
  const cardId = cards[at];
  const text = useUpgradeText();
  // (to the next one, its hammer; back, as it was left)
  const go = (i: number) => {
    if (struck > 0 && cards[i]) setAt(i);
  };
  const swipe = useSwipe((step) => go(at + step));
  useEffect(() => {
    if (struck !== 1 || at !== 0 || !also) return;
    const id = setTimeout(() => setAt(1), NEXT_MS);
    return () => clearTimeout(id);
  }, [struck, at, also]);
  const leave = useRef(onClose);
  leave.current = onClose;
  useEffect(() => {
    if (!closing || !all) return;
    const id = setTimeout(() => leave.current(), LEAVE_MS);
    return () => clearTimeout(id);
  }, [closing, all]);
  useEffect(() => {
    if (done) return;
    const id = setTimeout(() => setStruck(at + 1), DONE_MS);
    // (each blow of the hammer, then the card improved)
    const quiet = sfxAt(
      [BLOWS_MS[0], "hammer", { volume: 0.5 }],
      [BLOWS_MS[1], "hammer", { volume: 0.55, rate: 1.06 }],
      [BLOWS_MS[2], "hammer", { volume: 0.65, rate: 1.12 }],
      [DONE_MS, "card", { rate: 1.12 }],
    );
    return () => {
      clearTimeout(id);
      quiet();
    };
  }, [at, done]);

  return (
    <BabelStage
      className="babel-upgrade"
      label={t("babel.shop.items.blacksmith.name")}
      title={t(done ? "babel.upgrade.done" : "babel.upgrade.working")}
      tone={done ? "green" : "gold"}
      onClose={all ? onClose : undefined}
    >
      {blessed && (
        <span className="babel-upgrade__by">
          <i aria-hidden="true">
            <BabelGlyph id="relicBless" />
          </i>
          {t("babel.cards.relicBless.name")}
          {also && <b>{t("babel.upgrade.of", { n: at + 1, total: cards.length })}</b>}
        </span>
      )}
      <div
        key={at}
        className={`babel-upgrade__stage ${done ? "is-done" : ""} ${at > 0 ? "is-second" : ""}`}
        {...(also ? swipe : {})}
      >
        {done && <div className="babel-chest__burst" aria-hidden="true" />}
        <div className="babel-upgrade__anvil">
          <div className="babel-upgrade__card">
            <BabelCard cardId={cardId} upgraded={done} variant="tall" />
            {done && <span className="babel-upgrade__flash" aria-hidden="true" />}
          </div>
        </div>
        {/* (they stay a moment after the last blow) */}
        <span className="babel-upgrade__sparks" aria-hidden="true">
          {SPARKS.map(([angle, far], i) => (
            <i key={i} style={{ "--a": `${angle}deg`, "--far": `${far}rem` } as CSSProperties} />
          ))}
        </span>
        {!done && (
          <span className="babel-upgrade__hammer" aria-hidden="true">
            <svg viewBox="0 0 60 120">
              <path className="is-handle" d="M25 34H35L37 114Q30 120 23 114Z" />
              <path className="is-head" d="M12 8H42L54 14V30L42 36H12Z" />
              <path className="is-face" d="M4 5H14V39H4Z" />
            </svg>
          </span>
        )}
      </div>
      <div className={`babel-upgrade__diff ${done ? "is-done" : ""}`}>
        <span className="babel-upgrade__before">{text(cardId).before}</span>
        <span className="babel-upgrade__arrow" aria-hidden="true">
          ▼
        </span>
        <span className="babel-upgrade__after">{text(cardId).after}</span>
      </div>
      {also && (
        <SlideNav
          ends
          slides={cards.map((id) => ({ label: t(`babel.cards.${id}.name`) }))}
          at={at}
          onGo={go}
          arrows={[t("babel.stage.prev"), t("babel.stage.next")]}
          className={`welcome-modes__nav babel-upgrade__nav ${struck ? "" : "is-waiting"}`}
        />
      )}
    </BabelStage>
  );
}
