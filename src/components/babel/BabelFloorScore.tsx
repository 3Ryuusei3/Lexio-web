import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import useFollowReveal from "../../hooks/useFollowReveal";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import BabelGlyph from "../../atoms/BabelGlyph";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import { BabelBonusGot } from "./BabelPanels";
import LevelJump from "../../atoms/LevelJump";
import MultiplierList, { partAdds, partName } from "../../atoms/MultiplierList";
import { Coin } from "../../atoms/BabelFloorBar";
import { formatMultiplier } from "../../atoms/BabelCard";
import { BabelSideTower } from "../../atoms/BabelTower";
import BabelPanelActions from "./BabelPanelActions";
import useBabelStore from "../../store/useBabelStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useSettled from "../../modes/babel/useSettled";
import useCaptainName from "../../modes/babel/useCaptainName";
import { continueAfterScore } from "../../modes/babel/controller";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import { CARD_BY_ID, computeEffects, sourceCard } from "../../modes/babel/cards";
import {
  floorMultiplier,
  multiplierParts,
  runPoints,
  type MultiplierPart,
  floorCoinsParts,
  floorTimeBonus,
  COIN_EARN_POINTS,
  floorClimbPoints,
  floorCoinPoints,
  perfectBonus,
} from "../../modes/babel/economy";
import { BabelReviewActions } from "../../atoms/BabelReview";
import BabelTowerButton from "../../atoms/BabelTowerButton";
import FitText from "../../atoms/FitText";
import { useClimbing } from "../../modes/babel/climbing";
import { sfx } from "../../utils/sfx";
import useTallySound, { afterFanfare } from "../../hooks/useTallySound";
import releaseFocus from "../../utils/releaseFocus";
import Chevron from "../../atoms/Chevron";

/** Time between two lines appearing */
const STEP_MS = 340;
/** A number counting up to its value */
const COUNT_MS = 520;

/** One line: what it is, and what it gives in points and/or coins */
interface Line {
  key: string;
  kind: "row" | "sub" | "mult" | "total";
  label: ReactNode;
  detail?: ReactNode;
  /** The card behind it (its tile shows) */
  card?: string;
  points?: number;
  coins?: number;
  /** Instead of the points' number (what a multiplier adds) */
  text?: string;
  /** A group's own lines: it opens into them */
  parts?: Line[];
}

/** What gives points and coins, in four groups (there were up to twenty
 *  lines; as INFINITO's SCORE_GROUPS). Every other line has a card: CARTAS */
const GROUP_OF: Record<string, "words" | "floor" | "time"> = {
  words: "words",
  beyond: "words",
  climb: "floor",
  perfect: "floor",
  perfectElite: "floor",
  coinPoints: "floor",
  time: "time",
};
const GROUPS = ["words", "cards", "time", "floor"] as const;

/** The lines, by groups: one with a single line is that line */
const grouped = (rows: Line[], name: (group: string) => string): Line[] =>
  GROUPS.flatMap((g): Line[] => {
    const parts = rows.filter((l) => (GROUP_OF[l.key] ?? "cards") === g);
    if (parts.length < 2) return parts;
    const sum = (of: "points" | "coins") => parts.reduce((n, l) => n + (l[of] ?? 0), 0);
    return [{ key: `g-${g}`, kind: "row", label: name(g), points: sum("points"), coins: sum("coins"), parts }];
  });

/**
 * Right after a floor, before its summary: where the floor's points and
 * coins come from, in one list with a column for each: the words, the
 * cards, the time and the floor (tapped, each opens into its lines), the
 * multipliers and the floor's total, one by one with the numbers counting
 * up. The coins fly to the purse and the run's score ticks up. A tap shows
 * it all at once.
 */
/** What a card that multiplies a whole floor did (its row's detail) */
const floorCardDetail = (
  id: string,
  e: ReturnType<typeof computeEffects>,
  t: (key: string, o?: Record<string, unknown>) => string,
): string | undefined => {
  const m =
    id === "bolt"
      ? e.boltMultiplier
      : id === "exact"
        ? e.exactMultiplier
        : id === "tightrope"
          ? e.tightropeMultiplier
          : id === "phoenix"
            ? e.phoenixMultiplier
            : null;
  if (m !== null) return `×${formatMultiplier(m)}`;
  if (id === "rush") return t("babel.score.rushDetail", { x: formatMultiplier(e.timeRewardFactor) });
  return undefined;
};

