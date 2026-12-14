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
  const role = useGameStore((s) => s.role);
  return (
    <>
      {role === "host" ? <FiestaTv /> : <FiestaPhone />}
      {/* Its big moments, the same on the TV and the phones */}
      <FiestaSign />
    </>
  );
}
