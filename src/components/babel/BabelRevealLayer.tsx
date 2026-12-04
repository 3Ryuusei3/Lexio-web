import { useEffect, useRef, useState } from "react";

import useBabelStore, { type BabelReveal } from "../../store/useBabelStore";
import BabelChestModal from "./BabelChestModal";
import BabelUpgradeModal from "./BabelUpgradeModal";

/**
 * Rooms: the chest opening and the card being improved, on every screen
 * (the captain buys, everyone watches). It follows the run's `reveal`: a
 * new one opens its window; the one there when the screen arrived doesn't.
 * Solo runs show them from the shop / event themselves.
 */
export default function BabelRevealLayer() {
  const reveal = useBabelStore((s) => s.reveal);
  const seenRef = useRef(reveal?.n ?? 0);
  const [shown, setShown] = useState<BabelReveal | null>(null);
  useEffect(() => {
    // (a new run starts over from none)
    if (!reveal) seenRef.current = 0;
    if (!reveal || reveal.n === seenRef.current) return;
    seenRef.current = reveal.n;
    setShown(reveal);
  }, [reveal]);

  const close = () => setShown(null);
  return (
    <>
      <BabelChestModal
        result={shown?.kind === "chest" ? shown.card : undefined}
        resultKey={shown?.n}
        onClose={close}
      />
      <BabelUpgradeModal
        cardId={shown?.kind === "upgrade" ? shown.card : null}
        resultKey={shown?.n}
        onClose={close}
      />
    </>
  );
}
