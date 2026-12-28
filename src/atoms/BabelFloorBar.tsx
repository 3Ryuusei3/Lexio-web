/**
 * BABEL pieces of the game screen: the boss ribbon over the board, the
 * buttons next to the input (congelar, subir), the captain's strip in rooms
 * and the "tus cartas" window.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import i18n from "i18next";

import useMinion from "../modes/babel/useMinion";
import useBabelStore from "../store/useBabelStore";
import useGameStore from "../store/useGameStore";
import useCaptainName from "../modes/babel/useCaptainName";
import { PLAIN_TIER, eventRewardParams } from "../modes/babel/eventRewards";
import { sendBabelAction } from "../modes/babel/room";
import type { BabelFloorState, BabelStatus, BatState } from "../modes/babel/useBabelFloor";
import type { BossGuard } from "../modes/babel/bosses";
import { FLOORS, eliteTier } from "../modes/babel/floors";
import { FREEZE_SECONDS } from "../modes/babel/controller";
import { CRESCENDO_GAP_MS } from "../modes/babel/cards";
import useMobileLayout from "../hooks/useMobileLayout";
import useSecondTicks from "../hooks/useSecondTicks";
import BabelGlyph from "./BabelGlyph";
import { BossInfoModal, EliteInfoModal } from "./BabelBossInfo";
import { tryClimb, useClimbArmed } from "../modes/babel/climbConfirm";
import BabelOwnedCards from "../components/babel/BabelOwnedCards";
import { showToast } from "./Toast";
import closeIcon from "../assets/close.svg";

export function FreezeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="babel-icon">
      <path d="M12 2v20M4 6l16 12M20 6 4 18" />
    </svg>
  );
}
export function HeartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="babel-heart">
      <path d="M12 20s-7-4.4-9-9a4.6 4.6 0 0 1 9-2.5A4.6 4.6 0 0 1 21 11c-2 4.6-9 9-9 9z" />
    </svg>
  );
}
export function Coin() {
  return (
    <span className="babel-coin" aria-hidden="true">
      $
    </span>
  );
}

/** A notice of the run as text ("eventCard:<id>", "eventUpgrade:<id>",
 *  "skipped:<floor>") */
export const noticeText = (
  t: (key: string, o?: Record<string, string | number>) => string,
  notice: string,
) =>
  notice.startsWith("eventCard:")
    ? t("babel.event.gotCard", {
        card: t(`babel.cards.${notice.slice("eventCard:".length)}.name`),
      })
    : notice.startsWith("eventUpgrade:")
      ? t("babel.event.improved", {
          card: t(`babel.cards.${notice.slice("eventUpgrade:".length)}.name`),
        })
      : notice.startsWith("eventDeal:")
        ? t("babel.event.gotDeal", {
            card: t(`babel.cards.${notice.split(":")[1]}.name`),
            pact: t(`babel.cards.${notice.split(":")[2]}.name`),
          })
      : notice.startsWith("skipped:")
        ? t("babel.skipped", { floor: notice.slice("skipped:".length) })
        : notice.startsWith("vault:")
          ? t("babel.vault", { n: notice.slice("vault:".length) })
          : notice.startsWith("pathCoins:")
          ? t("babel.pathCoins", { n: notice.slice("pathCoins:".length) })
          : notice.startsWith("bloodCoins:")
          ? t("babel.bloodCoins", { n: notice.slice("bloodCoins:".length) })
          : // (the event's: with what its reward gives, by its medal)
            eventNotice(t, notice);

const eventNotice = (t: Parameters<typeof noticeText>[0], notice: string) => {
  const tier = useBabelStore.getState().eventTier ?? PLAIN_TIER;
  const params = eventRewardParams({ floor: 0, tier }, i18n.language);
  return t(`babel.${notice}${notice === "eventPush" && tier < PLAIN_TIER ? "One" : ""}`, params);
};

/** Something that happened before this floor (event card…): once */
export function useBabelNotice() {
  const { t } = useTranslation();
  useEffect(() => {
    const { notice, patch } = useBabelStore.getState();
    if (!notice) return;
    showToast(noticeText(t, notice), "info", 3500);
    patch({ notice: null });
  }, [t]);
}

