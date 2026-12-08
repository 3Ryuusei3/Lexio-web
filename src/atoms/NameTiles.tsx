import { useTranslation } from "react-i18next";

import { getLanguageConstants } from "../constant";

/**
 * A player's name as the board's tiles, each with its points (an empty
 * board while there's none). `worth`: the room of a line under it (kept
 * empty).
 * The tiles pop in as the name is typed.
 */
export default function NameTiles({
  name,
  empty = 5,
  worth = false,
  size = "md",
  language,
}: {
  name: string;
  empty?: number;
  worth?: boolean;
  size?: "sm" | "md";
  /** Whose points (the interface's unless said) */
  language?: string;
}) {
  const { i18n } = useTranslation();
  const values = getLanguageConstants(language ?? i18n.language).POINTS_PER_LETTER as Record<string, number>;
  const letters = name.split("");

  return (
    <div className={`name-tiles name-tiles--${size}`}>
      <div className="name-tiles__board" aria-hidden="true">
        {(letters.length ? letters : Array.from({ length: empty }, () => "")).map((l, i) => (
          <span key={i} className={`selectedLetter name-tiles__tile ${l ? "" : "is-empty"}`}>
            {l}
            {l && values[l.toLowerCase()] !== undefined && (
              <span className="letterPoints">{values[l.toLowerCase()]}</span>
            )}
          </span>
        ))}
      </div>
      {worth && (
        <p className="name-tiles__worth" aria-hidden="true">
          {"\u00a0"}
        </p>
      )}
    </div>
  );
}
