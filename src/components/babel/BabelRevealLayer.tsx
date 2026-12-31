import { useEffect, useRef, useState } from "react";

import useBabelStore, { type BabelReveal } from "../../store/useBabelStore";
import BabelChestModal from "./BabelChestModal";
import BabelUpgradeModal from "./BabelUpgradeModal";
import BabelPickedModal from "./BabelPickedModal";
import BabelDealModal from "./BabelDealModal";
import BabelSlotsModal from "./BabelSlotsModal";
import BabelClimb from "./BabelClimb";
import { canSteer, sendBabelAction } from "../../modes/babel/room";

/**
 * Rooms: the chest opening, the card being improved, the card the vote
 * chose and the slot machine's reels, on every screen (the captain buys, everyone watches). It follows the run's `reveal`: a
 * new one opens its window; the one there when the screen arrived doesn't.
 * When the captain (or the host) closes it, it closes on every screen.
 * Solo runs show them from the shop / event themselves.
 */
export default function BabelRevealLayer({ relicOnly = false }: { relicOnly?: boolean }) {
  const store = useBabelStore((s) => s.reveal);
  // Alone: only the relic's hammer and the card chosen (the shop and the
  // event show their own)
  const reveal =
    relicOnly && !((store?.kind === "upgrade" && store.relic) || store?.kind === "pick")
      ? null
      : store;
  const seenRef = useRef(reveal?.n ?? 0);
  const [shown, setShown] = useState<BabelReveal | null>(null);
  // (whoever steers closed the hammer: here it ends first)
  const [closing, setClosing] = useState(false);
  const playing = useBabelStore((s) => s.phase === "floor" || s.phase === "starting");
  useEffect(() => {
    if (closing && playing) setShown(null);
  }, [closing, playing]);
  useEffect(() => {
    // (a new run starts over from none)
    if (!reveal && !relicOnly) seenRef.current = 0;
    if (!reveal) return;
    // Closed by whoever steers: gone here too (and never opened late)
    if (reveal.closed) {
      seenRef.current = reveal.n;
      if (reveal.kind === "upgrade") setClosing(true);
      else setShown((s) => (s?.n === reveal.n ? null : s));
      return;
    }
    if (reveal.n === seenRef.current) return;
    seenRef.current = reveal.n;
    setClosing(false);
    setShown(reveal);
  }, [reveal, relicOnly]);

  const close = () => {
    if (shown && !relicOnly && !closing && canSteer()) sendBabelAction({ type: "closeReveal", n: shown.n });
    setShown(null);
  };
  return (
    <>
      {/* (the climb to the next floor waits for the window to close) */}
      <BabelClimb hold={shown !== null} />
      <BabelChestModal
        result={shown?.kind === "chest" ? shown.card : undefined}
        resultKey={shown?.n}
        onClose={close}
      />
      <BabelUpgradeModal
        cardId={shown?.kind === "upgrade" ? shown.card : null}
        also={shown?.kind === "upgrade" ? shown.also : undefined}
        blessed={shown?.kind === "upgrade" && (shown.blessed || !!shown.also)}
        closing={closing}
        resultKey={shown?.n}
        onClose={close}
      />
      <BabelPickedModal
        cardId={shown?.kind === "pick" && !shown.pact ? shown.card : null}
        votes={shown?.kind === "pick" ? shown.votes : 0}
        voters={shown?.kind === "pick" ? shown.voters : 0}
        resultKey={shown?.n}
        onClose={close}
      />
      <BabelDealModal
        deal={shown?.kind === "pick" && shown.pact ? { advantage: shown.card, pact: shown.pact } : null}
        resultKey={shown?.n}
        onClose={close}
      />
      <BabelSlotsModal
        won={shown?.kind === "slots" ? shown.won : null}
        paid={shown?.kind === "slots" ? shown.paid : 0}
        resultKey={shown?.n}
        onClose={close}
      />
    </>
  );
}
