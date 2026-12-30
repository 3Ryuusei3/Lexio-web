/** The window that tells where some points come from (a floor's, a run's, a
 *  word's): the title, its lines and a cross; on a phone, a drawer */
import type { ReactNode } from "react";

import useMobileLayout from "../hooks/useMobileLayout";
import Drawer from "./Drawer";
import Modal from "./Modal";

export default function PointsWindow({
  title,
  className = "",
  onClose,
  children,
}: {
  title: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const isMobile = useMobileLayout();
  if (isMobile)
    return (
      <Drawer className={`babel-floor-detail ${className}`} title={title} onClose={onClose}>
        {children}
      </Drawer>
    );
  return (
    <Modal className={`babel-cards-modal babel-floor-detail ${className}`} label={title} onClose={onClose}>
      <h2 className="highlight">{title}</h2>
      <div className="babel-cards-modal__body">{children}</div>
    </Modal>
  );
}
