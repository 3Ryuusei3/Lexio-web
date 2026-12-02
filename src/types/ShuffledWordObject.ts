interface ShuffledWordObjectType {
  letter: string;
  isFake: boolean;
  isHidden: boolean;
  isDark: boolean;
  isCommon: boolean;
  isStill: boolean;
  isMirrored: boolean;
  /** BABEL special tile: words with this letter give double points, a coin
   *  or two seconds */
  special?: TileSpecial;
}

export type TileSpecial = "x2" | "coin" | "time";

export default ShuffledWordObjectType;
