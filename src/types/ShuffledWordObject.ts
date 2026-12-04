interface ShuffledWordObjectType {
  letter: string;
  isFake: boolean;
  isHidden: boolean;
  isDark: boolean;
  isCommon: boolean;
  isStill: boolean;
  isMirrored: boolean;
  /** RELÁMPAGO: the letter that strikes the word list */
  isLightning?: boolean;
  /** INFINITO arcade: the X tile (its words charge the LEXIO bar) */
  isLexioX?: boolean;
  /** BABEL special tile: words with this letter give double points, a coin
   *  or two seconds */
  special?: TileSpecial;
}

export type TileSpecial = "x2" | "coin" | "time";

export default ShuffledWordObjectType;
