/**
 * The small tile before each reason of a word's points (PointsWhy): every one
 * has its own (asked for by the user), as BABEL's cards do.
 */
import { CARD_BY_ID } from "../modes/babel/cards";
import useFloorGuard from "../modes/babel/useFloorGuard";
import BabelGlyph, { FamilyGlyph } from "./BabelGlyph";
import BossIcon from "./BossIcon";
import LexioX from "./LexioX";

/** The one of the floor that guarded those words, with its own face */
function GuardFace() {
  const { who, level } = useFloorGuard();
  return who ? <BossIcon bossId={who} level={level} /> : <BabelGlyph id="boss" />;
}

/** The reasons that aren't a card: the tile's look and what's drawn on it */
const OWN: Record<string, { look: string; sign: React.ReactNode }> = {
  letters: { look: "letters", sign: "A" },
  golden: { look: "gold", sign: <FamilyGlyph family="perfeccion" /> },
  goldHint: { look: "gold", sign: <BabelGlyph id="hint" /> },
  goldTile: { look: "gold", sign: "X" },
  // (the three steps in one, in a floor's window)
  lexio: { look: "lexio1", sign: <LexioX /> },
  lexio1: { look: "lexio1", sign: <LexioX /> },
  lexio2: { look: "lexio2", sign: <LexioX /> },
  lexio3: { look: "lexio3", sign: <LexioX /> },
  bossGuard: { look: "guard", sign: <GuardFace /> },
};

export default function ReasonSign({
  id,
  other = "item",
}: {
  id: string;
  /** The tile of what is neither a card nor one of these */
  other?: string;
}) {
  const own = OWN[id];
  return (
    <span
      className={`babel-score__tile babel-score__tile--${own?.look ?? CARD_BY_ID[id]?.kind ?? other}`}
      aria-hidden="true"
    >
      {own?.sign ?? <BabelGlyph id={id} />}
    </span>
  );
}
