/**
 * FIESTA by hand: every game of the list on a grid, to pick the next one.
 * The same on the main screen and on the phone with the remote: one marks a
 * game, everyone sees it, and «JUGAR» goes to its rules. The ones already
 * played say so (and how many times); playing them all once, they're locked.
 * Only their names: beside them (over them on a phone), the preview says how
 * the marked game is played, or on a computer the one the mouse is over.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import useFiestaStore from "../../store/useFiestaStore";
import { GAME_INFO } from "../../modes/fiesta/catalog";
import type { FiestaGameId } from "../../modes/fiesta/types";
import { sfx } from "../../utils/sfx";
import useSwipe from "../../hooks/useSwipe";
import SlideNav from "../../atoms/SlideNav";
import { explainArt } from "./explainArt";
import { explainSteps } from "./games";
import { StepNumber, gameColor, useExplainParams } from "./parts";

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
  // Only a real mouse: on a tablet a tap would leave it «over» the last one
  const [over, setOver] = useState<FiestaGameId | null>(null);
  if (!roulette) return null;
  const marked = tapped ?? hostMark;
  const shown = over ?? marked;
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
                onPointerEnter={(e) => e.pointerType === "mouse" && setOver(id)}
                onPointerLeave={() => setOver(null)}
                disabled={!on && !roulette.choices?.includes(id)}
                onClick={() => {
                  if (on) return;
                  setTapped(id);
                  onPick(id);
                }}
              >
                <b>{t(`fiesta.games.${id}.name`)}</b>
                {times > 0 && (
                  <span className="fiesta-grid__played" aria-label={t("fiesta.tv.played")}>
                    ✓{times > 1 && ` ×${times}`}
                  </span>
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
      <div className="fiesta-grid__all">
        {group("short")}
        {group("long")}
      </div>
      <GamePreview game={shown} />
    </div>
  );
}

/** How long each rule stays before the next one comes in */
const RULE_MS = 5000;

/** The game on its card: its rules as when it starts, picture and sentence,
 *  one box at a time. They pass by themselves until someone moves them */
function GamePreview({ game }: { game: FiestaGameId | null }) {
  const { t } = useTranslation();
  if (!game)
    return (
      <aside className="fiesta-preview is-empty">
        <p>{t("fiesta.tv.previewEmpty")}</p>
      </aside>
    );
  return (
    <aside className="fiesta-preview" style={{ "--gc": gameColor(game) } as React.CSSProperties}>
      <h3 className="fiesta-preview__name">{t(`fiesta.games.${game}.name`)}</h3>
      {/* (its key: each game starts at its first rule) */}
      <RulesCarousel key={game} game={game} />
    </aside>
  );
}

function RulesCarousel({ game }: { game: FiestaGameId }) {
  const { t } = useTranslation();
  const params = useExplainParams();
  const steps = explainSteps(game);
  const [at, setAt] = useState(0);
  const [byHand, setByHand] = useState(false);
  useEffect(() => {
    if (byHand) return;
    const id = window.setTimeout(() => setAt((i) => (i + 1) % steps), RULE_MS);
    return () => window.clearTimeout(id);
  }, [at, byHand, steps]);
  const show = (i: number) => {
    setByHand(true);
    setAt((i + steps) % steps);
  };
  // Phones: a swipe moves them too
  const swipe = useSwipe((step) => show(at + step));
  return (
    <>
      <div className="fiesta-preview__slide" {...swipe}>
        <section key={at} className="fiesta-step fiesta-preview__step">
          <div className="fiesta-step__art">{explainArt(game)[at]}</div>
          <p>
            <StepNumber n={at + 1} />
            {/* (no round yet: a rule with its goal has a text without it) */}
            <span>{t([`fiesta.games.${game}.explain.${at + 1}_open`, `fiesta.games.${game}.explain.${at + 1}`], params)}</span>
          </p>
        </section>
      </div>
      <SlideNav
        className="fiesta-preview__nav"
        arrowClass="fiesta-preview__arrow"
        slides={Array.from({ length: steps }, (_, i) => ({ label: String(i + 1) }))}
        at={at}
        onGo={show}
        arrows={[t("fiesta.tv.prevRule"), t("fiesta.tv.nextRule")]}
      />
    </>
  );
}
