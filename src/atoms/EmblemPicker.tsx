import { useTranslation } from "react-i18next";

import { CLAN_COLORS, type ClanColor } from "../services/clans";
import { ClanGlyph } from "./ClanEmblem";
import { CLAN_EMBLEMS } from "./clanGlyphs";

/** Emblem and colour of a clan (create / edit), or of a player's icon
 *  (letter: a first choice, the name's initial; emblem "" picks it) */
export default function EmblemPicker({
  emblem,
  color,
  onEmblem,
  onColor,
  letter,
  label,
}: {
  emblem: string;
  color: ClanColor;
  onEmblem: (id: string) => void;
  onColor: (c: ClanColor) => void;
  letter?: string;
  label?: string;
}) {
  const { t } = useTranslation();
  return (
    <>
        <div className="access-field">
          <span className="access-field__label">
            {label ?? t("clans.emblem")} · {CLAN_EMBLEMS.length}
          </span>
          <div
            className={`clan-picker clan-picker--emblems clan-tone--${color} ${letter ? "clan-picker--tiles" : ""}`}
          >
            {letter && (
              <button
                type="button"
                className={`clan-picker__item clan-picker__letter ${emblem === "" ? "is-active" : ""}`}
                onClick={() => onEmblem("")}
                aria-pressed={emblem === ""}
                aria-label={t("user.icon.initial")}
                title={t("user.icon.initial")}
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
        {/* The initial keeps its cream tile: no colour to pick */}
        {!(letter && emblem === "") && <div className="access-field">
          <span className="access-field__label">{t("clans.color")}</span>
          <div className="clan-picker clan-picker--colors">
            {CLAN_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`clan-swatch clan-swatch--${c} ${c === color ? "is-active" : ""}`}
                onClick={() => onColor(c)}
                aria-pressed={c === color}
                aria-label={t(`clans.colors.${c}`)}
              />
            ))}
          </div>
        </div>}
    </>
  );
}
