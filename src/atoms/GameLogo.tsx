import logo from "../assets/lexio-logo.svg";

interface GameLogoProps {
  /** Logo width (in px at the 16px base) when the large variant is shown. */
  width?: number;
  large?: boolean;
  /** Line under the logo (start screen) */
  tagline?: string;
  /** Desktop home: small, in the top bar (the tagline only in the intro) */
  docked?: boolean;
  /** Phones' home: on the left of its row (the bottom menu has the player) */
  aside?: boolean;
  /** The home's intro: big in the middle, then it moves to the top bar */
  intro?: boolean;
}

/**
 * LEXIO wordmark (logo 1·6 B: cream letters, loose tilted yellow X). An SVG
 * with the letters as shapes, so it looks the same everywhere.
 */
export default function GameLogo({
  width = 230,
  large = false,
  tagline,
  docked = false,
  aside = false,
  intro = false,
}: GameLogoProps) {
  // rem so the logo follows the fluid root font-size like everything else
  const widthRem = (large ? width : 110) / 16;
  return (
    <div
      className={`logo-container ${tagline ? "logo-container--hero" : ""} ${
        docked ? "logo-container--docked" : ""
      } ${aside ? "logo-container--aside" : ""} ${intro ? "is-intro" : ""}`}
    >
      <h1 className="logo-heading">
        <img
          src={logo}
          alt="LEXIO"
          className="logo lexio-logo"
          // (docked: its size comes from the CSS, which animates it)
          style={docked ? undefined : { width: `${widthRem}rem` }}
        />
      </h1>
      {tagline && <p className="logo-tagline">{tagline}</p>}
    </div>
  );
}
