import { useEffect, useState } from "react";

/** A number counting up from `from` to `to` in `ms`, fast at first (or
 *  straight to it: `instant`). `signed`: with its "+" */
export default function CountUp({
  to,
  from = 0,
  ms = 520,
  instant = false,
  signed = false,
}: {
  to: number;
  from?: number;
  ms?: number;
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
      const k = Math.min(1, Math.max(0, now - start) / ms);
      setN(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, from, ms, instant]);
  const text = Math.abs(n).toLocaleString("es-ES");
  if (n < 0) return <>−{text}</>;
  return <>{signed ? `+${text}` : text}</>;
}
