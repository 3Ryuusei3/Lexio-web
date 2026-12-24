import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RETRY_MS, createOutbox, momentOf, takeActions, type Acks, type ActionMessage } from "./outbox";
import type { FiestaAction } from "./types";

const answer = (value: string): FiestaAction => ({ type: "answer", value });

/** A phone and its main screen, with a connection that can fail */
function party() {
  let moment = "0:1:0:play";
  let online = true;
  let acks: Acks = {};
  const done: FiestaAction[] = [];
  const box = createOutbox(
    () => 7,
    (m: ActionMessage) => {
      if (!online) return;
      // (as it travels)
      acks = takeActions(acks, JSON.parse(JSON.stringify(m)), () => moment, (a) => done.push(a));
    },
  );
  box.heard({});
  return {
    box,
    done,
    setOnline: (on: boolean) => (online = on),
    setMoment: (m: string) => (moment = m),
    hear: () => box.heard(acks),
  };
}

describe("a phone's actions", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("a lost one is sent again, once and in order", () => {
    const p = party();
    p.setOnline(false);
    p.box.push(answer("casa"), "0:1:0:play");
    p.box.push(answer("cosa"), "0:1:0:play");
    expect(p.done).toEqual([]);
    p.setOnline(true);
    // (the answer that it was got takes a while: it goes several times)
    vi.advanceTimersByTime(RETRY_MS * 3);
    expect(p.done).toEqual([answer("casa"), answer("cosa")]);
    p.hear();
    p.box.push(answer("saca"), "0:1:0:play");
    expect(p.done).toEqual([answer("casa"), answer("cosa"), answer("saca")]);
    p.hear();
    vi.advanceTimersByTime(RETRY_MS * 5);
    expect(p.done).toHaveLength(3);
  });

  it("one that comes when the party has moved on does nothing", () => {
    const p = party();
    p.setOnline(false);
    p.box.push({ type: "advance" }, "0:1:0:result");
    p.box.push({ type: "passCaptain", to: 2 }, null);
    p.setOnline(true);
    p.setMoment("0:2:0:order");
    vi.advanceTimersByTime(RETRY_MS);
    expect(p.done).toEqual([{ type: "passCaptain", to: 2 }]);
  });

  it("an older main screen, which doesn't say what it got, gets each one once", () => {
    const sent: ActionMessage[] = [];
    const box = createOutbox(() => 7, (m) => sent.push(m));
    box.push(answer("casa"), "x");
    vi.advanceTimersByTime(RETRY_MS * 5);
    expect(sent.map((m) => m.action)).toEqual([answer("casa")]);
  });

  it("an older phone's actions are done as they come", () => {
    const done: FiestaAction[] = [];
    expect(takeActions({}, { from: 3, action: answer("casa") }, () => "", (a) => done.push(a))).toEqual({});
    expect(done).toEqual([answer("casa")]);
  });

  it("the moment tells rounds, practice and phases apart", () => {
    const all = [
      { index: 0, roundNo: 1, practice: false, phase: "play" as const },
      { index: 0, roundNo: 2, practice: false, phase: "play" as const },
      { index: 0, roundNo: 1, practice: true, phase: "play" as const },
      { index: 1, roundNo: 1, practice: false, phase: "play" as const },
      { index: 0, roundNo: 1, practice: false, phase: "result" as const },
    ];
    expect(new Set(all.map(momentOf)).size).toBe(all.length);
  });
});
