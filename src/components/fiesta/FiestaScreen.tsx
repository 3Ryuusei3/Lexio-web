/**
 * FIESTA's screen in a room: the main screen (host) shows the party, each
 * phone shows its player's part. Replaces the game, lobby and end screens
 * of the room (see GamePage).
 */
import useGameStore from "../../store/useGameStore";
import FiestaTv from "./FiestaTv";
import FiestaPhone from "./FiestaPhone";
import FiestaSign from "./FiestaSign";

export default function FiestaScreen() {
  // (without a main screen the host plays on its phone too)
  const tv = useGameStore((s) => s.role === "host" && !s.hostPlays);
  return (
    <>
      {tv ? <FiestaTv /> : <FiestaPhone />}
      {/* Its big moments, the same on the TV and the phones */}
      <FiestaSign />
    </>
  );
}
