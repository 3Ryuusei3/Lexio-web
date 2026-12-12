import { BOSS_ICON_ART } from "../modes/babel/bossIconArt";
import type { BossId } from "../modes/babel/bosses";

/**
 * A boss's face: its elites wear the same face with smaller horns.
 * level 0: elite I (floor 4), 1: elite II (floor 8), 2: the boss
 */
export default function BossIcon({
  bossId,
  level,
  className = "",
}: {
  bossId: BossId | string | null | undefined;
  level: 0 | 1 | 2 | number;
  className?: string;
}) {
  const art = bossId ? BOSS_ICON_ART[bossId as BossId] : undefined;
  if (!art) return null;
  const l = Math.max(0, Math.min(2, level));
  return (
    <svg
      className={`boss-icon boss-icon--${l} ${className}`}
      viewBox="0 -4 100 104"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: art[l] }}
    />
  );
}

/** The face framed, as on the design: a rounded square with its level
 * under it (I, II or FINAL) */
export function BossTile({
  bossId,
  level,
  className = "",
}: {
  bossId: BossId | string | null | undefined;
  level: number;
  className?: string;
}) {
  if (!bossId || !BOSS_ICON_ART[bossId as BossId]) return null;
  const l = Math.max(0, Math.min(2, level));
  return (
    <span className={`boss-tile boss-tile--${l} ${className}`} aria-hidden="true">
      <BossIcon bossId={bossId} level={l} />
      <b className="boss-tile__tag">{["I", "II", "FINAL"][l]}</b>
    </span>
  );
}
