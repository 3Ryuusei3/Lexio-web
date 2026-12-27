/**
 * A run's welcome (INFINITO, BABEL), before its first level / floor: the
 * mode's tile, a big title and what the mode is, then its sections (what
 * the era brings, the boss…) and the first level in one row of facts.
 * Solo and in rooms (there the host starts and the phones wait).
 */
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { MODE_SYMBOL } from "../atoms/modeSymbols";
import DifficultyTag from "../atoms/DifficultyTag";
import useMobileLayout from "../hooks/useMobileLayout";
import useGameStore from "../store/useGameStore";
import UserBadge from "../atoms/UserBadge";
import { leaveToHome } from "../utils/leaveToHome";

export function ModeWelcome({
  mode,
  title,
  sub,
  children,
}: {
  mode: "arcade" | "babel";
  title: string;
  sub: string;
  children: ReactNode;
}) {
  const difficulty = useGameStore((s) => s.gameDifficulty);
  const welcome = (
    <div className={`mode-welcome mode-welcome--${mode}`}>
      <div className="mode-welcome__hero">
        <span className="mode-welcome__tile" aria-hidden="true">
          {MODE_SYMBOL[mode]}
        </span>
        <h2 className="mode-welcome__title">{title}</h2>
        <span className="mode-welcome__difficulty">
          <DifficultyTag gameDifficulty={difficulty} />
        </span>
        <p className="mode-welcome__sub">{sub}</p>
      </div>
      {children}
    </div>
  );
  return welcome;
}

/** Desktop: two boxes, as wide and tall as a mode's menu: the welcome
 *  (with its button) and, on the right, what comes (the era or the boss,
 *  and the first level / floor). Phones: just the welcome, all in it. */
export function WelcomePair({
  mode,
  side,
  children,
}: {
  mode: "arcade" | "babel";
  side: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const navigate = useNavigate();
  const inRoom = useGameStore((s) => s.players === "multi");
  if (isMobile) return <>{children}</>;
  return (
    <div className="mode-welcome-pair">
      {/* The header as on the mode's menu: the player's button (solo: back
          home to "Mi usuario"; nothing has been played yet) */}
      <UserBadge
        inert={inRoom}
        onClick={() => {
          leaveToHome(navigate);
          useGameStore.getState().setUserOpen(true);
        }}
      />
      {/* Solo: back to the mode's menu, as the menu's own arrow (nothing has
          been played yet). Rooms: none, the room goes on. */}
      {!inRoom && (
        <button
          type="button"
          className="btn btn--xs btn--ghost mode-welcome-pair__back"
          onClick={() => leaveToHome(navigate)}
          aria-label={t("game.exit")}
          title={t("game.exit")}
        >
          <span aria-hidden="true">‹</span>
        </button>
      )}
      {children}
      <div className="game__container mode-welcome-pair__side">
        <div className={`mode-welcome mode-welcome--${mode} mode-welcome--side`}>{side}</div>
      </div>
    </div>
  );
}

/** The welcome's start button (or the room's wait), as wide as the box */
export function WelcomeActions({ children }: { children: ReactNode }) {
  return <div className="mode-welcome-actions">{children}</div>;
}

export function WelcomeSection({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`mode-welcome__section ${className}`}>
      <h3 className="mode-welcome__label">{label}</h3>
      {children}
    </section>
  );
}

/** Big cards side by side: a tile (a mark or a face) or, on top and big, a
 *  drawing; a name and a line */
export function WelcomeCards({
  cards,
}: {
  cards: { key: string; tone: "good" | "bad"; tile?: ReactNode; art?: ReactNode; name: string; desc: string }[];
}) {
  return (
    <ul className="mode-welcome__rules">
      {cards.map((c, i) => (
        <li
          key={c.key}
          className={`mode-welcome__rule is-${c.tone} ${c.art ? "has-art" : ""}`}
          style={{ "--i": i } as React.CSSProperties}
        >
          {c.art ?? (
            <span className="mode-welcome__rule-tile" aria-hidden="true">
              {c.tile}
            </span>
          )}
          <span className="mode-welcome__rule-text">
            <b>
              {c.art && <i aria-hidden="true">{c.tone === "good" ? "▲" : "▼"}</i>} {c.name}
            </b>
            <small>{c.desc}</small>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function WelcomeFacts({
  facts,
}: {
  facts: { key: string; label: string; value: ReactNode }[];
}) {
  return (
    <dl className="mode-welcome__facts">
      {facts.map((f) => (
        <div key={f.key} className={`mode-welcome__fact is-${f.key}`}>
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}
