interface Word {
  word: string;
  guessed: boolean;
  guessedByName?: string;
  /** BABEL, Ladrón: found, then covered again (write it again) */
  stolen?: boolean;
  /** BABEL, Palabra de oro (event): finding it gives coins and points;
   *  INFINITO, the golden word */
  golden?: boolean;
  /** Golden words and golden hints' words: the points they give on top of
   *  theirs once found (a +N mark on its tiles' corner) */
  bonus?: number;
  /** …said another way on that mark (SPRINT's golden letter: ×2) */
  bonusTag?: string;
  /** Golden hints (a golden word found gave them): the places of its gold
   *  letters (its word gives `bonus`) */
  goldHintAt?: number[];
  /** BABEL, Ladrón: found, and about to be covered (it trembles) */
  warned?: boolean;
  /** BABEL, Mano fría: found while it lasted (it scored nothing) */
  cold?: boolean;
  /** BABEL, Rima / Anagramista: not found yet, and it would pay now (it
   *  ends like / has the letters of the word found last) */
  cue?: boolean;
}

export default Word;
