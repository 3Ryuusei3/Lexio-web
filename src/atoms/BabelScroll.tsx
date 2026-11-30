import type { ReactNode } from "react";

import useMobileLayout from "../hooks/useMobileLayout";

/**
 * Phones: the box's content scrolls inside the box (between the logo row and
 * the button bar at the bottom), so the page itself never scrolls. The
 * ribbon and the corner buttons stay outside, on the box's edge.
 * Desktop: nothing (the children go straight into the box).
 */
export default function BabelScroll({ children }: { children: ReactNode }) {
  const isMobile = useMobileLayout();
  return isMobile ? (
    <div className="babel-scroll">{children}</div>
  ) : (
    <>{children}</>
  );
}
