/**
 * Is a room open in another tab of this browser? The tab asks and the one in
 * the room answers (so it isn't offered, nor closed, from under it). A page
 * that was closed, or put to sleep by the phone, doesn't answer. Without
 * BroadcastChannel (iOS < 15.4): nobody answers.
 */
const CHANNEL = "lexio-room-tabs";
const WAIT_MS = 250;

type Message = { type: "ask" | "here"; code: string };

const open = () => {
  try {
    return typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
  } catch {
    return null;
  }
};

/** While in the room: says so to the tabs that ask. Returns the way to stop */
export function answerRoomTabs(code: string): () => void {
  const ch = open();
  if (!ch) return () => {};
  ch.onmessage = (e: MessageEvent<Message>) => {
    if (e.data?.type === "ask" && e.data.code === code)
      ch.postMessage({ type: "here", code } satisfies Message);
  };
  return () => ch.close();
}

export function isRoomInAnotherTab(code: string): Promise<boolean> {
  const ch = open();
  if (!ch) return Promise.resolve(false);
  return new Promise((resolve) => {
    const done = (there: boolean) => {
      clearTimeout(timer);
      ch.close();
      resolve(there);
    };
    const timer = setTimeout(() => done(false), WAIT_MS);
    ch.onmessage = (e: MessageEvent<Message>) => {
      if (e.data?.type === "here" && e.data.code === code) done(true);
    };
    ch.postMessage({ type: "ask", code } satisfies Message);
  });
}
