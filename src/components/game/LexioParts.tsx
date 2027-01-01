/** What MODO LEXIO puts on the board (the host's and the players'): its bar
 *  in the field, its sign, and TERMINAR */
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import ScreenSign from "../../atoms/ScreenSign";
import type { ArcadeRoundState } from "../../hooks/useArcadeRound";
import useLitTier from "../../hooks/useLitTier";
import { fmtMultiplier, lexioSignMs, QUICK_MS } from "../../modes/arcade/lexio";
import { useClimbArmed } from "../../modes/babel/climbConfirm";
import { lexioArrives, lexioStops } from "../../utils/lexioFx";
import LexioBar from "./LexioBar";

/**
 * INFINITO and BABEL: the field with the LEXIO bar inside, under what is
 * written (`marks`: BABEL's little signs, on the left of its top edge; the
 * right has the bar's ×2 and ×3).
 */
export function LexioField({
  round,
  marks,
  children,
}: {
  round: ArcadeRoundState;
  marks?: React.ReactNode;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const tier = useLitTier(round.mode);
  const before = useRef(tier);
  useEffect(() => {
    if (tier > before.current) lexioArrives(ref.current, tier >= 2);
    before.current = tier;
  }, [tier]);
  const since = round.mode?.since;
  const big = !!round.mode?.sign;
  const sinceBefore = useRef(since);
  useEffect(() => {
    if (since !== undefined && since !== sinceBefore.current) lexioStops(ref.current, lexioSignMs(big));
    sinceBefore.current = since;
  }, [since, big]);
  return (
    <div ref={ref} className="lexio-field" data-combo={round.mode?.super && !round.combo?.keeps ? undefined : (round.combo?.ms ?? QUICK_MS)}>
      <LexioBar fill={round.fill} mark={round.mark} steps={round.steps} tier={tier} />
      {children}
      {marks}
      {/* The era's rules win or lose seconds (golden words, CRISTAL) */}
      {round.clockFx && (
        <span
          key={round.clockFx.id}
          className={`lexio-field__clock ${round.clockFx.seconds > 0 ? "is-gain" : "is-loss"}`}
          aria-hidden="true"
        >
          {round.clockFx.seconds > 0 ? "+" : "−"}
          {Math.abs(round.clockFx.seconds)} s
        </span>
      )}
    </div>
  );
}

/** MODO LEXIO and SÚPER LEXIO come in: their sign crosses the screen, with the
 *  clock stopped (GameScreen; BABEL, pauseClock). MODO's is quicker and
 *  darkens nothing */
export function LexioSign({ round }: { round: ArcadeRoundState }) {
  const { t, i18n } = useTranslation();
  // (already on as the board came up: it was seen before)
  const first = useRef(round.mode?.since);
  const { mode } = round;
  if (!mode || mode.since === undefined || mode.since === first.current) return null;
  return (
    <ScreenSign
      key={mode.since}
      tone={mode.sign ? "super" : "step"}
      text={t(mode.sign ? "arcade.superSign" : "arcade.lexioSign")}
      small={`×${fmtMultiplier(mode.multiplier, i18n.language)}`}
      // (SÚPER LEXIO has its own stinger)
      sound={!mode.sign}
    />
  );
}

/** INFINITO arcade: ends the round once the goal is reached (two taps) */
export function ArcadeFinishButton({ onFinish }: { onFinish: () => void }) {
  const { t } = useTranslation();
  const armed = useClimbArmed();
  return (
    <button
      type="button"
      className={`btn babel-climb-btn babel-climb-btn--input arcade-finish-btn ${armed ? "is-armed" : ""}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onFinish}
    >
      {armed ? t("arcade.finishAgain") : t("arcade.finish")}
    </button>
  );
}
