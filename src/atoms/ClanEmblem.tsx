import BabelGlyph, { GlyphLayers } from "./BabelGlyph";
import { CLAN_SHAPES } from "./clanGlyphs";

/** Clan badge: its glyph on a circle of its colour (ink outline) */
export default function ClanEmblem({
  emblem,
  color,
  ink = "ink",
  size = "md",
  className = "",
}: {
  emblem: string;
  color: string;
  /** The drawing's colour ("ink": the usual dark) */
  ink?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      className={`clan-emblem clan-emblem--${color} clan-emblem--${size} icon-ink--${ink} ${className}`}
      aria-hidden="true"
    >
      <ClanGlyph emblem={emblem} />
    </span>
  );
}

/** Just the emblem's drawing (pickers) */
export function ClanGlyph({ emblem }: { emblem: string }) {
  return CLAN_SHAPES[emblem] ? (
    <svg className="babel-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <GlyphLayers shape={CLAN_SHAPES[emblem]} />
    </svg>
  ) : (
    <BabelGlyph id={emblem} />
  );
}
