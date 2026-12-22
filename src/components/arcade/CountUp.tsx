import { useEffect, useState } from "react";

import { fmtNum } from "./ArcadeParts";

const COUNT_MS = 520;

/** A number counting up from `from` to `to` */
export default function CountUp({
  to,
  from = 0,
  instant = false,
  signed = false,
}: {
  to: number;
  from?: number;
  instant?: boolean;
  signed?: boolean;
}) {
  const [n, setN] = useState(instant ? to : from);
  useEffect(() => {
    if (instant) {
      setN(to);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / COUNT_MS);
      setN(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, from, instant]);
  return <>{signed ? `+${fmtNum(n)}` : fmtNum(n)}</>;
}
