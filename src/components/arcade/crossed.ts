import type { ArcadeRun, RoundOutcome } from "../../modes/arcade/run";

/** The rounds whose walk to the next level was already seen (LevelCrossing):
 *  their level fills up there, and stays full on coming back */
export const crossed = new WeakSet<RoundOutcome>();

/** The games whose start was already seen (JourneyStart) */
export const begun = new WeakSet<ArcadeRun>();
