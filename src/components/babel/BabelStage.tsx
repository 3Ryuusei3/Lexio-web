/**
 * BABEL's moments: the card chosen, the blacksmith's hammer, a chest, the slot
 * machine, the devil's deal… On a phone, a drawer at the foot of the screen,
 * as every window there; on a computer, no box at all: a scene over the whole
 * screen, with the sky of the run's boss and what it is about, big (both asked
 * for by the user: the small windows looked poor).
 */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import BabelSky from "../../atoms/BabelSky";
import Drawer from "../../atoms/Drawer";
import Modal from "../../atoms/Modal";
import useMobileLayout from "../../hooks/useMobileLayout";

export type StageTone = "gold" | "advantage" | "pact" | "strategy" | "green";

export default function BabelStage({
  label,
  title,
  tone = "gold",
  className = "",
  onClose,
  onSkip,
  actions,
  next,
  children,
}: {
  /** What it is, for screen readers */
  label: string;
  title: ReactNode;
  /** The colour of its ribbon (computers) */
  tone?: StageTone;
  className?: string;
  /** Without it, for now it can't be closed (the hammer still at work) */
  onClose?: () => void;
  /** A tap anywhere before its end: it goes straight there */
  onSkip?: () => void;
  /** Its buttons; without them, on a computer, CONTINUAR (a drawer closes
   *  with its handle) */
  actions?: ReactNode;
  /** What that button says, if not CONTINUAR */
  next?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  if (isMobile)
    return (
      <Drawer className={`babel-moment ${className}`} title={label} heading={title} onClose={onClose} foot={actions}>
        <div className="babel-moment__body" onClick={onSkip}>
          {children}
        </div>
      </Drawer>
    );
  return (
    <Modal
      boxClass="babel-stage"
      backdropClassName="modal--stage"
      className={className}
      label={label}
      onClose={onClose ?? onSkip}
      closeButton={false}
      onBoxClick={onSkip}
    >
      <span className="babel-stage__sky" aria-hidden="true">
        <BabelSky />
      </span>
      <h2 className={`babel-stage__title is-${tone}`}>{title}</h2>
      <div className="babel-stage__body">{children}</div>
      <div className="babel-stage__foot">
        {actions ??
          (onClose && (
            <button type="button" className="btn btn--babel" autoFocus onClick={onClose}>
              {next ?? t("babel.stage.continue")}
            </button>
          ))}
      </div>
    </Modal>
  );
}
