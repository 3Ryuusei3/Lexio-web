/**
 * The window that tells a rule of the game (a challenge, an era's rule): its
 * name with what goes over it, its example and what it does. On a phone, a
 * drawer (asked for by the user): only looked at, it has no button (dragged
 * down or tapped outside, it closes); with something to go on to, that one.
 * With several to look at (asked for by the user), arrows and dots at its
 * foot, a finger across it, or the arrow keys.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import useMobileLayout from "../hooks/useMobileLayout";
import Drawer from "./Drawer";
import Modal from "./Modal";
import SlideNav from "./SlideNav";
import useSwipe from "../hooks/useSwipe";

export interface RulePages {
  /** Each one's name */
  labels: string[];
  at: number;
  onGo: (i: number) => void;
}

export default function RuleWindow({
  name,
  over,
  onClose,
  onNext,
  nextLabel,
  pages,
  children,
}: {
  name: string;
  /** Over its name: a line, its chip */
  over?: ReactNode;
  onClose: () => void;
  /** Its button does this, instead of closing it (starting the level) */
  onNext?: () => void;
  nextLabel?: string;
  /** It is one of several (one: nothing) */
  pages?: RulePages;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const many = !!pages && pages.labels.length > 1;
  const go = (step: -1 | 1) => {
    if (pages && many) pages.onGo((pages.at + step + pages.labels.length) % pages.labels.length);
  };
  const goRef = useRef(go);
  goRef.current = go;
  const swipe = useSwipe(go);
  useEffect(() => {
    if (!many) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      // (not the screen's under it, that go back with them)
      e.preventDefault();
      e.stopImmediatePropagation();
      goRef.current(e.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [many]);
  const nav = many && pages && (
    <SlideNav
      slides={pages.labels.map((label) => ({ label }))}
      at={pages.at}
      onGo={pages.onGo}
      arrows={[t("arcade.newsPrev"), t("arcade.newsNext")]}
      className="welcome-modes__nav mechanic-card__nav"
    />
  );
  const content = (
    <div className="mechanic-card__page" {...(many ? swipe : {})}>
      {children}
    </div>
  );
  const button = (
    <button type="button" className="btn modal__primary" onClick={onNext ?? onClose} autoFocus>
      {nextLabel ?? t("common.understood")}
    </button>
  );
  if (isMobile)
    return (
      <Drawer
        className="mechanic-card"
        title={name}
        heading={
          <span className="mechanic-card__heading">
            {over}
            <span>{name}</span>
          </span>
        }
        onClose={onClose}
        foot={
          (many || onNext) && (
            <>
              {nav}
              {onNext && button}
            </>
          )
        }
      >
        {content}
      </Drawer>
    );
  return (
    <Modal className="mechanic-card" label={name} onClose={onClose}>
      {over}
      <h2 className="won">{name}</h2>
      {content}
      {nav}
      <div className="modal__footer">{button}</div>
    </Modal>
  );
}
