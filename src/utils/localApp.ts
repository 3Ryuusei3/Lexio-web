/**
 * The app running on the computer it's written on (npm run dev, or a build
 * opened there), not the published web. Both use the same database, so a
 * solo game tried here isn't sent: neither its row in the history nor its
 * score (the database makes a history row out of any score that arrives).
 *
 * Told by how it's opened and not by the build's name: the web is always
 * https, so nothing about a deploy can ever leave a player's game unsaved.
 */
export const isLocalApp = (dev: boolean, mode: string, protocol: string | undefined) =>
  mode !== "test" && (dev || protocol === "http:");

export const LOCAL_APP = isLocalApp(
  import.meta.env.DEV,
  import.meta.env.MODE,
  typeof location === "undefined" ? undefined : location.protocol,
);

/** What sending a solo score answers here (as one that waits for a connection) */
export const notSentHere = (what: string) => {
  console.info(`[local] ${what}: not saved (utils/localApp)`);
  return { data: null, error: null };
};
