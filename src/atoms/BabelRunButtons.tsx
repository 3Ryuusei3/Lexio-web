import BabelCardsButton from "./BabelCardsButton";
import BabelTowerButton from "./BabelTowerButton";

/** Phones, the end of the bottom bar on every screen between floors: your
 *  cards and the tower */
export default function BabelRunButtons() {
  return (
    <span className="babel-run-btns">
      <BabelCardsButton />
      <BabelTowerButton />
    </span>
  );
}
