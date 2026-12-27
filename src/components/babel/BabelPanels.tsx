import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import { BossInfoButton, EliteInfoButton } from "../../atoms/BabelBossInfo";
import StatBox from "../../atoms/StatBox";
import BossIcon from "../../atoms/BossIcon";
import BabelCard, { BabelEventRewardCard, formatMultiplier } from "../../atoms/BabelCard";
import closeIcon from "../../assets/close.svg";
import { FamilyGlyph } from "../../atoms/BabelGlyph";
import { cardFamilies, familyCounts, type OwnedCard } from "../../modes/babel/cards";
import {
  floorClimbPoints,
  floorCoinPoints,
  perfectBonus,
  floorTimeBonus,
  floorMultiplier,
  runPoints,
} from "../../modes/babel/economy";
import { BabelMini, BabelVotes } from "../../atoms/BabelCard";
import { BabelCardsModal, Coin, HeartIcon } from "../../atoms/BabelFloorBar";
import { EVENT_GLYPH, eventRewardParams } from "../../modes/babel/eventRewards";
import useEventRewards from "../../modes/babel/useEventRewards";
import useBabelStore from "../../store/useBabelStore";
import { nextFloorNumbers } from "../../modes/babel/nextFloor";
import useNextFloorContext from "../../modes/babel/useNextFloorContext";
import useMobileLayout from "../../hooks/useMobileLayout";
import { sfxAt } from "../../utils/sfx";
import {
  bonusAmount,
  CARD_BY_ID,
  computeEffects,
  isBonusCard,
  listedCards,
  unspent,
} from "../../modes/babel/cards";
import BabelGlyph from "../../atoms/BabelGlyph";
import {
  EVENT_AFTER_FLOORS,
  shopAfter,
  eliteTier,
  ELITE_BONUS_TIMES,
} from "../../modes/babel/floors";

/** "Tus cartas": each card as a short line (tile, name, effect); the
 *  whole list in a window */
