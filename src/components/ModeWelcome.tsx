/**
 * A run's welcome (INFINITO, BABEL), before its first level / floor: a
 * screen like the ones between rounds, with INFINITO's map or BABEL's tower,
 * and in it the mode's title, what it is, what comes first (the era, the
 * boss) and the first level / floor in one row of facts. Solo and in rooms
 * (there the host starts and the phones wait).
 */
import type { ReactNode } from "react";

import DifficultyTag from "../atoms/DifficultyTag";
import useGameStore from "../store/useGameStore";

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
  return (
    <div className={`mode-welcome mode-welcome--${mode}`}>
      <div className="mode-welcome__hero">
        <h2 className="mode-welcome__title">{title}</h2>
        <span className="mode-welcome__difficulty">
          <DifficultyTag gameDifficulty={difficulty} />
        </span>
        <p className="mode-welcome__sub">{sub}</p>
      </div>
      <div className="mode-welcome__body">{children}</div>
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
  cards: { key: string; tone: "good" | "bad" | "elite" | "first"; tile?: ReactNode; art?: ReactNode; name: string; desc: string; note?: string }[];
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
            {c.note && <em>{c.note}</em>}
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
