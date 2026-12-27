/** A party without a main screen: words and whose they are, as chips on the
 *  phone (ÚNICA, TELEPATÍA and FAROL, once they are out) */
import { PlayerTile } from "./parts";
import FitText from "../../atoms/FitText";
import type { FiestaPlayer } from "../../modes/fiesta/types";

export interface WhoseWord {
  key: string;
  word: string;
  /** Who wrote it (none: the game itself) */
  player?: FiestaPlayer;
  /** Instead of a player: what it is */
  note?: string;
  tone?: "good" | "mine" | "";
}

export default function Whose({ list }: { list: WhoseWord[] }) {
  return (
    <ul className={`fiesta-whose ${list.length > 6 ? "is-many" : ""}`}>
      {list.map((k) => (
        <li key={k.key} className={k.tone ? `is-${k.tone}` : undefined}>
          {k.player && <PlayerTile player={k.player} />}
          <span className="fiesta-whose__text">
            <b>
              <FitText>{k.word}</FitText>
            </b>
            <small>
              <FitText>{k.note ?? k.player?.name ?? ""}</FitText>
            </small>
          </span>
        </li>
      ))}
    </ul>
  );
}
