/**
 * FIESTA by hand: every game of the list on a grid, to pick the next one.
 * The same on the main screen and on the phone with the remote: one marks a
 * game, everyone sees it, and «JUGAR» goes to its rules. The ones already
 * played say so (and how many times); playing them all once, they're locked.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import useFiestaStore from "../../store/useFiestaStore";
import { GAME_INFO } from "../../modes/fiesta/catalog";
import type { FiestaGameId } from "../../modes/fiesta/types";
import { sfx } from "../../utils/sfx";
import { gameColor } from "./parts";

export default function FiestaGrid({ onPick, sound = false }: { onPick: (game: FiestaGameId) => void; sound?: boolean }) {
  const { t } = useTranslation();
  const roulette = useFiestaStore((s) => s.roulette);
  const phones = useFiestaStore((s) => s.phones);
  const history = useFiestaStore((s) => s.history);
  // The phone marks it at once, before the main screen answers
  const [tapped, setTapped] = useState<FiestaGameId | null>(null);
  const hostMark = roulette?.stopped ? roulette.pick : null;
  useEffect(() => setTapped(null), [hostMark]);
  const firstRef = useRef(true);
  useEffect(() => {
    // (not when it comes up with one marked already)
    if (sound && hostMark && !firstRef.current) sfx("rouletteStop");
    firstRef.current = false;
  }, [hostMark, sound]);
  if (!roulette) return null;
  const marked = tapped ?? hostMark;
  const group = (kind: "short" | "long") => {
    const ids = roulette.options.filter((id) => GAME_INFO[id].kind === kind);
    if (!ids.length) return null;
    return (
      <section className={`fiesta-grid__group fiesta-grid__group--${kind}`}>
        <h3 className="fiesta-grid__kind">{t(`fiesta.room.picker.${kind}s`, phones ? { context: "phones" } : {})}</h3>
        <div className="fiesta-grid__games">
          {ids.map((id) => {
            const times = history.filter((h) => h.game === id).length;
            const on = marked === id;
            return (
              <button
                key={id}
                type="button"
                className={`fiesta-grid__game ${on ? "is-on" : ""} ${times ? "is-played" : ""}`}
                style={{ "--gc": gameColor(id) } as React.CSSProperties}
                aria-pressed={on}
                disabled={!on && !roulette.choices?.includes(id)}
                onClick={() => {
                  if (on) return;
                  setTapped(id);
                  onPick(id);
                }}
              >
                <b>{t(`fiesta.games.${id}.name`)}</b>
                {times > 0 ? (
                  <span className="fiesta-grid__played">
                    ✓ {t("fiesta.tv.played")}
                    {times > 1 && ` ×${times}`}
                  </span>
                ) : (
                  <small>{t(`fiesta.games.${id}.hint`)}</small>
                )}
              </button>
            );
          })}
        </div>
      </section>
    );
  };
  return (
    <div className="fiesta-grid">
      {group("short")}
      {group("long")}
    </div>
  );
}