/** Boss: its name and phase over the board */
export function BabelBossRibbon({ babel }: { babel: BabelFloorState }) {
  const { t } = useTranslation();
  const bossId = useBabelStore((s) => s.bossId);
  const [info, setInfo] = useState(false);
  if (!babel.isBoss || !bossId) return null;
  return (
    <>
      {/* A tap: what the boss does and the phase it is in */}
      <button
        type="button"
        className="babel-boss-ribbon"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setInfo(true)}
        aria-label={t("babel.bossInfo.what")}
      >
        {t(`babel.bosses.${bossId}.name`)} ·{" "}
        {t("babel.phase", { n: babel.bossPhase + 1 })}
        <span className="babel-boss-ribbon__i" aria-hidden="true">i</span>
      </button>
      <BossInfoModal
        bossId={bossId}
        open={info}
        onClose={() => setInfo(false)}
        phase={babel.bossPhase}
      />
    </>
  );
}

/** An elite floor: the minion and what it does over the board (a tap
 *  explains it) */
export function BabelEliteRibbon({ babel }: { babel: BabelFloorState }) {
  const { t } = useTranslation();
  const floor = useBabelStore((s) => s.floor);
  const bossId = useMinion(floor);
  const [info, setInfo] = useState(false);
  if (!babel.eliteRules || !bossId) return null;
  const tier = eliteTier(floor);
  return (
    <>
      <button
        type="button"
        // (goal reached: its tricks stop, the ribbon says so)
        className={`babel-boss-ribbon babel-boss-ribbon--elite ${babel.goalReached ? "is-off" : ""}`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setInfo(true)}
        aria-label={t("babel.bossInfo.what")}
      >
        {/* (phones: only what it does; the name is in its window) */}
        <span className="babel-boss-ribbon__name">{t(`babel.elite.names.${bossId}.p${tier + 1}`)} · </span>
        <span className="babel-boss-ribbon__rule">{t(`babel.elite.short.${bossId}.p${tier + 1}`)}</span>
        <span className="babel-boss-ribbon__i" aria-hidden="true">i</span>
      </button>
      <EliteInfoModal bossId={bossId} tier={tier} open={info} onClose={() => setInfo(false)} />
    </>
  );
}

/** Next to the input: congelar (phones), subir (once the goal is reached)
 *  and the silencer's wait */
export function BabelInputActions({
  babel,
  showFreeze,
}: {
  babel: BabelFloorState;
  showFreeze: boolean;
}) {
  const { t } = useTranslation();
  const floor = useBabelStore((s) => s.floor);
  const isMobile = useMobileLayout();

  return (
    <>
      <BabelWaitLock until={babel.cooldownUntil} />
      {showFreeze && !isMobile && babel.freezes > 0 && (
        <button
          type="button"
          className="btn btn--win babel-freeze-btn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={babel.freeze}
          aria-label={t("babel.freezeLabel", {
            s: FREEZE_SECONDS,
            n: babel.freezes,
          })}
          title={t("babel.freezeLabel", {
            s: FREEZE_SECONDS,
            n: babel.freezes,
          })}
        >
          <FreezeIcon />
          <span className="babel-count">{babel.freezes}</span>
        </button>
      )}
      {showFreeze && !isMobile && babel.magnifiers > 0 && (
        <button
          type="button"
          className="btn btn--win babel-freeze-btn babel-lupa-btn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={babel.reveal}
          aria-label={t("babel.lupaLabel", { n: babel.magnifiers })}
          title={t("babel.lupaLabel", { n: babel.magnifiers })}
        >
          <BabelGlyph id="magnifier" />
          <span className="babel-count">{babel.magnifiers}</span>
        </button>
      )}
      {babel.canClimb && (
        <BabelClimbButton isBoss={babel.isBoss} floor={floor} onClimb={babel.climb} />
      )}
      {/* Phones: one button for the items (a sheet on top, over the
          keyboard), so the input keeps its room; right of "subir" */}
      {showFreeze && isMobile && (
        <BabelItemsButton onFreeze={babel.freeze} onReveal={babel.reveal} />
      )}
    </>
  );
}

