interface Props {
  /** Pill on the top edge ("PRÓXIMO: PISO 5", "TUS CARTAS (4)") */
  label?: React.ReactNode;
  /** Colour of the pill (and the border, except yellow) */
  tone?: "yellow" | "orange" | "cyan" | "green" | "pink";
  className?: string;
  children: React.ReactNode;
}

/** Dark panel with its title as a pill on the top edge, like the lobby's */
export default function BabelPanel({
  label,
  tone = "yellow",
  className = "",
  children,
}: Props) {
  return (
    <section className={`babel-panel babel-panel--${tone} ${className}`}>
      {label && <h2 className="babel-panel__label">{label}</h2>}
      {children}
    </section>
  );
}
