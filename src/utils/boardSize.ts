import { BOARD_WORDS } from "../modes/infinite";

/** A number that grows with the board: `min` on the smallest board
 *  (BOARD_WORDS.MIN words), `max` on the biggest (BOARD_WORDS.MAX), in
 *  proportion in between (rounded) */
export const byBoardSize = (min: number, max: number, boardWords: number) => {
  const span = BOARD_WORDS.MAX - BOARD_WORDS.MIN;
  const value = Math.round(min + ((boardWords - BOARD_WORDS.MIN) * (max - min)) / span);
  return Math.max(min, Math.min(max, value));
};