/**
 * El Silenciador: while sending is locked, a lock over the input with the
 * seconds left and a bar that empties (the row looks off meanwhile)
 */
export function BabelWaitLock({ until }: { until: number }) {
  const { t } = useTranslation();
  // Only the seconds change on screen (the bar empties by CSS)
  const now = useSecondTicks(until);
  // The bar's length: the whole wait, fixed when it starts (a new value on
  // every render changed its duration midway)
  const lockMs = useMemo(() => Math.max(0, until - Date.now()), [until]);
  if (until <= now) return null;
  const left = until - now;
  return (
    <span
      className="babel-lock"
      role="status"
      key={until}
      style={{ "--lock-ms": `${lockMs}ms` } as React.CSSProperties}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect
          x="4.5"
          y="10.5"
          width="15"
          height="10.5"
          rx="2.5"
          fill="currentColor"
        />
        <path
          d="M8 10.5V8a4 4 0 0 1 8 0v2.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      {t("babel.wait")} {Math.ceil(left / 1000)} s
      <i aria-hidden="true" />
    </span>
  );
}

/**
 * What the cards have going on right now, as small marks riding the top
 * edge of the input (where the eyes are, nothing else on screen): Mano
 * fría's wait, Remate's ×3, the Combo's next points, the Racha's words
 */
export function BabelStatusPills({
  status,
  guard = null,
  growWarn = false,
  bat = null,
}: {
  status: BabelStatus;
  /** What doesn't hurt the boss now (El Remolino's eye, El Camaleón) */
  guard?: BossGuard | null;
  /** La Hidra is about to grow */
  growWarn?: boolean;
  /** El Murciélago: coming, or hanging */
  bat?: BatState | null;
}) {
  const combo = useBabelStore((s) => s.combo);
  const streakTimes = useBabelStore((s) => s.streakTimes);
  const batShown = bat && bat.stage !== "off" ? bat : null;
  const cold = status.coldMs > 0;
  const scholar = status.scholarLetter;
  if (
    !cold &&
    !status.finale &&
    !status.comboCap &&
    !status.streakWords &&
    !scholar &&
    !status.crescendoStep &&
    !guard &&
    !growWarn &&
    !batShown
  )
    return null;
  return (
    <span className="babel-pills" aria-hidden="true">
      {guard && <GuardPill guard={guard} />}
      {growWarn && <GrowPill />}
      {batShown && <BatPill stage={batShown.stage} until={batShown.until} />}
      {cold && <ColdPill totalMs={status.coldMs} leftMs={status.coldLeftMs} />}
      {/* Erudito: no hard letter on this board, this one counts as one */}
      {scholar && (
        <span className="babel-pill babel-pill--scholar">
          <BabelGlyph id="scholar" />
          {scholar.toUpperCase()}
        </span>
      )}
      {status.finale && (
        <span className="babel-pill babel-pill--finale">
          <BabelGlyph id="finale" />×{status.finaleMultiplier}
        </span>
      )}
      {status.comboCap > 0 && <ComboPill value={Math.min(combo * (status.comboStep || 1), status.comboCap)} />}
      {status.crescendoStep > 0 && <CrescendoPill step={status.crescendoStep} max={status.crescendoMax} />}
      {status.streakWords > 0 && (
        <StreakPill times={streakTimes} words={status.streakWords} windowMs={status.streakWindowMs} />
      )}
    </span>
  );
}

/** What the boss is guarded from now: "CON R · NO CUENTAN" */
function GuardPill({ guard }: { guard: BossGuard }) {
  const { t } = useTranslation();
  const what = guard.letters.length
    ? t("babel.guard.letter", { letter: guard.letters[0].toUpperCase() })
    : t("babel.guard.lengths", { list: [...guard.lengths].sort().join(t("babel.guard.and")) });
  return (
    <span className="babel-pill babel-pill--guard" key={what}>
      <b>{what}</b> {t(guard.share < 1 ? "babel.guard.half" : "babel.guard.none")}
    </span>
  );
}

/** La Hidra: a word now, or it grows */
function GrowPill() {
  const { t } = useTranslation();
  return <span className="babel-pill babel-pill--grow">{t("babel.guard.grow")}</span>;
}

