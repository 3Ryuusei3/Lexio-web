import { useEffect } from "react";

import useAuthStore from "../store/useAuthStore";
import useRejoinStore from "../store/useRejoinStore";

const EVERY_MS = 30_000;

/** On the home: is there a room to go back to? On arriving, on coming back
 *  to the app and, while one is offered, every 30 s (it may close) */
export default function useRejoinCheck() {
  const status = useAuthStore((s) => s.status);
  const offered = useRejoinStore((s) => !!s.room);
  useEffect(() => {
    if (status === "loading") return;
    const check = () => {
      if (document.visibilityState === "visible") void useRejoinStore.getState().check();
    };
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, [status]);
  useEffect(() => {
    if (!offered) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void useRejoinStore.getState().check();
    }, EVERY_MS);
    return () => clearInterval(id);
  }, [offered]);
}
