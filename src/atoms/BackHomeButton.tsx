import { useTranslation } from "react-i18next";

import { requestExit } from "../utils/leaveToHome";
import BackArrow from "./BackArrow";

interface BackHomeButtonProps {
  /** Placement variant (see .back-control--* in index.scss) */
  className?: string;
}

/**
 * Back to the start screen (icon only, like the sound button). Each screen
 * puts it where it fits. The confirmation (ExitConfirmModal) is shared with
 * the browser's back button.
 */
export default function BackHomeButton({ className = "" }: BackHomeButtonProps) {
  const { t } = useTranslation();

  return (
    <button
      type="button"
      className={`back-control btn btn--sta btn--xs ${className}`}
      onClick={() => requestExit()}
      aria-label={t("game.backHome")}
      title={t("game.backHome")}
      // Mobile: don't close the device keyboard just by touching it
      onMouseDown={(e) => e.preventDefault()}
    >
      <BackArrow />
    </button>
  );
}