/** El Murciélago: the letters turn in N, or are down for N more */
function BatPill({ stage, until }: BatState) {
  const { t } = useTranslation();
  const now = useSecondTicks(until);
  const s = Math.max(1, Math.ceil((until - now) / 1000));
  // (its last phase: no countdown, it stays)
  const says = stage === "coming" ? "batComing" : until ? "batHangs" : "batStays";
  return (
    <span className={`babel-pill babel-pill--bat is-${stage}`} key={stage}>
      {t(`babel.guard.${says}`, { s })}
    </span>
  );
}

/** How long the frost's breaking shows */
const THAW_MS = 700;

/** Mano fría: its sign while it lasts (no seconds, no bar: how long is
 *  for the players to work out); when it ends the mark breaks. (The input
 *  is frosted meanwhile: babel.scss) */
function ColdPill({ totalMs, leftMs }: { totalMs: number; leftMs: number }) {
  const { t } = useTranslation();
  // When it ends (local ms), from the clock's time left: fixed once the
  // clock runs, moved only if the clock itself stops (Congelar)
  const untilRef = useRef(0);
  const running = leftMs > 0 && leftMs < totalMs;
  if (running) {
    const est = Date.now() + leftMs;
    if (Math.abs(est - untilRef.current) > 1200) untilRef.current = est;
  }
  const until = untilRef.current;
  const now = useSecondTicks(until ? until + THAW_MS : null);
  // (before the clock starts: it is already there)
  const waiting = leftMs >= totalMs;
  if (!waiting && (!until || now >= until + THAW_MS)) return null;
  const thaw = !waiting && now >= until;
  return (
    <span className={`babel-pill babel-pill--cold ${thaw ? "is-thaw" : ""}`}>
      <BabelGlyph id="cold" />
      {/* (desktop has room to say it; phones: just the sign) */}
      <span className="babel-pill__text">
        {t("babel.cards.cold.name")} <em>{t("babel.coldNow")}</em>
      </span>
    </span>
  );
}

/** Combo: what the next word adds; a mistake breaks it */
function ComboPill({ value }: { value: number }) {
  const prev = useRef(value);
  const [broken, setBroken] = useState(0);
  useEffect(() => {
    const before = prev.current;
    prev.current = value;
    if (value > 0 || before <= 0) return;
    setBroken(before);
    const id = setTimeout(() => setBroken(0), 600);
    return () => clearTimeout(id);
  }, [value]);
  const shown = value || broken;
  if (!shown) return null;
  return (
    <span
      className={`babel-pill babel-pill--combo ${value ? "" : "is-broken"}`}
      key={value ? `on-${value}` : "broken"}
    >
      <BabelGlyph id="combo" />+{shown}
    </span>
  );
}

/** Crescendo: what the next word adds (+%), while the run of words lasts
 *  (8 s without one and it goes) */
function CrescendoPill({ step, max }: { step: number; max: number }) {
  const n = useBabelStore((s) => s.crescendo);
  const at = useBabelStore((s) => s.crescendoAt);
  const [, wake] = useState(0);
  const left = at ? at + CRESCENDO_GAP_MS - Date.now() : 0;
  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => wake((x) => x + 1), left + 50);
    return () => clearTimeout(id);
  }, [at, left]);
  if (left <= 0 || n <= 0) return null;
  const pct = Math.round(Math.min(max, n * step) * 100);
  return (
    <span className="babel-pill babel-pill--crescendo" key={`c-${n}`}>
      <BabelGlyph id="crescendo" />+{pct} %
    </span>
  );
}

/** Racha: a dot for each word of the last seconds (all of them: its
 *  seconds; they go out when their time passes) */
function StreakPill({
  times,
  words,
  windowMs,
}: {
  times: number[];
  words: number;
  windowMs: number;
}) {
  const oldest = times.length ? Math.min(...times) + windowMs : null;
  const now = useSecondTicks(oldest);
  const n = times.filter((t) => now - t < windowMs).length;
  if (n <= 0) return null;
  return (
    <span className="babel-pill babel-pill--streak" key={n}>
      <BabelGlyph id="streak" />
      {Array.from({ length: words }, (_, i) => (
        <b key={i} className={i < n ? "is-on" : ""} />
      ))}
    </span>
  );
}

