import { useEffect, useState } from "react";

import { getNameStatus, type NameStatus } from "../services/auth";
import { isValidPlayerName } from "../utils";

/**
 * Live check of a name while it's typed (debounced): free, taken by an
 * account, reserved… null while there's nothing to check or it failed
 * (offline: the server checks again when saving).
 */
export default function useNameStatus(name: string, enabled = true) {
  const [status, setStatus] = useState<NameStatus | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!enabled || !isValidPlayerName(name)) {
      setStatus(null);
      setChecking(false);
      return;
    }
    let cancelled = false;
    setChecking(true);
    const timer = setTimeout(async () => {
      const result = await getNameStatus(name);
      if (cancelled) return;
      setStatus(result);
      setChecking(false);
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [name, enabled]);

  return { status, checking };
}