export default function BabelFloorScore({ review = false }: { review?: boolean }) {
  const { t } = useTranslation();
  const settled = useSettled();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const cards = useBabelStore((s) => s.cards);
  const results = useBabelStore((s) => s.results);
  const coins = useBabelStore((s) => s.coins);
  const multi = useBabelStore((s) => s.multi);
  const captainName = useCaptainName();
  const mine = !multi || canSteer();
  const result = results[results.length - 1];
  const effects = useMemo(() => computeEffects(cards), [cards]);

  const { lines, multParts, coinsWon, runBefore, runNow } = useMemo(() => {
    if (!result)
      return { lines: [] as Line[], multParts: [] as MultiplierPart[], coinsWon: 0, runBefore: 0, runNow: 0 };
    const multParts = multiplierParts(cards, results, result);
    const name = (id: string) => t(`babel.cards.${id}.name`);
    const from = result.pointsFrom ?? { base: result.points, cards: {}, extra: {} };
    const parts = floorCoinsParts(result, effects);
    const lines: Line[] = [];
    const add = (l: Line) => {
      if (l.points || l.coins) lines.push(l);
    };
    add({
      key: "words",
      kind: "row",
      label: t("babel.score.words"),
      detail: t("babel.score.wordsDetail", { n: result.wordsFound }),
      points: Math.round(from.base),
    });
    for (const [id, v] of Object.entries(from.cards)) {
      add({ key: `c-${id}`, kind: "row", label: name(id), card: id, points: Math.round(v) });
    }
    for (const [id, v] of Object.entries(from.extra)) {
      add({ key: `x-${id}`, kind: "row", label: name(id), card: id, points: Math.round(v) });
    }
    add({
      key: "climb",
      kind: "row",
      label: t("babel.score.climb"),
      detail:
        t("babel.score.climbDetail", { floor: result.floor }) +
        (effects.climbPointsFactor !== 1 ? ` × ${effects.climbPointsFactor}` : ""),
      points: floorClimbPoints(result, effects),
      coins: parts.climb,
    });
    add({
      key: "beyond",
      kind: "row",
      label: t("babel.score.coinsBeyond"),
      detail: t("babel.score.coinsBeyondDetail"),
      coins: parts.beyond,
    });
    add({
      key: "time",
      kind: "row",
      label: t("babel.score.time"),
      detail: `${result.timeLeft} ${t("common.seconds")}`,
      points: floorTimeBonus(result, effects),
      coins: parts.time,
    });
    add({
      key: "perfect",
      kind: "row",
      label: t("babel.score.perfect"),
      points: result.perfect ? perfectBonus(effects) : 0,
      coins: parts.perfect,
    });
    add({ key: "pocket", kind: "row", label: name("pocket"), card: "pocket", coins: parts.words });
    // (Cosecha's coins: Larguísimas gives them now, unless an old run has it)
    const harvestCard = sourceCard(cards, "harvest");
    add({
      key: "harvest",
      kind: "row",
      label: name(harvestCard),
      card: harvestCard,
      coins: parts.longWords,
    });
    // (Prisa mejorada, Rayo and old Atajo give these coins: the one you
    // have names it)
    const fastCard = sourceCard(cards, "fastCoins");
    add({ key: "hurry", kind: "row", label: name(fastCard), card: fastCard, coins: parts.fast });
    // (Domador mejorado does it now; old runs may still own Coleccionista)
    const challengesCard = sourceCard(cards, "challengeCoins");
    add({
      key: "collector",
      kind: "row",
      label: name(challengesCard),
      card: challengesCard,
      detail: t("babel.score.challengesDetail", { n: result.challenges ?? 0 }),
      coins: parts.challenges,
    });
    add({
      key: "brokenClock",
      kind: "row",
      label: name("brokenClock"),
      card: "brokenClock",
      coins: parts.steady,
    });
    // The coins earned also give points (spending them doesn't take them away)
    add({
      key: "coinPoints",
      kind: "row",
      label: t("babel.score.coinPoints"),
      detail: t("babel.score.coinPointsDetail", {
        n: result.coins,
        p: COIN_EARN_POINTS + effects.coinPointsBonus,
      }),
      points: floorCoinPoints(result, effects),
    });
    // Perfeccionista and Apuesta act on everything above
    add({
      key: "perfection",
      kind: "row",
      label: name("perfectionist"),
      card: "perfectionist",
      detail: `×${formatMultiplier(effects.perfectFloorMultiplier)}`,
      points: result.perfection ?? 0,
    });
    if (result.perfectElite) {
      add({
        key: "perfectElite",
        kind: "row",
        label: t("babel.score.perfectElite"),
        detail: t("babel.score.perfectEliteDetail"),
        points: result.perfectElite,
      });
    }
    // Cards that multiply the whole floor (Rayo, Justo, Equilibrista,
    // Fénix) and A toda prisa's seconds
    for (const [id, v] of Object.entries(result.cardBonusBy ?? {})) {
      // (Fénix is inside Segunda vida mejorada now: it names it, unless an
      // old run still has Fénix)
      const shown = id === "phoenix" ? sourceCard(cards, "phoenix") : id;
      add({
        key: `f-${id}`,
        kind: "row",
        label: name(shown),
        card: shown,
        detail: floorCardDetail(id, effects, t),
        points: v,
      });
    }
    if (result.bet) {
      add({
        key: "bet",
        kind: "row",
        label: name("bet"),
        card: "bet",
        detail:
          result.bet > 0
            ? t("babel.score.betWon", { x: formatMultiplier(result.betX ?? 1 + effects.betWin) })
            : t("babel.score.betLost", { x: formatMultiplier(result.betX ?? 1 / (1 - effects.betLoss)) }),
        points: result.bet,
      });
    }
    lines.splice(0, lines.length, ...grouped(lines, (g) => t(`babel.score.groups.${g}`)));
    const subPoints = lines.reduce((s, l) => s + (l.points ?? 0), 0);
    const subCoins = lines.reduce((s, l) => s + (l.coins ?? 0), 0);
    lines.push({
      key: "sub",
      kind: "sub",
      label: t("babel.score.subtotal"),
      points: subPoints,
      coins: subCoins,
    });
    // Multipliers: this floor's for the points (the pacts it was played
    // with, and the floors passed: those count for the whole run), Codicia's
    // for the coins
    const mult = floorMultiplier(result, results, effects);
    const coinMult = subCoins ? parts.multiplier : 1;
    if (mult !== 1 || coinMult !== 1) {
      lines.push({
        key: "mult",
        kind: "mult",
        label: t("babel.score.multipliers"),
        points: mult,
        coins: coinMult,
        // (phones: it opens into them; desktop: they have their own panel)
        parts: [
          ...multParts.map(
            (p): Line => ({ key: `m-${p.id}`, kind: "mult", label: partName(p, t), text: partAdds(p) }),
          ),
          ...(coinMult !== 1
            ? [
                {
                  key: "m-coins",
                  kind: "mult",
                  label: t("babel.score.tabCoins"),
                  text: `×${formatMultiplier(coinMult)}`,
                } as Line,
              ]
            : []),
        ],
      });
    }
    lines.push({
      key: "total",
      kind: "total",
      label: t("babel.score.floorTotal", { floor: result.floor }),
      points: Math.round(subPoints * mult),
      coins: result.coins,
    });
    // The run's points so far (every floor × the pacts), before and after
    const runBefore = result.scoreBefore ?? runPoints(results.slice(0, -1), effects);
    const runNow = result.scoreAfter ?? runPoints(results, effects);
    return { lines, multParts, coinsWon: result.coins, runBefore, runNow };
  }, [result, results, effects, cards, t]);

  // Lines appear one by one, then the run's score; a tap shows it all
  const steps = lines.length + 1;
  // (looked at again: all at once)
  const [shown, setShown] = useState(review ? steps : 0);
  const [skipped, setSkipped] = useState(review);
  const done = shown >= steps;
  // (the screen follows the lines down as they come)
  useFollowReveal(shown);
  // (the tower is still over it, winning the floor: the lines wait)
  const climbing = useClimbing((c) => c.on) && !review;
  useEffect(() => {
    if (done || climbing) return;
    // The first line waits for the round's fanfare to pass
    if (shown === 0) return afterFanfare(400, () => setShown(1));
    const id = setTimeout(() => setShown((n) => n + 1), STEP_MS);
    return () => clearTimeout(id);
  }, [shown, done, climbing]);
  // A tick per line, higher each time, and the total (once per floor;
  // looked at again, quiet)
  useTallySound(review || !result ? null : result, shown, steps, skipped);
  // The newest line stays in sight (phones scroll the box)
  useEffect(() => {
    if (shown === 0 || skipped) return;
    const box = document.querySelector(".babel-screen--score .babel-scroll");
    const all = box?.querySelectorAll(".babel-score__line, .babel-score__run");
    all?.[all.length - 1]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [shown, skipped]);
  const skip = () => {
    setSkipped(true);
    setShown(steps);
  };
  // The group that is open (one at a time, once all is counted)
  const [open, setOpen] = useState<string | null>(null);

  // The coins fly to the purse when the floor's total shows
  const totalAt = lines.findIndex((l) => l.kind === "total");
  const coinsIn = totalAt >= 0 && shown > totalAt;
  const totalRef = useRef<HTMLElement | null>(null);
  const [purseCoins, setPurseCoins] = useState(coins - coinsWon);
  useEffect(() => {
    if (!coinsIn) return;
    if (skipped || coinsWon <= 0) {
      setPurseCoins(coins);
      return;
    }
    const from = totalRef.current?.querySelector(".babel-score__coins") ?? totalRef.current;
    const purse = document.querySelector(".babel-screen--score .babel-purse__coins");
    flyCoins(from ?? null, purse, Math.min(coinsWon, 8), () => {
      setPurseCoins(coins);
      if (!review) sfx("coin");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coinsIn]);

  const action = review ? (
    <BabelReviewActions view="score" />
  ) : !done ? (
    <button type="button" className="btn btn--ghost babel-climb-btn" onClick={skip}>
      {t("babel.score.skip")}
    </button>
  ) : mine ? (
    <button
      type="button"
      className="btn btn--babel babel-climb-btn"
      onClick={() =>
        settled && (multi ? sendBabelAction({ type: "continue" }) : continueAfterScore())
      }
      autoFocus
    >
      {result?.bonus ? t("babel.score.nextFloor") : t("babel.score.next")} ›
    </button>
  ) : (
    <button type="button" className="btn btn--babel" disabled>
      <FitText>{t("babel.room.waitingFor", { name: captainName ?? "" })}</FitText>
    </button>
  );

  const cell = (l: Line, which: "points" | "coins", still = skipped) => {
    const v = l[which];
    if (!v) return <b className={`babel-score__${which} is-empty`} />;
    const content =
      l.kind === "mult" ? (
        v === 1 ? null : (
          `×${formatMultiplier(v)}`
        )
      ) : (
        <CountUp
          to={v}
          instant={still}
          signed={l.kind === "row" && !(isMobile && which === "coins")}
        />
      );
    return (
      <b className={`babel-score__${which} ${v < 0 ? "is-minus" : ""}`}>
        {which === "coins" && content !== null && <Coin />}
        {content}
      </b>
    );
  };

  const runShown = shown >= steps;
  const rows = lines.filter((l) => l.kind === "row");
  const isOn = (kind: Line["kind"]) => {
    const i = lines.findIndex((l) => l.kind === kind);
    return i >= 0 && i < shown;
  };
  /** Desktop: a box of the sum at the foot (subtotal × multiplier = floor) */
  const sumBox = (kind: "sub" | "mult" | "total") => {
    const l = lines.find((x) => x.kind === kind);
    if (!l) return null;
    return (
      <div
        ref={kind === "total" ? (el) => void (totalRef.current = el) : undefined}
        className={`babel-sum__box babel-sum__box--${kind} ${isOn(kind) ? "is-on" : ""} ${skipped ? "is-instant" : ""}`}
      >
        <span>{l.label}</span>
        {isOn(kind) && (
          <div>
            {cell(l, "points")}
            {(l.coins ?? 0) !== (kind === "mult" ? 1 : 0) && cell(l, "coins")}
          </div>
        )}
      </div>
    );
  };
  const head = (
    <li className="babel-score__head" aria-hidden="true">
      <span />
      <span>{t("babel.score.tabPoints")}</span>
      <span>{t("babel.score.tabCoins")}</span>
    </li>
  );
  /** A line inside its group */
  const renderPart = (l: Line) => (
    <li key={l.key}>
      <span>
        {l.label} {l.detail && <small>{l.detail}</small>}
      </span>
      {l.text ? <b className="babel-score__points">{l.text}</b> : cell(l, "points", true)}
      {cell(l, "coins", true)}
    </li>
  );
  const renderLine = (l: Line) => {
    const i = lines.indexOf(l);
    if (i >= shown) return null;
    const isOpen = open === l.key;
    // (desktop, with none open: room to say what each group holds)
    const detail =
      l.detail ?? (!isMobile && l.parts && !open ? l.parts.map((p) => p.label).join(" · ") : null);
    const label = (
      <>
        {l.card && (
          <span
            className={`babel-score__tile babel-score__tile--${
              CARD_BY_ID[l.card]?.kind ??
              (l.card === "hotFloor" || l.card === "bonusFloor" || l.card === "eliteFloor"
                ? "event"
                : "item")
            }`}
            aria-hidden="true"
          >
            <BabelGlyph id={l.card} />
          </span>
        )}
        <span>
          {l.label} {detail && <small>{detail}</small>}
        </span>
      </>
    );
    return (
      <Fragment key={l.key}>
        <li
          ref={l.kind === "total" ? (el) => void (totalRef.current = el) : undefined}
          className={`babel-row babel-score__line babel-row--${l.kind === "row" ? "line" : l.kind} ${
            skipped ? "is-instant" : ""
          } ${l.parts ? "is-group" : ""} ${isOpen ? "is-open" : ""}`}
          onClick={
            l.parts && done
              ? (e) => {
                  setOpen(isOpen ? null : l.key);
                  releaseFocus(e);
                }
              : undefined
          }
        >
          {l.parts ? (
            <button type="button" className="babel-score__label babel-score__toggle" aria-expanded={isOpen}>
              {label}
              <Chevron className="babel-score__chevron" width={4} />
            </button>
          ) : (
            <span className="babel-score__label">{label}</span>
          )}
          {cell(l, "points")}
          {cell(l, "coins")}
        </li>
        {isOpen && (
          <li className={`babel-score__parts ${(l.parts?.length ?? 0) > 4 ? "is-long" : ""}`}>
            <ul>{l.parts?.map(renderPart)}</ul>
          </li>
        )}
      </Fragment>
    );
  };
  const run = runShown ? (
    <div className={`babel-score__run ${skipped ? "is-instant" : ""}`}>
      <span>{t("babel.score.run")}</span>
      <b>
        <CountUp to={runNow} from={runBefore} instant={skipped} />
      </b>
    </div>
  ) : null;

  return (
    <>
      <div
        className="game__container babel-screen babel-screen--v4 babel-screen--floor babel-screen--score"
        onClick={done ? undefined : skip}
      >
        <BabelPanelActions />
        <BabelTopPurse coins={review ? undefined : purseCoins} />
        <h1 className="screen-ribbon screen-ribbon--green">
          {result?.bonus
            ? t("babel.bonusFloorDone")
            : result?.perfect
              ? t("babel.choice.perfect", { floor })
              : t("babel.choice.title", { floor })}
        </h1>
        <BabelScroll>
          <BabelSideTower floor={floor} passed />
          {/* Phones: the jump, over everything (desktop: the tower says it) */}
          {!result?.bonus && isMobile && (
            <div className="babel-choice__head babel-summary__jump">
              <LevelJump from={floor} to={floor + 1} label={t("babel.floor")} hidePlus />
            </div>
          )}
          {/* An elite floor's bonus (the rare card comes next) */}
          {result?.eliteBonus && (
            <BabelBonusGot
              id={result.eliteBonus}
              power={cards.find((c) => c.id === result.eliteBonus)?.power ?? 1}
            />
          )}
          {/* Desktop: what gives what | what the multiplier is made of, and
              the whole sum across the foot. Phones: all in one list */}
          <div className={`babel-score ${isMobile ? "" : "babel-score--split"}`}>
            <BabelPanel label={t("babel.score.title")} className="babel-score__box">
              <ul className="babel-summary__rows">
                {head}
                {(isMobile ? lines : rows).map(renderLine)}
              </ul>
            </BabelPanel>
            {!isMobile && (
              <>
                <BabelPanel
                  tone="pink"
                  label={t("babel.score.multipliers")}
                  className={`babel-score__box babel-score__mults ${isOn("mult") ? "is-on" : ""}`}
                >
                  <MultiplierList parts={multParts} />
                </BabelPanel>
                <div className="babel-sum">
                  {sumBox("sub")}
                  <i aria-hidden="true">×</i>
                  {sumBox("mult") ?? <div className="babel-sum__box is-on">{t("babel.score.multipliers")} ×1</div>}
                  <i aria-hidden="true">=</i>
                  {sumBox("total")}
                  {run ?? <div className="babel-score__run is-waiting" aria-hidden="true" />}
                </div>
              </>
            )}
          </div>
          {isMobile && run}
          {!isMobile && <div className="babel-v4-actions">{action}</div>}
        </BabelScroll>
      </div>
      {isMobile && (
        <div className="screen-actions">
          {action}
          {!review && <BabelTowerButton />}
        </div>
      )}
    </>
  );
}

/** A number counting up from `from` to `to` (or straight to it) */
function CountUp({
  to,
  from = 0,
  instant = false,
  signed = false,
}: {
  to: number;
  from?: number;
  instant?: boolean;
  signed?: boolean;
}) {
  const [n, setN] = useState(instant ? to : from);
  useEffect(() => {
    if (instant) {
      setN(to);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / COUNT_MS);
      const eased = 1 - Math.pow(1 - k, 3);
      setN(Math.round(from + (to - from) * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, from, instant]);
  const text = Math.abs(n).toLocaleString("es-ES");
  if (n < 0) return <>−{text}</>;
  return <>{signed ? `+${text}` : text}</>;
}

/** A few coins fly from one place to another; `done` when the last lands */
function flyCoins(from: Element | null, to: Element | null, n: number, done: () => void) {
  if (!from || !to || n <= 0) {
    done();
    return;
  }
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const x0 = a.left + a.width / 2;
  const y0 = a.top + a.height / 2;
  const x1 = b.left + b.width / 2;
  const y1 = b.top + b.height / 2;
  let left = n;
  for (let i = 0; i < n; i++) {
    const coin = document.createElement("span");
    coin.className = "babel-fx__coin";
    coin.style.left = `${x0}px`;
    coin.style.top = `${y0}px`;
    document.body.appendChild(coin);
    const anim = coin.animate(
      [
        { transform: "translate(-50%, -50%) scale(0.6)", opacity: 0 },
        {
          transform: `translate(calc(-50% + ${(i % 3) * 10 - 10}px), calc(-50% - 1.5rem)) scale(1.1)`,
          opacity: 1,
          offset: 0.3,
        },
        {
          transform: `translate(calc(-50% + ${x1 - x0}px), calc(-50% + ${y1 - y0}px)) scale(0.8)`,
          opacity: 1,
        },
      ],
      { duration: 900, delay: i * 100, easing: "cubic-bezier(0.45, 0, 0.7, 1)", fill: "both" },
    );
    anim.onfinish = () => {
      coin.remove();
      to.animate?.([{ scale: "1" }, { scale: "1.12" }, { scale: "1" }], { duration: 240 });
      left -= 1;
      if (left === 0) done();
    };
  }
}
