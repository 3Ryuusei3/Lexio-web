/** Messages the phones work out the host's clock from */
const CLOCK_SAMPLES = 40;

/**
 * When the host's messages were sent, in this device's time. Each one takes
 * its own while to arrive, and counting from its arrival the clocks on
 * screen jumped back and forth: the fastest one of the last few tells the
 * difference between both devices' clocks, and the rest go by it. (No time
 * in the message, an older app: when it arrived.)
 */
export function hostClock() {
  let gaps: number[] = [];
  return (hostNow: number | undefined, now: number) => {
    if (typeof hostNow !== "number") return now;
    gaps = [...gaps.slice(1 - CLOCK_SAMPLES), now - hostNow];
    return hostNow + Math.min(...gaps);
  };
}
