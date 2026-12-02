interface TopScore {
  id: string;
  /** Room code (multiplayer games) */
  code?: string;
  name: string;
  score: number;
  level: number;
  created_at: string | null;
  /** Group game (room): how many played; 0 = group game saved before the
   *  count existed (only the icon). Absent: one player. */
  players?: number;
  /** Played with an account (✓, or its icon) */
  verified?: boolean;
  user_id?: string;
  /** Group game of a clan: its emblem next to the name */
  clan?: { emblem: string; color: string; ink?: string };
  /** …and its id (its current emblem) */
  clan_id?: string;
}

export default TopScore;
