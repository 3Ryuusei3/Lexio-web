import BossIcon from "./BossIcon";
import type { BatState } from "../modes/babel/useBabelFloor";

const WING = "M112 40C92 16 54 4 6 12C20 28 22 46 14 66Q36 52 52 70Q68 56 80 74Q94 62 112 74Z";

/**
 * El Murciélago in the fight: it flies in to the board's corner (the letters
 * are about to turn), crosses over them as they turn, hangs from the other
 * corner while they are upside down and flies away when they come back.
 */
export default function BabelBat({ stage, level }: { stage: BatState["stage"]; level: number }) {
  return (
    <span className={`babel-bat is-${stage}`} key={stage} aria-hidden="true">
      <span className="babel-bat__body">
        <svg className="babel-bat__wings" viewBox="0 0 224 84">
          <path d={WING} />
          <path d={WING} transform="translate(224 0) scale(-1 1)" />
        </svg>
        <BossIcon bossId="bat" level={level} />
      </span>
    </span>
  );
}
