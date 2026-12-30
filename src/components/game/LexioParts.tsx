/** What MODO LEXIO puts on the board (the host's and the players'): its bar
 *  in the field, its ribbon, and TERMINAR */
import { useState } from "react";
import { useTranslation } from "react-i18next";

import ScreenSign from "../../atoms/ScreenSign";
import type { ArcadeRoundState } from "../../hooks/useArcadeRound";
import useSecondTicks from "../../hooks/useSecondTicks";
import { fmtMultiplier } from "../../modes/arcade/lexio";
import { useClimbArmed } from "../../modes/babel/climbConfirm";

/**
 * INFINITO arcade: the LEXIO bar inside the field (it fills from the left
 * with the favicon's yellow stripes), the combo on its right; in MODO LEXIO
 * the whole field in yellow, with the multiplier and the seconds left.
 */
export function LexioField({ round, children }: { round: ArcadeRoundState; children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const hyper = round.mode?.tier === 3;
  const x = round.mode ? fmtMultiplier(round.mode.multiplier, i18n.language) : "";
  // Only the pill's seconds change
  const now = useSecondTicks(round.mode?.until);
  const left = round.mode ? Math.max(0, Math.ceil((round.mode.until - now) / 1000)) : 0;
  const pill = round.mode
    ? round.mode.super
      ? t(hyper ? "arcade.hyperPill" : "arcade.superPill", { x, s: left })
      : `×${x} · ${left} s`
    : round.combo >= 2
      ? t("arcade.combo", { n: round.combo })
      : null;
  return (
    <div
      className={`lexio-field ${round.mode ? "is-on" : ""} ${round.mode?.super ? "is-super" : ""} ${hyper ? "is-hyper" : ""}`}
      style={
        {
          "--fill": `${Math.round(round.fill * 100)}%`,
          "--super": `${Math.round(round.superFill * 100)}%`,
        } as React.CSSProperties
      }
    >
      {/* MODO LEXIO: its yellow, under the see-through field; it fills in
          orange with the charge towards the next step (the whole field, as
          the LEXIO bar: along its bottom it looked like a scrollbar) */}
      {round.mode && (
        <span className="lexio-field__run" aria-hidden="true">
          {round.superFill < 1 && <span className="lexio-field__super" />}
        </span>
      )}
      {children}
      {pill && <span className="lexio-field__pill">{pill}</span>}
      {/* A word in MODO LEXIO / SÚPER LEXIO: its second, over the pill */}
      {round.mode && !!round.mode.ext && (
        <span
          key={`gain-${round.mode.ext}`}
          className={`lexio-field__gain ${round.mode.super ? "is-super" : ""}`}
          aria-hidden="true"
        >
          {t(round.mode.super ? "arcade.superGain" : "arcade.lexioGain")}
        </span>
      )}
      {/* The era's rules win or lose seconds (LARGUITAS, CRISTAL) */}
      {round.clockFx && (
        <span
          key={round.clockFx.id}
          className={`lexio-field__clock ${round.clockFx.seconds > 0 ? "is-gain" : "is-loss"}`}
          aria-hidden="true"
        >
          {round.clockFx.seconds > 0 ? "+" : "−"}
          {Math.abs(round.clockFx.seconds)} S
        </span>
      )}
    </div>
  );
}

/** MODO LEXIO / SÚPER LEXIO: the ribbon over the board (it shoots in each
 *  time the mode starts), and each step's big sign */
export function LexioRibbon({ round }: { round: ArcadeRoundState }) {
  const { t, i18n } = useTranslation();
  // (coming down a step starts it again too: no sign then)
  const { since, tier = 1 } = round.mode ?? { tier: 0 };
  const [step, setStep] = useState({ since, tier, down: false });
  if (step.since !== since || step.tier !== tier) setStep({ since, tier, down: tier < step.tier });
  if (!round.mode) return null;
  const hyper = round.mode.tier === 3;
  const x = fmtMultiplier(round.mode.multiplier, i18n.language);
  return (
    <>
      <span
        key={round.mode.since ?? (round.mode.super ? "super" : "lexio")}
        className={`lexio-ribbon ${round.mode.super ? "lexio-ribbon--super" : ""} ${hyper ? "lexio-ribbon--hyper" : ""}`}
        role="status"
      >
        {round.mode.super
          ? t(hyper ? "arcade.hyperMode" : "arcade.superMode", { x })
          : t("arcade.lexioMode", { x })}
      </span>
      {/* MODO LEXIO comes in, or SÚPER LEXIO once more: a quicker sign over
          the board, that darkens nothing (the clock stops too, see
          GameScreen; with only the ribbon, yellow on the frame's yellow, nobody noticed: the
          user) */}
      {round.mode.since !== undefined && !round.mode.sign && !step.down && (
        <ScreenSign
          key={`sign-${round.mode.since}`}
          tone="step"
          text={t(hyper ? "arcade.hyperSign" : round.mode.super ? "arcade.superSign" : "arcade.lexioSign")}
          small={`×${x}`}
        />
      )}
      {/* SÚPER LEXIO comes in: its sign crosses the screen, fast in from
          one side, still a moment, out the other (the clock stops
          meanwhile, see GameScreen) */}
      {round.mode.since !== undefined && round.mode.sign && (
        <ScreenSign
          // (not the ribbon's key: two siblings with the same one, and the
          // ribbon stayed on screen after the mode)
          key={`sign-${round.mode.since}`}
          tone={hyper ? "hyper" : "super"}
          text={t(hyper ? "arcade.hyperSign" : "arcade.superSign")}
          small={`×${x}`}
          // (it has its own stinger)
          sound={false}
        />
      )}
    </>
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
