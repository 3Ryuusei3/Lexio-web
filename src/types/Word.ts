interface Word {
  word: string;
  guessed: boolean;
  guessedByName?: string;
  /** BABEL, Ladrón: found, then covered again (write it again) */
  stolen?: boolean;
  /** BABEL, Palabra de oro (event): finding it gives coins and points */
  golden?: boolean;
  /** BABEL, Ladrón: found, and about to be covered (it trembles) */
  warned?: boolean;
  /** BABEL, Mano fría: found while it lasted (it scored nothing) */
  cold?: boolean;
}

export default Word;
