import i18n from "i18next";
import { useTranslation } from "react-i18next";

import {
  bonusAmount,
  CARD_BY_ID,
  cardFamilies,
  cardMultiplier,
  familyCounts,
  emblemStep,
  biggestFamily,
  finisherStep,
  FINISHERS,
  type CardKind,
  type Family,
  type Rarity,
} from "../modes/babel/cards";
import { softerPact } from "../modes/babel/useCardText";
import useBabelStore from "../store/useBabelStore";
import BabelGlyph, { FamilyGlyph } from "./BabelGlyph";
import { EVENT_GLYPH, eventDescKey, eventRewardParams, type EventReward } from "../modes/babel/eventRewards";

/** A card's families, as small emblems on its tile's corner */
export function BabelFamilies({ families }: { families: Family[] }) {
  const { t } = useTranslation();
  if (families.length === 0) return null;
  return (
    <span className="babel-card__families">
      {families.map((f) => (
        <span
          key={f}
          className={`babel-family babel-family--${f}`}
          // (desktop: its name shows on hover, see babel.scss)
          data-name={t(`babel.families.${f}`)}
          role="img"
          aria-label={t(`babel.families.${f}`)}
        >
          <FamilyGlyph family={f} />
        </span>
      ))}
    </span>
  );
}

/** Votes in a room: a tab on the card's bottom corner, a person and the
 *  count (the label says it in words). The same on every vote: cards, the
 *  event's rewards, the crossroads and the shop */
export function BabelVotes({
  count,
  label,
  className = "",
}: {
  count: number;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={`babel-card__votes ${className}`}
      role="img"
      aria-label={label}
      title={label}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="8" r="4" />
        <path d="M4.5 21c0-4.1 3.4-7.5 7.5-7.5s7.5 3.4 7.5 7.5" />
      </svg>
      {count}
    </span>
  );
}

/** Rarity as a small tag in its colour (common cream, rare cyan, epic
 *  yellow); rare and epic cards also shine */
export function BabelGems({ rarity }: { rarity: Rarity }) {
  const { t } = useTranslation();
  return (
    <span className={`babel-rarity babel-rarity--${rarity}`}>
      {rarity === "epic" && <span aria-hidden="true">★ </span>}
      {t(`babel.rarity.${rarity}`)}
    </span>
  );
}

export type BabelCardTone = CardKind | "item" | "boss" | "event" | "bonus";
/** tall: big card (shop, desktop choice) · wide: one row (phone choice) ·
 *  row: a line of a list (owned cards) */
export type BabelCardVariant = "tall" | "wide" | "row";

interface BabelTileCardProps {
  symbol: React.ReactNode;
  name: React.ReactNode;
  desc: string;
  /** Face colour: advantage teal, pact wine; items and bosses dark */
  tone: BabelCardTone;
  /** Border colour and gems */
  rarity?: Rarity;
  variant?: BabelCardVariant;
  kindLabel?: string;
  multiplier?: string;
  upgradedLabel?: string;
  /** Eco (×2) / Tijeras (½) on this card */
  powerLabel?: string;
  /** Small tag next to the name ("NUEVA") */
  badge?: string;
  selected?: boolean;
  onClick?: () => void;
  footer?: React.ReactNode;
  disabled?: boolean;
  /** Something next to the card's top row */
  extra?: React.ReactNode;
  /** Rooms: the votes, a tab on the card's bottom corner (BabelVotes) */
  votes?: React.ReactNode;
  className?: string;
  /** Over the tile's corner (one-use cards: "×2") */
  tileBadge?: React.ReactNode;
  /** Its families (emblems on the tile's other corner) */
  families?: Family[];
}

/**
 * Card layout shared by cards, shop items and bosses. The face says the kind
 * (advantage / pact / item / boss); the border and the gems, the rarity.
 */