export function BabelCardsPanel({
  newCardId,
  newCardIds = [],
}: {
  newCardId?: string | null;
  /** Several new ones (the antesala: what was picked or bought) */
  newCardIds?: string[];
}) {
  const { t } = useTranslation();
  // The bonuses (elite floors) last, in their own colour
  const all = useBabelStore((s) => s.cards);
  const cards = [
    ...listedCards(all),
    ...all.filter((c) => isBonusCard(c.id) || CARD_BY_ID[c.id]?.kind === "relic"),
  ];
  // (and the event's rewards that go on, after them)
  const events = useEventRewards();
  const total = cards.length + events.length;
  const isNew = (id: string) => id === newCardId || newCardIds.includes(id);
  const [open, setOpen] = useState(false);
  // A row tapped: that card, whole, in a window
  const [peek, setPeek] = useState<string | null>(null);
  const peeked = peek ? cards.find((c) => c.id === peek) : undefined;
  const peekedEvent = peek ? events.find((r) => `event:${r.id}` === peek) : undefined;
  return (
    <BabelPanel
      tone="cyan"
      label={t("babel.tabs.owned", { n: total })}
      className="babel-cards-panel"
    >
      {total === 0 ? (
        <p className="babel-panel__empty">{t("babel.effects.none")}</p>
      ) : (
        <>
          <ul className="babel-cards-panel__list">
            {cards.map((c) => {
              const bonus = isBonusCard(c.id);
              const kind = bonus ? "bonus" : (CARD_BY_ID[c.id]?.kind ?? "advantage");
              // One-use cards: crossed out when used, "×2" with several (a
              // bonus: how many times it stacks)
              const left = bonus
                ? (c.power ?? 1)
                : c.count === undefined
                  ? null
                  : unspent(c);
              return (
                <li
                  key={c.id}
                  className={`babel-cards-panel__item is-${kind} ${isNew(c.id) ? "is-new" : ""} ${left !== null && left <= 0 ? "is-spent" : ""}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => setPeek(c.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setPeek(c.id);
                    }
                  }}
                >
                  <BabelMini cardId={c.id} families />
                  <span className="babel-cards-panel__text">
                    <strong>
                      {left !== null && left <= 0 ? (
                        <s>{t(`babel.cards.${c.id}.name`)}</s>
                      ) : (
                        t(`babel.cards.${c.id}.name`)
                      )}
                      {left !== null && left > 1 && (
                        <span className="babel-card__count">×{left}</span>
                      )}
                      {left !== null && left <= 0 && (
                        <span className="babel-card__badge">
                          {t("babel.used")}
                        </span>
                      )}
                      {!bonus && (c.count ?? 1) > 1 && (c.spent ?? 0) > 0 && unspent(c) > 0 && (
                        <span className="babel-card__badge">
                          {t("babel.usedOf", { n: c.spent, total: c.count })}
                        </span>
                      )}
                      {isNew(c.id) && (
                        <span className="babel-card__badge">
                          {t("babel.new")}
                        </span>
                      )}
                    </strong>
                    <small>
                      {bonus
                        ? t(`babel.cards.${c.id}.desc`, { n: bonusAmount(c.id, c.power ?? 1) })
                        : t(
                        (c.power ?? 1) < 1
                          ? `babel.cards.${c.id}.descHalf`
                          : c.upgraded && CARD_BY_ID[c.id]?.upgradable
                            ? `babel.cards.${c.id}.descUp`
                            : `babel.cards.${c.id}.desc`,
                        { defaultValue: t(`babel.cards.${c.id}.desc`) },
                      )}
                      {c.upgraded && CARD_BY_ID[c.id]?.kind === "pact" && (
                        <> · {t("babel.upgrade.perk")}: {t(`babel.cards.${c.id}.perk`)}</>
                      )}
                    </small>
                  </span>
                </li>
              );
            })}
            {events.map((r) => {
              const name = t(`babel.event.${r.id}.name`);
              return (
                <li
                  key={`event:${r.id}`}
                  className={`babel-cards-panel__item is-event ${r.used ? "is-spent" : ""}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => setPeek(`event:${r.id}`)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setPeek(`event:${r.id}`);
                    }
                  }}
                >
                  <span className="babel-mini babel-mini--event" aria-hidden="true">
                    <BabelGlyph id={EVENT_GLYPH[r.id]} />
                  </span>
                  <span className="babel-cards-panel__text">
                    <strong>
                      {r.used ? <s>{name}</s> : name}
                      {r.used && <span className="babel-card__badge">{t("babel.used")}</span>}
                    </strong>
                    <small>{t(`babel.event.${r.id}.desc`, eventRewardParams(r))}</small>
                  </span>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="babel-panel__link"
            onClick={() => setOpen(true)}
          >
            {t("babel.panels.seeAll")}
          </button>
        </>
      )}
      <BabelCardsModal
        open={open}
        onClose={() => setOpen(false)}
        newCardId={newCardId}
      />
      {peeked && (
        <BabelCardPeek
          cardId={peeked.id}
          upgraded={peeked.upgraded}
          power={peeked.power}
          count={peeked.count}
          spent={peeked.spent}
          onClose={() => setPeek(null)}
        />
      )}
      {peekedEvent && (
        <PeekWindow label={t(`babel.event.${peekedEvent.id}.name`)} onClose={() => setPeek(null)}>
          <BabelEventRewardCard reward={peekedEvent} variant="tall" />
        </PeekWindow>
      )}
    </BabelPanel>
  );
}

/** One of your cards, whole (a row of the list tapped) */
export function BabelCardPeek({
  cardId,
  upgraded,
  power,
  count,
  spent,
  onClose,
  owned: given,
}: {
  cardId: string;
  upgraded: boolean;
  power?: number;
  count?: number;
  spent?: number;
  onClose: () => void;
  /** The cards it goes with (a run in the history), not the run's */
  owned?: OwnedCard[];
}) {
  const { t } = useTranslation();
  // Its families: what they are and how many of each you have
  const ownCards = useBabelStore((s) => s.cards);
  const owned = given ?? ownCards;
  const families = CARD_BY_ID[cardId]?.bonus ? [] : cardFamilies(cardId);
  const counts = familyCounts(owned);
  return (
    <PeekWindow label={t(`babel.cards.${cardId}.name`)} onClose={onClose}>
      <BabelCard cardId={cardId} upgraded={upgraded} power={power} count={count} spent={spent} />
      {families.length > 0 && (
        <div className="babel-card-peek__families">
          <ul>
            {families.map((f) => (
              <li key={f}>
                <span className={`babel-family babel-family--${f}`} aria-hidden="true">
                  <FamilyGlyph family={f} />
                </span>
                <strong>{t(`babel.families.${f}`)}</strong>
                <small>{t("babel.familyInfo.owned", { count: counts[f] ?? 0 })}</small>
              </li>
            ))}
          </ul>
          <p>{t("babel.familyInfo.desc")}</p>
        </div>
      )}
    </PeekWindow>
  );
}

/** The window of one card. Phones: over the whole width, closed with the X on
 *  its corner */
function PeekWindow({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content babel-card-peek"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={label}
      >
        {isMobile && (
          <button
            type="button"
            className="modal__close btn btn--lost btn--xs"
            onClick={onClose}
            aria-label={t("common.close")}
            autoFocus
          >
            <img src={closeIcon} alt="" width={16} height={16} />
          </button>
        )}
        {children}
        {!isMobile && (
          <button type="button" className="btn btn--babel" autoFocus onClick={onClose}>
            {t("common.close")}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** The next floor's numbers (letters, goal or the boss's life, time,
 *  challenges), normal or elite */
export function useNextCells(floor: number, elite: boolean) {
  const { t } = useTranslation();
  // (short: the panel's title already says which floor)
  const label = (key: string) => t(`babel.next.${key}`);
  const n = nextFloorNumbers(floor, useNextFloorContext(), elite);
  const { isBoss } = n;
  const after =
    shopAfter(floor, n.e)
      ? t("babel.stats.thenShop")
      : EVENT_AFTER_FLOORS.includes(floor)
        ? t("babel.stats.thenEvent")
        : null;

  const cells = [
    {
      key: "letters",
      label: label("letters"),
      value: n.minLen === n.maxLen ? `${n.minLen}` : `${n.minLen}–${n.maxLen}`,
    },
    isBoss
      ? { key: "life", label: label("bossLife"), value: `${n.life} %` }
      : { key: "goal", label: label("goal"), value: `${n.goal} %` },
    { key: "time", label: label("time"), value: `${n.time} ${t("common.seconds")}` },
    isBoss
      ? // (the boss has no challenges: its phases, as the 4th box)
        { key: "phases", label: label("phases"), value: "3" }
      : { key: "challenges", label: label("challenges"), value: n.challenges },
  ];

  return { cells, after, isBoss };
}

/** The next floor's numbers in one slim row (the strategy screen: they
 *  help to choose, they aren't the screen) */
export function BabelNextStrip({ floor }: { floor: number }) {
  const { t } = useTranslation();
  const { cells, isBoss } = useNextCells(floor, false);
  return (
    <dl className={`babel-next-strip ${isBoss ? "is-boss" : ""}`}>
      <dt className="babel-next-strip__title">
        {isBoss ? t("babel.stats.nextBoss") : t("babel.stats.next", { floor })}
      </dt>
      {cells.map((c) => (
        <div key={c.key} className="babel-next-strip__cell">
          <dt>{c.label}</dt>
          <dd>{c.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What comes next: letters, goal, time and challenges of the next floor */
export function BabelNextPanel({
  floor,
  stopFirst = null,
  elite = false,
}: {
  floor: number;
  /** The shop or event comes before that floor (floor's summary) */
  stopFirst?: "shop" | "event" | null;
  /** Its elite version (crossroads): higher goal, less time, its boss's
   *  power */
  elite?: boolean;
}) {
  const { t } = useTranslation();
  const bossId = useBabelStore((s) => s.bossId);
  const { cells, after, isBoss } = useNextCells(floor, elite);

  // The shop / event comes first: only that (the boss or floor after it is
  // shown on its own screen, right before playing it)
  if (stopFirst) {
    const shop = stopFirst === "shop";
    return (
      <BabelPanel
        tone={shop ? "orange" : "cyan"}
        label={t(shop ? "babel.stats.nextShop" : "babel.stats.nextEvent")}
        className={`babel-next-stop babel-next-stop--${stopFirst}`}
      >
        <span className="babel-next-stop__mark" aria-hidden="true">
          <span>{shop ? "$" : "?"}</span>
        </span>
        <p className="babel-next-stop__hint">
          {t(shop ? "babel.stats.stopShopHint" : "babel.stats.stopEventHint")}
        </p>
        <span className="babel-next-panel__tag">
          {t("babel.stats.thenFloor", { floor })}
        </span>
      </BabelPanel>
    );
  }

  return (
    <BabelPanel
      tone={isBoss || elite ? "pink" : "orange"}
      label={
        isBoss
          ? t("babel.stats.nextBoss")
          : elite
            ? t("babel.stats.nextElite", { floor })
            : t("babel.stats.next", { floor })
      }
      className={`babel-next-panel ${elite ? "is-elite" : ""}`}
    >
      {isBoss && bossId && (
        <div className="babel-next-panel__boss-row">
          <strong className="babel-next-panel__boss">
            {t(`babel.bosses.${bossId}.name`)}
          </strong>
          <span className="babel-next-panel__boss-desc">
            {t(`babel.bosses.${bossId}.desc`)}
          </span>
          <BossInfoButton bossId={bossId} />
        </div>
      )}
      {/* An elite: the boss's minion and its power */}
      {elite && !isBoss && bossId && eliteTier(floor) >= 0 && (
        <div className="babel-next-panel__boss-row">
          <strong className="babel-next-panel__boss">{t(`babel.elite.names.${bossId}`)}</strong>
          <span className="babel-next-panel__boss-desc">
            {t(`babel.elite.powers.${bossId}.p${eliteTier(floor) + 1}`)}
          </span>
          <EliteInfoButton bossId={bossId} tier={eliteTier(floor)} />
        </div>
      )}
      <dl
        className="babel-next-panel__grid"
        data-cells={cells.length}
        style={{ "--cells": cells.length } as React.CSSProperties}
      >
        {cells.map((c) => (
          <div key={c.key} className={`babel-next-panel__cell is-${c.key}`}>
            <dt>{c.label}</dt>
            <dd>{c.value}</dd>
          </div>
        ))}
      </dl>
      {after && <span className="babel-next-panel__tag">{after}</span>}
    </BabelPanel>
  );
}

/** The run's numbers in a row: the last floor's points and time, the total,
 *  coins, lives and the pacts' multiplier (summary and antesala) */
export function BabelRunStats() {
  const { t } = useTranslation();
  const cards = useBabelStore((s) => s.cards);
  const coins = useBabelStore((s) => s.coins);
  const lives = useBabelStore((s) => s.lives);
  const results = useBabelStore((s) => s.results);
  const result = results[results.length - 1];
  const isMobile = useMobileLayout();
  const effects = computeEffects(cards);
  const timeBonus = result ? floorTimeBonus(result, effects) : 0;
  if (!result) return null;
  // The same numbers as the floor's score screen: the floor's points with the
  // multiplier (its yellow row) and the run's points so far (every floor × the
  // pacts, «TU PUNTUACIÓN ACTUAL»; after the first floor, the same number)
  const mult = floorMultiplier(result, results, effects);
  const floorPoints = Math.round(
    (result.points +
      timeBonus +
      (result.perfect ? perfectBonus(effects) : 0) +
      (result.bet ?? 0) +
      (result.cardBonus ?? 0) +
      (result.perfection ?? 0) +
      (result.perfectElite ?? 0) +
      floorClimbPoints(result, effects) +
      floorCoinPoints(result, effects)) *
      mult,
  );
  const runScore = runPoints(results, effects);
  return (
    <div className="stat-grid babel-v4-stats">
      <StatBox
        accent="yellow"
        label={isMobile ? t("babel.stats.thisRound") : t("babel.stats.points")}
        value={floorPoints}
        note={
          timeBonus > 0 && mult === 1
            ? t("babel.stats.pointsNote", {
                letters: result.points,
                time: timeBonus,
              })
            : undefined
        }
        size="sm"
      />
      <StatBox
        accent="cyan"
        label={t("babel.stats.total")}
        value={runScore}
        size="sm"
      />
      <StatBox
        accent="white"
        label={t("babel.stats.time_short")}
        value={`${result.timeLeft}${t("common.seconds")}`}
        size="sm"
      />
      <StatBox
        accent="orange"
        label={t("babel.coins")}
        value={coins}
        size="sm"
        icon={<Coin />}
      />
      <StatBox
        accent="green"
        label={t("babel.lives")}
        value={lives}
        size="sm"
        icon={<HeartIcon />}
      />
      <StatBox
        accent="pink"
        label={t("babel.stats.pacts")}
        value={`×${formatMultiplier(effects.scoreMultiplier)}`}
        size="sm"
      />
    </div>
  );
}

/** A way up as a door: closed, the stairs or the boss's minion (`minion`)
 *  look out over it; picked, it opens and they come forward */
function PathDoor({ floor, minion }: { floor: number; minion?: string | null }) {
  return (
    <span className="babel-door" aria-hidden="true">
      <span className="babel-door__room">
        {minion ? (
          <BossIcon bossId={minion} level={eliteTier(floor)} className="babel-door__who" />
        ) : (
          <svg className="babel-door__who" viewBox="0 -4 100 104">
            <path d="M50 -2L76 26H61V42H39V26H24Z" fill="#fff6dc" stroke="#24004a" strokeWidth="5" strokeLinejoin="round" />
            <g stroke="#24004a" strokeWidth="4">
              <path d="M26 52H74V68H26Z" fill="#cf7527" />
              <path d="M18 68H82V84H18Z" fill="#ee8c33" />
              <path d="M10 84H90V104H10Z" fill="#ff9d3d" />
            </g>
          </svg>
        )}
      </span>
      <i className="babel-door__leaf" />
      <i className="babel-door__leaf babel-door__leaf--right" />
      <b className="babel-door__sign">{floor}</b>
    </span>
  );
}

/**
 * Crossroads (antesala): the two ways up side by side, each with its floor's
 * numbers and its reward. Nothing chosen at first: the floor doesn't start
 * until one is (room: the captain chooses).
 */
export function BabelForkPanel({
  floor,
  elite,
  onPick,
  disabled = false,
  votes,
  myVote,
  onVote,
}: {
  floor: number;
  /** The path chosen (null: none yet) */
  elite: boolean | null;
  onPick: (elite: boolean) => void;
  disabled?: boolean;
  /** Room: the votes for each path… */
  votes?: { normal: number; elite: number };
  /** …this player's vote, and how it votes (everyone votes; the most
   *  voted path is the one taken) */
  myVote?: boolean | null;
  onVote?: (elite: boolean | null) => void;
}) {
  const { t } = useTranslation();
  const bossId = useBabelStore((s) => s.bossId);
  // The door chosen opens (and the minion looks out); not on coming back
  const heard = useRef(elite);
  useEffect(() => {
    if (heard.current === elite) return;
    heard.current = elite;
    if (elite === null) return;
    return sfxAt(
      [0, "door", { volume: 0.5 }],
      ...(elite ? ([[260, "minion", { volume: 0.4, rate: 1.2 }]] as [number, "minion", object][]) : []),
    );
  }, [elite]);
  const normal = useNextCells(floor, false);
  const hard = useNextCells(floor, true);
  const path = (isElite: boolean) => {
    const { cells } = isElite ? hard : normal;
    const on = elite === isElite;
    const voted = !!onVote && myVote === isElite;
    const wants = votes ? (isElite ? votes.elite : votes.normal) : 0;
    return (
      <button
        type="button"
        className={`babel-path ${isElite ? "babel-path--elite" : ""} ${on ? "is-on" : ""} ${voted ? "is-voted" : ""}`}
        aria-pressed={onVote ? voted : on}
        disabled={disabled && !onVote}
        onClick={() => (onVote ? onVote(voted ? null : isElite) : onPick(isElite))}
      >
        <span className="babel-path__head">
          <PathDoor floor={floor} minion={isElite ? bossId : undefined} />
          <span className="babel-path__name">
            {t(isElite ? "babel.path.elite" : "babel.path.normal")}
          </span>
          <span className="babel-path__desc">
            {isElite
              ? t("babel.path.eliteDesc", {
                  power:
                    bossId && eliteTier(floor) >= 0
                      ? t(`babel.elite.short.${bossId}.p${eliteTier(floor) + 1}`)
                      : "",
                })
              : t("babel.path.normalDesc")}
          </span>
        </span>
        <dl className="babel-path__grid">
          {cells.map((c) => (
            <div key={c.key} className="babel-path__cell">
              <dt>{c.label}</dt>
              <dd>{c.value}</dd>
            </div>
          ))}
        </dl>
        <span className="babel-path__reward">
          {t(isElite ? "babel.path.eliteReward" : "babel.path.normalReward")}
        </span>
        {wants > 0 && (
          <BabelVotes count={wants} label={t("babel.room.votes", { count: wants })} />
        )}
        {on && (
          <span className="babel-path__check" aria-hidden="true">
            ✓
          </span>
        )}
      </button>
    );
  };
  return (
    // (no box nor title of its own: the ribbon says it, and the two doors are
    // the screen; the sentence stays once a path is picked)
    <div className={`babel-fork-panel ${elite === null ? "is-open" : ""}`}>
      <div className="babel-paths" role="group" aria-label={t("babel.path.title", { floor })}>
        {path(false)}
        {path(true)}
      </div>
      {(!disabled || onVote) && (
        <p className="babel-fork-panel__hint">
          {onVote ? t("babel.path.voteHint") : t("babel.path.hint")}
        </p>
      )}
    </div>
  );
}

/** The bonus an elite floor just gave (its score screen) */
export function BabelBonusGot({ id, power }: { id: string; power: number }) {
  const { t } = useTranslation();
  return (
    <div className="babel-bonus-got">
      <span className="babel-bonus__tile" aria-hidden="true">
        <BabelGlyph id={id} />
      </span>
      <span>
        {/* (an elite's bonus comes twice: what it gave, then the total) */}
        <b>{t("babel.bonus.got")}</b>{" "}
        {t(`babel.cards.${id}.desc`, { n: bonusAmount(id, ELITE_BONUS_TIMES) })}
        {power > ELITE_BONUS_TIMES && ` · ${t("babel.bonus.stack", { n: power })}`}
      </span>
    </div>
  );
}
