import { create } from "zustand";

/**
 * FIESTA's main screen is up (the TV): the page then scales as one stage,
 * the same layout on a TV, a computer or a phone on its side (no phone
 * layout), see App's BodyLayoutClassSync and TvFrame. A count, so two
 * frames swapping in one render never leave it off for a moment.
 */
const useStageStore = create<{ stages: number }>(() => ({ stages: 0 }));

export const enterStage = () => useStageStore.setState((s) => ({ stages: s.stages + 1 }));
export const leaveStage = () => useStageStore.setState((s) => ({ stages: Math.max(0, s.stages - 1) }));
export const useIsStage = () => useStageStore((s) => s.stages > 0);
