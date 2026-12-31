/** A carousel's controls: an arrow each side of its dots (the welcome's
 *  modes, a FIESTA game's rules). It goes round, unless it has `ends` */
import Chevron from "./Chevron";

interface Props {
  /** One dot each: its name, and a class of its own if it has a colour */
  slides: { label: string; className?: string }[];
  at: number;
  onGo: (i: number) => void;
  /** The arrows' names: [previous, next] */
  arrows: [string, string];
  className?: string;
  arrowClass?: string;
  /** No arrow back on the first one nor forward on the last (their place stays) */
  ends?: boolean;
}

export default function SlideNav({ slides, at, onGo, arrows, className = "welcome-modes__nav", arrowClass = "", ends = false }: Props) {
  const arrow = (step: -1 | 1) => (
    <button
      type="button"
      className={`btn btn--xs btn--ghost welcome-modes__arrow ${arrowClass}`}
      style={ends && !slides[at + step] ? { visibility: "hidden" } : undefined}
      onClick={() => onGo((at + step + slides.length) % slides.length)}
      aria-label={arrows[step < 0 ? 0 : 1]}
    >
      <Chevron back={step < 0} />
    </button>
  );
  return (
    <div className={className}>
      {arrow(-1)}
      <div className="welcome-modes__dots">
        {slides.map((s, i) => (
          <button
            key={i}
            type="button"
            className={`welcome-modes__dot ${s.className ?? ""} ${i === at ? "is-on" : ""}`}
            onClick={() => onGo(i)}
            aria-label={s.label}
            aria-current={i === at}
          />
        ))}
      </div>
      {arrow(1)}
    </div>
  );
}