export function BabelTileCard({
  symbol,
  name,
  desc,
  tone,
  rarity,
  variant = "tall",
  kindLabel,
  multiplier,
  upgradedLabel,
  powerLabel,
  badge,
  selected = false,
  onClick,
  footer,
  disabled = false,
  extra,
  votes,
  className = "",
  tileBadge,
  families,
}: BabelTileCardProps) {
  const Tag = onClick ? "button" : "div";
  const tags = (multiplier || upgradedLabel || powerLabel) && (
    <span className="babel-card__tags">
      {multiplier && <span className="babel-card__mult">{multiplier}</span>}
      {upgradedLabel && <span className="babel-card__up">{upgradedLabel}</span>}
      {powerLabel && <span className="babel-card__power">{powerLabel}</span>}
    </span>
  );
  return (
    <Tag
      type={onClick ? "button" : undefined}
      className={`babel-card babel-card--${tone} babel-card--${variant} ${rarity ? `babel-card--${rarity}` : ""} ${selected ? "is-selected" : ""} ${className}`}
      onClick={onClick}
      disabled={onClick ? disabled : undefined}
      aria-pressed={onClick && variant !== "row" ? selected : undefined}
    >
      {/* Epic: little sparkles twinkling over the face */}
      {rarity === "epic" && (
        <span className="babel-card__sparkles" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
      <span className="babel-card__tile">
        <span aria-hidden="true">{symbol}</span>
        {tileBadge}
        {families && <BabelFamilies families={families} />}
      </span>
      <span className="babel-card__body">
        {variant !== "row" && (kindLabel || rarity || extra) && (
          <span className="babel-card__top">
            {kindLabel && <span className="babel-card__kind">{kindLabel}</span>}
            {extra}
            {rarity && <BabelGems rarity={rarity} />}
          </span>
        )}
        <span className="babel-card__name">
          {name}
          {badge && <span className="babel-card__badge">{badge}</span>}
        </span>
        <span className="babel-card__desc">{desc}</span>
        {tags}
      </span>
      {variant === "row" && rarity && <BabelGems rarity={rarity} />}
      {footer}
      {votes}
    </Tag>
  );
}

interface BabelCardProps {
  cardId: string;
  upgraded?: boolean;
  /** ×2 (Eco) or ×0.5 (Tijeras) */
  power?: number;
  variant?: BabelCardVariant;
  selected?: boolean;
  badge?: string;
  onClick?: () => void;
  /** Footer (e.g. price and buy button in the shop) */
  footer?: React.ReactNode;
  disabled?: boolean;
  extra?: React.ReactNode;
  votes?: React.ReactNode;
  className?: string;
  /** One-use cards in your hand: how many and how many are used */
  count?: number;
  spent?: number;
}

/** A BABEL card: kind (advantage / pact), rarity, symbol, name, effect */
export default function BabelCard({
  cardId,
  upgraded = false,
  power = 1,
  variant = "tall",
  selected,
  badge,
  onClick,
  footer,
  disabled = false,
  extra,
  votes,
  className,
  count,
  spent = 0,
}: BabelCardProps) {
  const { t } = useTranslation();
  const owned = useBabelStore((s) => s.cards);
  const card = CARD_BY_ID[cardId];
  if (!card) return null;
  // Tijeras: the pact as it comes (its punishment halved)
  const halved = power < 1 && i18n.exists(`babel.cards.${cardId}.descHalf`);
  // A bonus (elite floors): its own colour; how much it gives now, and ×k
  // when it has stacked
  const bonus = !!card.bonus;
  const softer = upgraded ? softerPact(i18n, cardId, halved) : null;
  const desc = softer
    ? t(softer)
    : bonus
    ? t(`babel.cards.${cardId}.desc`, { n: bonusAmount(cardId, power) })
    : halved
    ? t(`babel.cards.${cardId}.descHalf`)
    : upgraded && card.upgradable
      ? t(`babel.cards.${cardId}.descUp`)
      : t(`babel.cards.${cardId}.desc`);
  // An improved pact: its punishment and, after it, what it gives now
  const withPerk =
    upgraded && !softer && card.kind === "pact" && i18n.exists(`babel.cards.${cardId}.perk`)
      ? `${desc} · ${t("babel.upgrade.perk")}: ${t(`babel.cards.${cardId}.perk`)}`
      : desc;
  // A finisher: what it gives now (taken: with itself counted)
  const family = FINISHERS[cardId];
  const has = owned.some((o) => o.id === cardId);
  const emblem = cardId === "emblem";
  const finisherNow = family
    ? finisherStep(cardId, upgraded) * (familyCounts(owned)[family] + (has ? 0 : 1))
    : emblem
      ? emblemStep(upgraded, power) * biggestFamily(owned)
      : 0;
  const fullDesc = family || emblem
    ? `${withPerk} · ${t("babel.finisherNow", { x: formatMultiplier(Math.round(finisherNow * 100) / 100) })}`
    : withPerk;
  // One-use cards: all used → crossed out; several left → "×2"
  const left = count === undefined ? null : count - spent;
  const used = left !== null && left <= 0;
  // Several, some used: "1/2 USADAS"
  const partly = count !== undefined && count > 1 && spent > 0 && !used;

  return (
    <BabelTileCard
      symbol={<BabelGlyph id={cardId} />}
      name={
        used ? (
          <s className="babel-card__struck">{t(`babel.cards.${cardId}.name`)}</s>
        ) : (
          t(`babel.cards.${cardId}.name`)
        )
      }
      desc={fullDesc}
      tone={bonus ? "bonus" : card.kind}
      rarity={bonus ? undefined : card.rarity}
      variant={variant}
      kindLabel={t(`babel.kind.${bonus ? "bonus" : card.kind}`)}
      multiplier={
        card.kind === "pact" && cardMultiplier({ id: cardId, upgraded }) !== 1
          ? t("babel.multiplier", {
              x: formatMultiplier(cardMultiplier({ id: cardId, upgraded })),
            })
          : undefined
      }
      powerLabel={
        bonus
          ? undefined
          : power > 1 ? t("babel.power.double") : power < 1 ? t("babel.power.half") : undefined
      }
      upgradedLabel={upgraded ? t("babel.upgraded") : undefined}
      badge={
        used ? t("babel.used") : partly ? t("babel.usedOf", { n: spent, total: count }) : badge
      }
      selected={selected}
      onClick={onClick}
      footer={footer}
      tileBadge={
        bonus && power > 1 ? (
          <span className="babel-card__count">×{power}</span>
        ) : left !== null && left > 1 ? (
          <span className="babel-card__count">×{left}</span>
        ) : undefined
      }
      disabled={disabled}
      extra={extra}
      votes={votes}
      className={`${className ?? ""} ${used ? "is-spent" : ""}`}
      families={bonus ? undefined : cardFamilies(cardId)}
    />
  );
}

/** Only the card's tile, border in its rarity (lists of owned cards) */
export function BabelMini({
  cardId,
  title,
  families = false,
}: {
  cardId: string;
  title?: string;
  /** Its families' emblems on the corner, as on the card */
  families?: boolean;
}) {
  const card = CARD_BY_ID[cardId];
  if (!card) return null;
  return (
    <span
      className={`babel-mini babel-mini--${card.bonus ? "bonus" : card.kind} babel-mini--${card.rarity}`}
      title={title}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      aria-label={title}
    >
      <BabelGlyph id={cardId} />
      {families && !card.bonus && <BabelFamilies families={cardFamilies(cardId)} />}
    </span>
  );
}

/** A reward of the event that goes on, as one more of your cards */
export function BabelEventRewardCard({
  reward,
  variant = "row",
  onClick,
}: {
  reward: EventReward;
  variant?: BabelCardVariant;
  onClick?: () => void;
}) {
  const { t } = useTranslation();
  const name = t(`babel.event.${reward.id}.name`);
  return (
    <BabelTileCard
      tone="event"
      variant={variant}
      symbol={<BabelGlyph id={EVENT_GLYPH[reward.id]} />}
      kindLabel={t("babel.event.kind")}
      name={reward.used ? <s className="babel-card__struck">{name}</s> : name}
      desc={t(eventDescKey(reward.id, reward.tier), eventRewardParams(reward, i18n.language))}
      badge={reward.used ? t("babel.used") : undefined}
      className={reward.used ? "is-spent" : ""}
      onClick={onClick}
    />
  );
}

/** 1.3 → "1,3" (in the player's language) */
export const formatMultiplier = (x: number) =>
  x.toLocaleString(i18n.language, { maximumFractionDigits: 2 });
