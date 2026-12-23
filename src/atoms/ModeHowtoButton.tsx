/**
 * The mode's symbol in a lobby's header, next to back: opens how that mode
 * is played (the same walkthrough as the menu's «CÓMO JUGAR A …»).
 */
import { Suspense, useState } from "react";
import { useTranslation } from "react-i18next";

import { ModeOnboarding } from "../lazyScreens";
import { useActiveMode } from "../modes";
import { isHowtoMode } from "../utils/howtoSeen";
import { MODE_SYMBOL } from "./modeSymbols";

export default function ModeHowtoButton() {
  const { t } = useTranslation();
  const mode = useActiveMode().id;
  const [open, setOpen] = useState(false);
  const [ever, setEver] = useState(false);
  if (!isHowtoMode(mode) || !MODE_SYMBOL[mode]) return null;
  const label = t(`gameStart.howToPlayIn.${mode}`);
  return (
    <>
      <button
        type="button"
        className={`back-control back-control--corner btn btn--xs mode-howto-btn mode-howto-btn--${mode}`}
        onClick={() => {
          setEver(true);
          setOpen(true);
        }}
        aria-label={label}
        title={label}
        onMouseDown={(e) => e.preventDefault()}
      >
        {MODE_SYMBOL[mode]}
      </button>
      {ever && (
        <Suspense fallback={null}>
          <ModeOnboarding mode={mode} isOpen={open} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
