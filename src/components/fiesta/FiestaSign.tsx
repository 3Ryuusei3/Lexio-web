import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import ScreenSign from "../../atoms/ScreenSign";
import useFiestaStore from "../../store/useFiestaStore";
import { LAST_GAME } from "../../modes/fiesta/scoring";
import { GAMES } from "../../modes/fiesta/registry";
import { boardComplete } from "../../modes/fiesta/hints";
import { SCREEN_SIGN_MS } from "../../constant";

type Sign = { id: number; tone: "super" | "lose" | "perfect" | "lexio"; text: string; small?: string; quiet?: boolean };

/**
 * FIESTA's big moments, on the TV and on the phones (each from its own copy
 * of the party, when it sees it): a twist (¡GIRO!) and the last game, as
 * its rules come in (nothing runs then); a board found whole (¡TABLERO
 * COMPLETO!), ¡BOOM! and a long game the group made (¡RETO SUPERADO!), with
 * its result; ¡AL PODIO!. Never in the trial party nor in a practice round.
 */
export default function FiestaSign() {
  const { t } = useTranslation();
  const [sign, setSign] = useState<Sign | null>(null);
  const prev = useRef({ phase: useFiestaStore.getState().phase, index: useFiestaStore.getState().index });

  useEffect(
    () =>
      useFiestaStore.subscribe((s) => {
        const was = prev.current;
        prev.current = { phase: s.phase, index: s.index };
        if (s.phase === was.phase && s.index === was.index) return;
        if (s.trial || s.practice) return;
        let next: Omit<Sign, "id"> | null = null;
        if (s.phase === "explain") {
          const last = s.index >= s.plan.length - 1;
          if (s.mod) {
            next = { tone: "super", text: t("fiesta.sign.twist"), small: t(`fiesta.mod.${s.mod}.name`) };
          } else if (last) {
            next = {
              tone: "super",
              text: t("fiesta.sign.lastGame"),
              small: s.team === "todos" ? t("fiesta.tv.double", { n: LAST_GAME }) : undefined,
            };
          }
        } else if (s.phase === "result" && s.result && s.roundNo >= s.rounds) {
          if (boardComplete(s.round, s.play.x)) {
            // (every word found: the green one, as a perfect level's; the
            // fanfare is its sound, see useFiestaSounds)
            next = { tone: "perfect", text: t("fiesta.sign.board"), quiet: true };
          } else if (s.result.revealKey === "fiesta.reveal.boom") {
            next = { tone: "lose", text: t("fiesta.sign.boom") };
          } else if (s.game && GAMES[s.game].kind === "long" && s.result.team === "juntos" && s.result.teamOk) {
            next = { tone: "perfect", text: t("fiesta.sign.teamDone") };
          }
        } else if (s.phase === "podium") {
          next = { tone: "lexio", text: t("fiesta.sign.podium") };
        }
        if (next) setSign({ ...next, id: Date.now() });
      }),
    [t],
  );

  useEffect(() => {
    if (!sign) return;
    const id = setTimeout(() => setSign(null), SCREEN_SIGN_MS);
    return () => clearTimeout(id);
  }, [sign]);

  if (!sign) return null;
  return <ScreenSign key={sign.id} tone={sign.tone} text={sign.text} small={sign.small} sound={!sign.quiet} />;
}
