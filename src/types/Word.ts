interface Word {
  word: string;
  guessed: boolean;
  guessedByName?: string;
  /** BABEL, Ladrón: found, then covered again (write it again) */
  stolen?: boolean;
}

export default Word;
