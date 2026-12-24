// The round's intro: each tile drops in, one after another
const DROP_MS = 520;
const DELAY_MS = 120;
const STAGGER_MS = 85;
/** With less time than this share of it, no drop at all */
const MIN_PACE = 0.25;

/** How long `tiles` of them take */
export const dropMs = (tiles: number) => DELAY_MS + Math.max(0, tiles - 1) * STAGGER_MS + DROP_MS;

/**
 * The tiles drop into place one after another, before the clock runs
 * (`startsAt`, local ms). Shown late (a room's round already on its way)
 * they drop faster, or are just there: never still falling with the clock
 * running.
 */
export function dropTiles(tiles: Iterable<HTMLElement>, startsAt?: number) {
  const list = [...tiles];
  const pace = startsAt === undefined ? 1 : Math.min(1, (startsAt - Date.now()) / dropMs(list.length));
  if (pace < MIN_PACE) return;
  list.forEach((el, i) =>
    el.animate?.(
      [
        { translate: "0 -160%", scale: "0.6", opacity: 0 },
        { translate: "0 12%", scale: "1.06 0.92", opacity: 1, offset: 0.7 },
        { translate: "0 0", scale: "1", opacity: 1 },
      ],
      {
        duration: DROP_MS * pace,
        delay: (DELAY_MS + i * STAGGER_MS) * pace,
        easing: "cubic-bezier(0.3, 0, 0.3, 1)",
        fill: "backwards",
      },
    ),
  );
}
