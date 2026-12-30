/** Why a word gave what it gave: what (see `domain/wordReasons`), its points
 *  and, if it multiplied them, by how much */
export type WordReason = [id: string, points: number, times?: number];

/** What a word gave when its round ended (the points screens say it) */
export interface WordScore {
  /** Its points, with everything of its own in (golden prize, MODO LEXIO) */
  p: number;
  /** A golden word */
  g?: boolean;
  /** The places of its gold letters: golden hints, at most (a golden word
   *  gives two of them) */
  o?: number[];
  /** The places of FICHA DE ORO's letter: with its X, as on the board (gold
   *  too, every word with it looked like a golden hint's) */
  x?: number[];
  /** Where they come from, adding up to `p` (none: its letters alone) */
  r?: WordReason[];
}
export type WordScores = Record<string, WordScore>;
