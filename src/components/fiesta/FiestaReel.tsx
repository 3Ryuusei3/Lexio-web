import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { FiestaGameId } from "../../modes/fiesta/types";
import { sfx } from "../../utils/sfx";
import { gameColor } from "./parts";

/** Height of a name on the reel (rem) */
const REEL_ITEM = 4.25;
// Fast at first (a name every 45 ms), then 3 s slowing down to the pick
const REEL_SPIN_MS = 45;
const REEL_STOP_MS = 3000;

/**
 * The slot machine: names go round fast; when it's stopped, it slows down
 * name by name until the one picked sits in the middle.
 */
export function Reel({
  options,
  pick,
  stopped,
}: {
  options: FiestaGameId[];
  pick: FiestaGameId;
  stopped: boolean;
}) {
  const { t } = useTranslation();
  const n = options.length;
  // Enough copies for a long spin and the slow end
  const copies = 14;
  const items = useMemo(() => Array.from({ length: n * copies }, (_, i) => options[i % n]), [options, n]);
  const [pos, setPos] = useState(0);
  const [settled, setSettled] = useState(false);
  const startRef = useRef(Date.now());
  const posRef = useRef(0);
  // The options come anew with every sync: compare them by content
  const key = options.join(",");
  const pickAt = options.indexOf(pick);
  useEffect(() => {
    let raf = 0;
    const move = (p: number) => {
      posRef.current = p;
      setPos(p);
    };
    if (!stopped) {
      setSettled(false);
      const tick = () => {
        // Constant speed, round and round (first copies only)
        move(((Date.now() - startRef.current) / REEL_SPIN_MS) % (n * 4));
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }
    // Stopped: slow down to the pick, a couple of turns ahead
    const from = posRef.current;
    // About a turn ahead: the ease-out starts as fast as the spin went
    let target = Math.floor(from) + n + 6;
    target += (pickAt - (target % n) + n) % n;
    const t0 = Date.now();
    const tick = () => {
      const k = Math.min(1, (Date.now() - t0) / REEL_STOP_MS);
      // Ease out (cubic): fast at first, crawling at the end
      move(from + (target - from) * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(tick);
      else setSettled(true);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stopped, pickAt, key, n]);
  const center = Math.round(pos);
  // A click each time a name passes the middle (at most one every 90 ms
  // while it spins fast), and a chime when it lands
  const lastClickRef = useRef(0);
  useEffect(() => {
    const now = Date.now();
    if (settled || now - lastClickRef.current < 90) return;
    lastClickRef.current = now;
    sfx("roulette", { volume: 0.5 });
  }, [center, settled]);
  useEffect(() => {
    if (settled) sfx("rouletteStop");
  }, [settled]);
  return (
    <div className={`fiesta-slot__panel ${settled ? "is-stopped" : ""}`}>
      <div className="fiesta-slot__track" style={{ transform: `translateY(${(2 - pos) * REEL_ITEM}rem)` }}>
        {items.map((g, i) =>
          settled && i === center ? (
            <span key={i} className="fiesta-slot__item">
              <span
                className="screen-ribbon fiesta-slot__pick"
                style={{ background: gameColor(g), "--len": t(`fiesta.games.${g}.name`).length } as React.CSSProperties}
              >
                {t(`fiesta.games.${g}.name`)}
              </span>
            </span>
          ) : (
            <span key={i} className={`fiesta-slot__item ${Math.abs(i - pos) < 0.5 ? "is-center" : ""}`}>
              {/* The one passing the middle wears its game's colour */}
              <span className="fiesta-slot__name" style={{ "--gc": gameColor(g) } as React.CSSProperties}>
                {t(`fiesta.games.${g}.name`)}
              </span>
            </span>
          ),
        )}
      </div>
    </div>
  );
}
