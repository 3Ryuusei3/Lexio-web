/** The game seen on this screen until it ended: its last run (SprintFinish)
 *  comes then, once, and not after reloading on the end */
let played = "";

export const notePlayed = (runId: string) => {
  played = runId;
};
export const wasPlayed = (runId: string) => !!runId && played === runId;
