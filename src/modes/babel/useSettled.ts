import { useEffect, useState } from "react";

/**
 * False for a moment after the screen shows up. The Enter that climbs a
 * floor must not also press the next screen's focused button (it would skip
 * the summary).
 */
export default function useSettled(ms = 450): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSettled(true), ms);
    return () => clearTimeout(id);
  }, [ms]);
  return settled;
}
