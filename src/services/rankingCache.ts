/**
 * Rankings cache: every ranking already seen shows at once (from memory, or
 * from localStorage after a reload) while a fresh copy is fetched behind it
 * ("stale while revalidate"). The same request is never sent twice at the
 * same time, and the start screen warms all difficulties up in advance.
 * A copy fetched a moment ago is not asked for again (coming back to the
 * start screen used to send ~10 requests each time): it stays good for a
 * while unless a new score was heard or saved here since.
 */
import TopScore from "../types/TopScore";
import { DailyChallengeRankingEntry } from "../types/DailyChallenge";
import { getAllTimeTopScores, getWeeklyTopScores } from "./rooms";
import { getDailyChallengeRanking } from "./dailyChallenge";
import { getRunTopScores } from "./runScores";
import { getThisWeekDateRange } from "../utils";
import { getMode } from "../modes";
import { loadClanBadges, type ClanBadge } from "../store/useClanBadges";
import type { GameModeId } from "../modes/types";
import { lastScoreAddedAt } from "../realtime/scoresRealtime";

/** How long a ranking fetched in this session counts as fresh: when a
 *  screen shows it (TopScores) and when the start screen warms them up */
export const RANKING_FRESH_MS = 2 * 60_000;
export const RANKING_PREFETCH_FRESH_MS = 5 * 60_000;

export interface DifficultyRanking {
  allTime: TopScore[];
  weekly: TopScore[];
}

const STORAGE_PREFIX = "lexio-ranking:";
const memory = new Map<string, unknown>();
const inFlight = new Map<string, Promise<unknown>>();
/** When each key was last fetched in this session */
const fetchedAt = new Map<string, number>();

/** Fetched in this session less than maxAge ago, and no score since */
function isFresh(key: string, maxAge: number): boolean {
  const at = fetchedAt.get(key);
  return at !== undefined && at > lastScoreAddedAt() && Date.now() - at < maxAge && memory.has(key);
}

function read<T>(key: string): T | undefined {
  if (memory.has(key)) return memory.get(key) as T;
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return undefined;
    const value = JSON.parse(raw) as T;
    memory.set(key, value);
    return value;
  } catch {
    return undefined;
  }
}

function write(key: string, value: unknown) {
  memory.set(key, value);
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage full / unavailable: memory is enough */
  }
}

function once<T>(key: string, load: () => Promise<T>, maxAge = 0): Promise<T> {
  const pending = inFlight.get(key) as Promise<T> | undefined;
  if (pending) return pending;
  if (maxAge > 0 && isFresh(key, maxAge)) return Promise.resolve(memory.get(key) as T);
  // (stamped when asked: a score that arrives meanwhile still makes it old)
  const askedAt = Date.now();
  const p = load()
    .then((v) => {
      fetchedAt.set(key, askedAt);
      return v;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}

const mapScores = (
  data: {
    id: number;
    code?: string;
    name: string;
    score: number;
    level: number;
    created_at: string;
    players?: string | null;
    player_count?: number | null;
    details?: Record<string, unknown> | null;
    user_id?: string | null;
    clan_id?: string | null;
  }[],
  clans: Map<string, ClanBadge>,
): TopScore[] =>
  data.map((item) => ({
    id: String(item.id),
    code: item.code,
    name: item.name,
    score: item.score,
    level: item.level,
    created_at: item.created_at,
    // A clan's game (room or one screen): its emblem
    ...(item.clan_id && clans.has(item.clan_id)
      ? { clan: clans.get(item.clan_id), clan_id: item.clan_id }
      : {}),
    ...(item.players === "multi"
      ? { players: groupSize(item) }
      : item.user_id
        ? { verified: true, user_id: item.user_id }
        : {}),
  }));

export { loadClanBadges, type ClanBadge } from "../store/useClanBadges";

/** How many played a group game: rooms keep the count, BABEL the names
 *  (0: saved before the count existed) */
function groupSize(item: {
  player_count?: number | null;
  details?: Record<string, unknown> | null;
}): number {
  if (item.player_count) return item.player_count;
  const names = item.details?.players;
  return Array.isArray(names) ? names.length : 0;
}

// The weekly list belongs to its week: a new week starts empty. Infinite
// keeps its old key (what's stored keeps working); other modes add theirs.
const difficultyKey = (
  difficulty: string,
  language: string,
  mode: GameModeId = "infinite",
) =>
  `${mode === "infinite" ? "" : `${mode}:`}${difficulty}:${language}:${getThisWeekDateRange().start}`;

export function cachedDifficultyRanking(
  difficulty: string,
  language: string,
  mode: GameModeId = "infinite",
): DifficultyRanking | undefined {
  return read<DifficultyRanking>(difficultyKey(difficulty, language, mode));
}

/** All-time + weekly top 10 of a difficulty (both asked at the same time),
 *  from the table the mode keeps its scores in */
export function fetchDifficultyRanking(
  difficulty: string,
  language: string,
  mode: GameModeId = "infinite",
  /** A copy fetched less than this ago is used as is (0: always fetch) */
  maxAge = 0,
): Promise<DifficultyRanking> {
  const key = difficultyKey(difficulty, language, mode);
  const fromRuns = getMode(mode).ranking === "run_scores";
  return once(key, async () => {
    const week = getThisWeekDateRange();
    const [allTime, weekly] = await Promise.all(
      fromRuns
        ? [
            getRunTopScores(mode, difficulty, language),
            getRunTopScores(mode, difficulty, language, week.start, week.end),
          ]
        : [
            getAllTimeTopScores(difficulty, language),
            getWeeklyTopScores(difficulty, language, week.start, week.end),
          ],
    );
    if (allTime.error) throw allTime.error;
    if (weekly.error) throw weekly.error;
    const rows = [...(allTime.data ?? []), ...(weekly.data ?? [])];
    const clans = await loadClanBadges(rows.map((r) => r.clan_id));
    const value: DifficultyRanking = {
      allTime: mapScores(allTime.data ?? [], clans),
      weekly: mapScores(weekly.data ?? [], clans),
    };
    write(key, value);
    return value;
  }, maxAge);
}

const dailyKey = (challengeNumber: number, language: string) =>
  `daily:${language}:${challengeNumber}`;

export function cachedDailyRanking(
  challengeNumber: number,
  language: string,
): DailyChallengeRankingEntry[] | undefined {
  return read<DailyChallengeRankingEntry[]>(dailyKey(challengeNumber, language));
}

export function fetchDailyRanking(
  challengeNumber: number,
  language: string,
  maxAge = 0,
): Promise<DailyChallengeRankingEntry[]> {
  const key = dailyKey(challengeNumber, language);
  return once(key, async () => {
    const { data, error } = await getDailyChallengeRanking(challengeNumber, language);
    if (error) throw error;
    const clans = await loadClanBadges((data ?? []).map((e) => e.clan_id));
    const value = (data ?? []).map((e) =>
      e.clan_id && clans.has(e.clan_id) ? { ...e, clan: clans.get(e.clan_id) } : e,
    );
    write(key, value);
    return value;
  }, maxAge);
}

/** Start screen: load the rankings of every difficulty in the background,
 *  so switching between them is instant (not again if they are recent) */
export function prefetchRankings(language: string) {
  for (const difficulty of ["kids", "easy", "medium", "hard"]) {
    fetchDifficultyRanking(difficulty, language, "infinite", RANKING_PREFETCH_FRESH_MS).catch(() => {});
  }
}