/** Desktop, under the input: how far the goal is, or how to climb */
export function BabelInputHint({ babel }: { babel: BabelFloorState }) {
  const { t } = useTranslation();
  const floor = useBabelStore((s) => s.floor);
  const missing = Math.max(0, babel.goal - babel.points);
  return (
    <small className="babel-input-hint">
      {babel.isBoss && babel.canClimb
        ? t("babel.bossBeatenHint")
        : babel.isBoss
          ? t("babel.toBeatBoss", { n: missing })
          : babel.canClimb
            ? t("babel.climbEnterHint")
            : t("babel.toClimb", {
                n: missing,
                floor: Math.min(FLOORS, floor + 1),
              })}
    </small>
  );
}

/** "Tus cartas" in a window (during a floor) */
export function BabelCardsModal({
  open,
  onClose,
  newCardId,
}: {
  open: boolean;
  onClose: () => void;
  /** Card just picked: tagged NUEVA */
  newCardId?: string | null;
}) {
  const { t } = useTranslation();
  if (!open) return null;
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content babel-cards-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("babel.yourCards")}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={onClose}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="" width={16} height={16} />
        </button>
        <h2 className="highlight">{t("babel.yourCards")}</h2>
        <div className="babel-cards-modal__body">
          <BabelOwnedCards split newCardId={newCardId} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Room: who uses the cards. The captain gets the button to use them. */
export function BabelCaptainStrip() {
  const { t } = useTranslation();
  const multi = useBabelStore((s) => s.multi);
  const captainId = useBabelStore((s) => s.captainId);
  const freezes = useBabelStore((s) => s.freezes + s.magnifiers);
  const myId = useGameStore((s) => s.playerId);
  const captainName = useCaptainName();
  const [open, setOpen] = useState(false);
  if (!multi) return null;
  const isCaptain = captainId !== null && captainId === myId;
  if (!isCaptain) {
    return (
      <div className="babel-captain babel-captain--other">
        <span aria-hidden="true">★</span>
        {captainName
          ? t("babel.room.captainIs", { name: captainName })
          : t("babel.room.noCaptain")}
        <small>{t("babel.room.captainUses")}</small>
      </div>
    );
  }
  return (
    <div className="babel-captain">
      <span aria-hidden="true">★</span>
      {t("babel.room.youAreCaptain")}
      {freezes > 0 ? (
        <button
          type="button"
          className="btn btn--xs babel-captain__use"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setOpen(true)}
        >
          <span className="babel-captain__cards" aria-hidden="true">
            <i />
            <i />
          </span>
          {t("babel.room.useCards")}
          <span className="babel-count">{freezes}</span>
        </button>
      ) : (
        <small>{t("babel.room.onlyYou")}</small>
      )}
      <BabelPowersSheet
        open={open}
        onClose={() => setOpen(false)}
        onFreeze={() => sendBabelAction({ type: "freeze" })}
        onReveal={() => sendBabelAction({ type: "reveal" })}
      />
    </div>
  );
}

/** Phones: the items used by hand (Congelar, Lupa) behind one button next to
 *  the input; nothing when there are none */
export function BabelItemsButton({
  onFreeze,
  onReveal,
}: {
  onFreeze: () => void;
  onReveal: () => void;
}) {
  const { t } = useTranslation();
  const count = useBabelStore((s) => s.freezes + s.magnifiers);
  const [open, setOpen] = useState(false);
  if (count <= 0) return null;
  return (
    <>
      <button
        type="button"
        className="btn btn--win babel-freeze-btn babel-items-btn"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen(true)}
        aria-label={t("babel.room.useCards")}
      >
        <span className="babel-captain__cards" aria-hidden="true">
          <i />
          <i />
        </span>
        <span className="babel-count">{count}</span>
      </button>
      <BabelPowersSheet
        open={open}
        onClose={() => setOpen(false)}
        onFreeze={onFreeze}
        onReveal={onReveal}
      />
    </>
  );
}

