import { useTranslation } from "react-i18next";

import type { ReactNode } from "react";

import { CLAN_COLORS, INK_COLORS, type ClanColor, type InkColor } from "../services/clans";
import { ClanGlyph } from "./ClanEmblem";
import { CLAN_EMBLEMS } from "./clanGlyphs";

/**
 * The drawings to pick from (a clan's emblem, a player's icon). letter
 * (players): a first choice, a letter tile ("" picks it; onLetter opens the
 * letters again when it's already the one chosen).
 */
export function EmblemGrid({
  emblem,
  color,
  ink = "ink",
  onEmblem,
  letter,
  onLetter,
  label,
}: {
  emblem: string;
  color: string;
  /** The drawing's colour, on the chosen one */
  ink?: string;
  onEmblem: (id: string) => void;
  letter?: string;
  onLetter?: () => void;
  label?: string;
}) {
  const { t } = useTranslation();
  const letterMode = !!letter && emblem === "";
  return (
    <div className="access-field">
      <span className="access-field__label">
        {label ?? t("clans.emblem")} · {CLAN_EMBLEMS.length + (letter ? 1 : 0)}
      </span>
      <div
        className={`clan-picker clan-picker--emblems clan-tone--${color} icon-ink--${ink} ${letter ? "clan-picker--tiles" : ""}`}
      >
        {letter && (
          <button
            type="button"
            className={`clan-picker__item clan-picker__letter ${letterMode ? "is-active" : ""}`}
            onClick={() => {
              onEmblem("");
              onLetter?.();
            }}
            aria-pressed={letterMode}
            aria-label={t("user.icon.letter")}
            title={t("user.icon.letter")}
          >
            {letter}
          </button>
        )}
        {CLAN_EMBLEMS.map((id) => (
          <button
            key={id}
            type="button"
            className={`clan-picker__item ${id === emblem ? "is-active" : ""}`}
            onClick={() => onEmblem(id)}
            aria-pressed={id === emblem}
            aria-label={id}
          >
            <ClanGlyph emblem={id} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** A row of colour swatches (label: what they colour) */
export function ColorRow<C extends string>({
  colors,
  value,
  onChange,
  label,
  className = "",
}: {
  colors: readonly C[];
  value: C;
  onChange: (c: C) => void;
  label?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className={`access-field ${className}`}>
      <span className="access-field__label">{label ?? t("clans.color")}</span>
      <div
        className={`clan-picker clan-picker--colors ${colors.length > 12 ? "clan-picker--colors-wide" : ""}`}
      >
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            className={`clan-swatch clan-swatch--${c} ${c === value ? "is-active" : ""}`}
            onClick={() => onChange(c)}
            aria-pressed={c === value}
            aria-label={t(`clans.colors.${c}`)}
            title={t(`clans.colors.${c}`)}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * A clan's emblem or a player's icon, chosen the same way: the result
 * (preview) with its two colours beside it (background and drawing; under
 * it on phones), then the drawings.
 */
export function IconCustomizer({
  preview,
  emblem,
  color,
  ink,
  onEmblem,
  onColor,
  onInk,
  letter,
  onLetter,
  label,
}: {
  preview: ReactNode;
  emblem: string;
  color: ClanColor;
  ink: InkColor;
  onEmblem: (id: string) => void;
  onColor: (c: ClanColor) => void;
  onInk: (c: InkColor) => void;
  letter?: string;
  onLetter?: () => void;
  label?: string;
}) {
  const { t } = useTranslation();
  // Black on black wouldn't show: the other one turns cream
  const pickColor = (c: ClanColor) => {
    onColor(c);
    if (c === "ink" && ink === "ink") onInk("cream");
  };
  const pickInk = (c: InkColor) => {
    onInk(c);
    if (c === "ink" && color === "ink") onColor("cream");
  };
  return (
    <>
      <div className="icon-editor__top">
        <div className="icon-editor__preview">{preview}</div>
        <div className="icon-editor__colors">
          <ColorRow
            colors={CLAN_COLORS}
            value={color}
            onChange={pickColor}
            label={t("user.icon.background")}
          />
          <ColorRow colors={INK_COLORS} value={ink} onChange={pickInk} label={t("user.icon.ink")} />
        </div>
      </div>
      <EmblemGrid
        emblem={emblem}
        color={color}
        ink={ink}
        onEmblem={onEmblem}
        letter={letter}
        onLetter={onLetter}
        label={label}
      />
    </>
  );
}
