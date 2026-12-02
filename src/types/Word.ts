interface Word {
  word: string;
  guessed: boolean;
  guessedByName?: string;
  /** BABEL, Ladrón: found, then covered again (write it again) */
  stolen?: boolean;
  /** BABEL, Palabra de oro (event): finding it gives coins and points */
  golden?: boolean;
}

export default Word;