/** The items used by hand (Congelar, Lupa): a sheet on top of the screen */
function BabelPowersSheet({
  open,
  onClose,
  onFreeze,
  onReveal,
}: {
  open: boolean;
  onClose: () => void;
  onFreeze: () => void;
  onReveal: () => void;
}) {
  const { t } = useTranslation();
  const freezes = useBabelStore((s) => s.freezes);
  const magnifiers = useBabelStore((s) => s.magnifiers);
  const lives = useBabelStore((s) => s.lives);
  const multi = useBabelStore((s) => s.multi);
  if (!open) return null;
  return createPortal(
    <div
      className="modal open babel-sheet-backdrop"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="babel-sheet"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("babel.room.useCards")}
      >
        <div className="babel-sheet__head">
          <span>{t("babel.items.title")}</span>
          <button
            type="button"
            className="modal__close btn btn--lost btn--xs"
            onClick={onClose}
            aria-label={t("common.close")}
          >
            <img src={closeIcon} alt="" width={16} height={16} />
          </button>
        </div>
        {multi && (
          <small className="babel-sheet__note">
            {t("babel.room.sheetNote")}
          </small>
        )}
        <div className="babel-sheet__row">
          <span
            className="babel-sheet__icon babel-sheet__icon--freeze"
            aria-hidden="true"
          >
            <FreezeIcon />
          </span>
          <span className="babel-sheet__text">
            <b>
              {t("babel.shop.items.freeze.name")} <em>×{freezes}</em>
            </b>
            <small>
              {multi
                ? t("babel.room.freezeDesc", { s: FREEZE_SECONDS })
                : t("babel.shop.items.freeze.desc")}
            </small>
          </span>
          <button
            type="button"
            className="btn btn--win btn--sm"
            disabled={freezes <= 0}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onFreeze();
              if (freezes <= 1 && magnifiers <= 0) onClose();
            }}
          >
            {t("babel.room.use")}
          </button>
        </div>
        {magnifiers > 0 && (
          <div className="babel-sheet__row">
            <span
              className="babel-sheet__icon babel-sheet__icon--freeze"
              aria-hidden="true"
            >
              <BabelGlyph id="magnifier" />
            </span>
            <span className="babel-sheet__text">
              <b>
                {t("babel.shop.items.magnifier.name")} <em>×{magnifiers}</em>
              </b>
              <small>{t("babel.shop.items.magnifier.desc")}</small>
            </span>
            <button
              type="button"
              className="btn btn--win btn--sm"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onReveal();
                if (magnifiers <= 1 && freezes <= 0) onClose();
              }}
            >
              {t("babel.room.use")}
            </button>
          </div>
        )}
        {lives > 0 && (
          <div className="babel-sheet__row">
            <span className="babel-sheet__icon" aria-hidden="true">
              <HeartIcon />
            </span>
            <span className="babel-sheet__text">
              <b>
                {t("babel.shop.items.extraLife.name")} <em>×{lives}</em>
              </b>
              <small>
                {multi
                  ? t("babel.room.lifeDesc")
                  : t("babel.shop.items.extraLife.desc")}
              </small>
            </span>
            <span className="babel-sheet__auto">{t("babel.room.auto")}</span>
          </div>
        )}
        <small className="babel-sheet__foot">
          {t("babel.room.passiveNote")}
        </small>
      </div>
    </div>,
    document.body,
  );
}

/**
 * SUBIR / CONQUISTAR next to the input: two taps (the first one arms it and
 * it says "otra vez"), so a floor isn't left early by mistake
 */
export function BabelClimbButton({
  isBoss,
  floor,
  onClimb,
}: {
  isBoss: boolean;
  floor: number;
  onClimb: () => void;
}) {
  const { t } = useTranslation();
  const armed = useClimbArmed();
  return (
    <button
      type="button"
      className={`btn btn--babel babel-climb-btn babel-climb-btn--input ${armed ? "is-armed" : ""}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => tryClimb(onClimb)}
    >
      {armed
        ? t("babel.climbAgain")
        : isBoss
          ? `★ ${t("babel.bossFinishShort")}`
          : `▲ ${t("babel.climbShort", { floor: Math.min(FLOORS, floor + 1) })}`}
    </button>
  );
}
