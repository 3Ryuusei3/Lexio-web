import { useState, useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import useGameStore from "../store/useGameStore";
import useGameFields from "../store/useGameFields";

import GroupSizeChip from "./GroupSizeChip";
import { UserLetter, UserMark } from "./UserIcon";
import useAuthStore from "../store/useAuthStore";
import useClanStore from "../store/useClanStore";
import { useClanBadge } from "../store/useClanBadges";
import ClanEmblem from "./ClanEmblem";
import TopScore from "../types/TopScore";
import Difficulty from "../types/Difficulty";
import { DailyChallengeRankingEntry } from "../types/DailyChallenge";

import { getRoomRank, type RoomRank } from "../services/rooms";
import { getDailyResult } from "../services/dailyChallenge";
import { fetchOwnRank } from "../services/ownRank";
import {
  cachedDailyRanking,
  cachedDifficultyRanking,
  fetchDailyRanking,
  fetchDifficultyRanking,
  RANKING_FRESH_MS,
  loadClanBadges,
  type ClanBadge,
} from "../services/rankingCache";
import { onScoreAdded } from "../realtime/scoresRealtime";

import type { GameModeId } from "../modes/types";
import SegmentedTabs from "./SegmentedTabs";
import { DifficultyPill, LanguagePill } from "./SmallTags";
import { usePlayLanguage } from "../i18n/playLanguage";
import type { Language } from "../i18n/config";

const PLACES = 10;
/** Which of a row is the player's: theirs, or one of their clans' */
type Mine = "you" | "clan" | null;

/** The player's game under the list, when it's not among its ten */
interface OwnRow {
  place: number;
  name: string;
  score: number;
  level?: number;
  /** The daily: when the last word was found */
  seconds?: number | null;
  user_id?: string | null;
  clan_id?: string | null;
  clan?: ClanBadge;
  /** Group game: how many played */
  players?: number;
}
const isDailyDifficulty = (d: Difficulty) => d === "daily";

interface TopScoresProps {
  /** An end screen: no "play a game" under the list */
  end?: boolean;
  difficulty?: Difficulty;
  challengeNumber?: number;
  /** The daily: its board's difficulty, said with its number */
  dailyDifficulty?: Difficulty;
  /** Multiplayer game to highlight (its room code); also shows its position
   *  under the list when it is not in the top 10 */
  highlightCode?: string;
  /** Single player's game just finished: highlighted when it's in the list,
   *  and its place (or null) reported for each ranking */
  ownGame?: { name: string; score: number; level: number };
  onOwnPlacement?: (placement: {
    allTime: number | null;
    weekly: number | null;
    weeklyLast: TopScore | null;
  }) => void;
  /** Data not there yet (daily challenge loading): "loading" in the box */
  loading?: boolean;
  /** Game mode whose ranking is shown */
  mode?: GameModeId;
  /** The difficulties as the tabs instead of weekly / total, all time only
   *  (desktop, INFINITO's CLÁSICO tab) */
  difficultyTabs?: (d: Difficulty) => void;
  /** Phones' RANKING: what goes beside weekly / total, instead of the title */
  lead?: ReactNode;
  /** The words' language of the ranking (default: the game's); the home's
   *  "crear sala" shows the new room's */
  language?: Language;
}

export default function TopScores({
  end = false,
  difficulty = "hard",
  challengeNumber,
  dailyDifficulty,
  highlightCode,
  ownGame,
  onOwnPlacement,
  loading = false,
  mode = "infinite",
  difficultyTabs,
  lead,
  language,
}: TopScoresProps) {
  const { t, i18n } = useTranslation();
  const ownLanguage = usePlayLanguage();
  const playLanguage = language ?? ownLanguage;
  const { highestScore } = useGameFields("highestScore");
  // What's already known for this ranking shows at once (cache), then the
  // fresh copy replaces it
  // (Not for a game that just ended: its own result must come in first)
  const useCache = !ownGame && !highlightCode;
  const cached =
    useCache && !isDailyDifficulty(difficulty)
      ? cachedDifficultyRanking(difficulty, playLanguage, mode)
      : undefined;
  const [allTimeScores, setAllTimeScores] = useState<TopScore[]>(
    cached?.allTime ?? [],
  );
  const [weeklyScores, setWeeklyScores] = useState<TopScore[]>(
    cached?.weekly ?? [],
  );
  const [dailyScores, setDailyScores] = useState<DailyChallengeRankingEntry[]>(
    () =>
      useCache && isDailyDifficulty(difficulty) && challengeNumber
        ? (cachedDailyRanking(challengeNumber, playLanguage) ?? [])
        : [],
  );
  const [showAllTimeTab, setShowAllTime] = useState(true);
  // (difficulty tabs: the totals only)
  const showAllTime = showAllTimeTab || !!difficultyTabs;
  const [roomRank, setRoomRank] = useState<
    (RoomRank & { clan?: ClanBadge }) | null
  >(null);

  const isDaily = difficulty === "daily";

  // How asking for this ranking went: until it answers it isn't "nobody yet",
  // and neither is one that couldn't be loaded
  const listKey = [mode, difficulty, playLanguage, challengeNumber].join("|");
  const [asked, setAsked] = useState<{ key: string; ok: boolean } | null>(null);
  const answer = asked?.key === listKey ? asked : null;
  const shownKey = useRef(listKey);
  shownKey.current = listKey;

  // maxAge: a copy fetched this long ago or less is shown as is (no request)
  const fetchScores = async (maxAge = 0) => {
    try {
      if (isDaily) {
        // Challenge not loaded yet: nothing to ask for
        if (!challengeNumber) return;
        const daily = await fetchDailyRanking(challengeNumber, playLanguage, maxAge);
        // (another ranking was picked meanwhile: this one is no longer shown)
        if (shownKey.current !== listKey) return;
        setDailyScores(daily);
        setAsked({ key: listKey, ok: true });
      } else {
        const currentLanguage = playLanguage;
        const ranking = await fetchDifficultyRanking(
          difficulty,
          currentLanguage,
          mode,
          maxAge,
        );
        if (shownKey.current !== listKey) return;
        setAllTimeScores(ranking.allTime);
        setWeeklyScores(ranking.weekly);
        setAsked({ key: listKey, ok: true });

        if (highlightCode) {
          const { data: rankData } = await getRoomRank(
            highlightCode,
            difficulty,
            currentLanguage,
          );
          const badges = rankData?.clanId
            ? await loadClanBadges([rankData.clanId])
            : null;
          setRoomRank(
            rankData && {
              ...rankData,
              clan: rankData.clanId ? badges?.get(rankData.clanId) : undefined,
            },
          );
        }
      }
    } catch (error) {
      console.error("Error fetching scores:", error);
      // (a list already loaded stays: only what comes with it failed)
      setAsked((prev) => (prev?.key === listKey && prev.ok ? prev : { key: listKey, ok: false }));
    }
  };

  // Another ranking chosen: show its cached copy right away (or empty)
  useEffect(() => {
    if (!useCache) return;
    if (isDaily) {
      setDailyScores(
        challengeNumber ? (cachedDailyRanking(challengeNumber, playLanguage) ?? []) : [],
      );
    } else {
      const known = cachedDifficultyRanking(difficulty, playLanguage, mode);
      setAllTimeScores(known?.allTime ?? []);
      setWeeklyScores(known?.weekly ?? []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficulty, playLanguage, isDaily, challengeNumber, mode]);

  useEffect(() => {
    // (a game that just ended always asks: its own result must be in)
    fetchScores(useCache ? RANKING_FRESH_MS : 0);

    // Solo recargamos si la nueva puntuación afecta a este ranking
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = onScoreAdded((p) => {
      const relevant =
        isDaily && challengeNumber
          ? p.challenge_number === challengeNumber && p.language === playLanguage
          : (p.mode ?? "infinite") === mode &&
            p.difficulty === difficulty &&
            p.language === playLanguage;
      if (!relevant) return;
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => fetchScores(), 500);
    });

    return () => {
      if (debounce) clearTimeout(debounce);
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    highestScore,
    difficulty,
    playLanguage,
    isDaily,
    challengeNumber,
    highlightCode,
    mode,
  ]);

  // The host saves the final score a moment after everyone reaches the end
  // screen: retry a couple of times until this game shows up
  useEffect(() => {
    if (!highlightCode || isDaily || roomRank) return;
    const ids = [3000, 8000].map((ms) => setTimeout(() => fetchScores(), ms));
    return () => ids.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightCode, isDaily, roomRank === null]);

  // Start screen / daily (no game just played): every row that is the
  // player's ("YOU": their account's games, or a guest's with their name)
  // or one of their clans' ("CLAN")
  const playerName = useGameStore((st) => st.playerName);
  const isAccount = useAuthStore((st) => st.status === "account");
  const myClans = useClanStore((st) => st.clans);
  const markMine = !ownGame && !highlightCode;
  const mineKind = (
    e:
      | { name?: string; clan?: unknown; verified?: boolean; user_id?: string | null }
      | undefined,
  ): Mine => {
    if (!markMine || !e?.name) return null;
    if (e.clan) {
      return isAccount && myClans?.some((c) => c.name === e.name) ? "clan" : null;
    }
    if (e.name !== playerName) return null;
    const verified = !!(e.verified || e.user_id);
    return verified === isAccount ? "you" : null;
  };

  // Where the player's own (single player) game landed in each list
  const isOwn = (e: Partial<TopScore> | undefined) =>
    !!ownGame &&
    !!e &&
    e.name === ownGame.name &&
    e.score === ownGame.score &&
    e.level === ownGame.level;
  const ownAllTime = ownGame ? allTimeScores.findIndex(isOwn) : -1;
  const ownWeekly = ownGame ? weeklyScores.findIndex(isOwn) : -1;
  const loaded = allTimeScores.length > 0 || weeklyScores.length > 0;
  useEffect(() => {
    if (!ownGame || !onOwnPlacement || !loaded) return;
    onOwnPlacement({
      allTime: ownAllTime >= 0 ? ownAllTime + 1 : null,
      weekly: ownWeekly >= 0 ? ownWeekly + 1 : null,
      weeklyLast: weeklyScores.length >= 10 ? weeklyScores[9] : null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownAllTime, ownWeekly, loaded, weeklyScores.length]);

  // Our own game is saved a moment after the end screen shows up: look again
  // a couple of times until it's in
  useEffect(() => {
    if (!ownGame || isDaily) return;
    const ids = [2500, 6000].map((ms) => setTimeout(() => fetchScores(), ms));
    return () => ids.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!ownGame, isDaily]);

  const currentScores = showAllTime ? allTimeScores : weeklyScores;
  const list: RowEntry[] = isDaily
    ? dailyScores.map((e) => ({ ...e, seconds: e.time_elapsed }))
    : currentScores;
  const rows = list.slice(0, PLACES).filter((e) => !!e?.name);
  const rowMine = (e: RowEntry): Mine =>
    // (the game just played, or the room's: not every row with your name)
    (!!highlightCode && e.code === highlightCode) || (!isDaily && isOwn(e as Partial<TopScore>))
      ? e.clan
        ? "clan"
        : "you"
      : mineKind(e);
  // Only their best is marked (the first one: a player can have most of the
  // ten); a clan's only when it's who they play as. Its emblem tells the rest
  const best = rows.findIndex((e) => {
    const mine = rowMine(e);
    return mine === "you" || (mine === "clan" && (!markMine || e.name === playerName));
  });
  const inList = best >= 0;

  // Not among the ten: the player's place goes under them
  const who = useAuthStore((st) => st.profile?.id) ?? "guest";
  const [own, setOwn] = useState<{ key: string; row: OwnRow | null } | null>(null);
  const ownKey = [mode, difficulty, playLanguage, showAllTime, challengeNumber, playerName, who].join("|");
  const ownName = ownGame?.name ?? playerName;
  // (asked again when the lists come back changed)
  const listStamp = rows.map((e) => `${e.name}${e.score}`).join("|");
  useEffect(() => {
    if (highlightCode || inList || !rows.length || !ownName) return;
    let live = true;
    const show = (row: OwnRow | null | undefined) => {
      if (live && row !== undefined) setOwn({ key: ownKey, row });
    };
    const find = async (): Promise<OwnRow | null | undefined> => {
      if (isDaily) {
        // (the daily's list brings fifty: usually it's further down it)
        const at = dailyScores.findIndex((e, i) => i >= PLACES && !!mineKind(e));
        if (at >= 0) return { ...list[at], place: at + 1 };
        if (!challengeNumber) return undefined;
        const r = await getDailyResult(ownName, challengeNumber, playLanguage);
        return r && { place: r.place, name: ownName, score: r.score };
      }
      const r = await fetchOwnRank({
        mode,
        difficulty,
        language: playLanguage,
        name: ownName,
        weekly: !showAllTime,
        who,
        game: ownGame && { score: ownGame.score, level: ownGame.level },
      });
      if (!r) return r;
      const badges = r.clan_id ? await loadClanBadges([r.clan_id]) : null;
      return {
        ...r,
        clan: r.clan_id ? badges?.get(r.clan_id) : undefined,
        players: r.players === "multi" ? 0 : undefined,
      };
    };
    find().then(show, () => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownKey, inList, listStamp, highlightCode, ownGame?.score, ownGame?.level]);

  const ownRow: OwnRow | null | undefined =
    // (a room's place is known for the all-time ranking only)
    highlightCode
      ? showAllTime && roomRank
        ? {
            place: roomRank.rank,
            name: roomRank.name || t("topScores.yourGame"),
            score: roomRank.score,
            level: roomRank.level,
            clan: roomRank.clan,
            clan_id: roomRank.clanId,
            players: roomRank.players ?? 0,
          }
        : undefined
      : own?.key === ownKey
        ? own.row
        : undefined;
  const under = !inList && ownRow && ownRow.place > PLACES ? ownRow : null;
  const invite = !end && !ownGame && !highlightCode && !inList && ownRow === null;
  const isEmpty = rows.length === 0 && !under;
  const failed = isEmpty && !loading && answer?.ok === false;
  const waiting = isEmpty && !failed && (loading || !answer);
  const retry = () => {
    setAsked(null);
    void fetchScores();
  };

  const format = (n: number) =>
    new Intl.NumberFormat(i18n.language, {
      useGrouping: "always",
    } as unknown as Intl.NumberFormatOptions).format(n);
  // What it lacks to be among the ten: points or, where the level goes
  // first, levels (a tie there: nothing, CLÁSICO's points count backwards)
  const missingText = (row: OwnRow) => {
    const last = rows[PLACES - 1];
    if (!last) return null;
    const byLevel = !isDaily && (mode === "babel" || mode === "infinite");
    const levels = byLevel ? (last.level ?? 0) - (row.level ?? 0) : 0;
    if (levels > 0) {
      return t(mode === "babel" ? "topScores.floorsToTop" : "topScores.levelsToTop", { count: levels });
    }
    const points = last.score - row.score;
    if (mode === "infinite" && !isDaily) return null;
    return points > 0 ? t("topScores.pointsToTop", { count: points, n: format(points) }) : null;
  };
  // Which ranking it is: BABEL's or the classic infinite's by its name, then
  // the difficulty and the language (each has its own) as the game's tags
  const modeName = mode === "babel" ? t("babel.name") : mode === "infinite" ? t("arcade.classic") : "";
  const heading = (): ReactNode => {
    if (isDaily) {
      if (!challengeNumber) return t("dailyChallenge.ranking");
      const number = t("dailyChallenge.challengeNumber", { number: challengeNumber });
      // (RANKING on phones: all of it is the green tab over the table)
      if (!end)
        return [number, dailyDifficulty && t(`difficulties.${dailyDifficulty}`), playLanguage.toUpperCase()]
          .filter(Boolean)
          .join(" · ");
      return (
        <>
          {number}
          {dailyDifficulty && <DifficultyPill difficulty={dailyDifficulty} />}
          <LanguagePill language={playLanguage} />
        </>
      );
    }
    return (
      <>
        {/* (difficulty tabs: the difficulty is in them; totals only) */}
        {difficultyTabs ? `${modeName} · ${t("topScores.tabTotal")}` : modeName && <span className="top-scores__mode">{modeName}</span>}
        {!difficultyTabs && <DifficultyPill difficulty={difficulty} />}
        <LanguagePill language={playLanguage} />
      </>
    );
  };

  // The daily: when the last word was found only breaks the ties, so it's
  // only shown to those tied (on every row it looked like how long they took)
  const tied = (e: { score: number }) => isDaily && rows.filter((r) => r.score === e.score).length > 1;
  const ties = rows.some(tied);
  const lastCell = (e: { score: number; level?: number; seconds?: number | null }) =>
    isDaily
      ? e.seconds != null && tied(e)
        ? `${e.seconds} ${t("common.seconds")}`
        : ""
      : e.level
        ? String(e.level)
        : "";
  const missing = under && missingText(under);

  return (
    <div className={`v-section gap-md top-scores--tabs ${end ? "is-end" : ""}`}>
      <div className={`top-scores__head ${isDaily ? "is-daily" : ""}`}>
        {!isDaily && lead}
        <div className="top-scores__heading">
          <h2 className="top-scores__title">{t("common.ranking")}</h2>
          <p
            className={`top-scores__sub ${mode === "babel" ? "is-babel" : mode === "infinite" && !isDaily ? "is-classic" : ""}`}
          >
            {heading()}
          </p>
        </div>
        {!isDaily && difficultyTabs && (
          <SegmentedTabs
            tabs={(["kids", "easy", "medium", "hard"] as Difficulty[]).map((d) => ({
              key: d,
              label: t(`difficulties.${d}`),
            }))}
            active={difficulty}
            onChange={difficultyTabs}
            size="sm"
            className="top-scores__period top-scores__period--difficulty"
          />
        )}
        {!isDaily && !difficultyTabs && (
          <SegmentedTabs
            tabs={[
              { key: "week", label: t("topScores.tabWeek") },
              { key: "total", label: t("topScores.tabTotal") },
            ]}
            active={showAllTime ? "total" : "week"}
            onChange={(k) => setShowAllTime(k === "total")}
            size="sm"
            className="top-scores__period"
          />
        )}
      </div>

      <div className="ranking" aria-busy={waiting}>
        {/* Nobody yet, or it couldn't be loaded: a message instead of rows.
            Still loading: the rows themselves, blank */}
        {isEmpty && !waiting && (
          <div className="ranking__empty">
            <p>{t(failed ? "topScores.failed" : "topScores.empty")}</p>
            {failed && (
              <button type="button" className="btn btn--sm" onClick={retry}>
                {t("history.retry")}
              </button>
            )}
          </div>
        )}
        <div
          className={`ranking__grid ${waiting ? "is-loading" : isEmpty ? "is-empty" : ""} ${!isEmpty && !inList ? "has-foot" : ""} ${ties ? "has-ties" : ""}`}
        >
          <div className="ranking__row ranking__row--head">
            <span className="ranking__cell ranking__cell--rank"></span>
            <span className="ranking__cell ranking__cell--name">{t("topScores.player")}</span>
            <span className="ranking__cell ranking__cell--num ranking__cell--level">
              {isDaily
                ? ties && t("topScores.columnTime")
                : mode === "babel"
                  ? t("babel.floor")
                  : t("topScores.columnLevel")}
            </span>
            <span className="ranking__cell ranking__cell--num ranking__cell--score">
              {t("topScores.columnScore")}
            </span>
          </div>
          {rows.map((entry, index) => (
            <RankingRow
              key={index}
              place={index + 1}
              entry={entry}
              mine={!!rowMine(entry)}
              marked={index === best}
              last={lastCell(entry)}
              score={format(entry.score)}
            />
          ))}
          {/* The places not taken: invisible (phones keep the space of ten
              rows, see index.scss) */}
          {Array.from({ length: PLACES - rows.length }, (_, i) => (
            <div
              key={`placeholder-${i}`}
              className="ranking__row ranking__row--placeholder"
              aria-hidden="true"
            >
              <span className="ranking__cell ranking__cell--rank">0</span>
              <span className="ranking__cell ranking__cell--name">·</span>
              <span className="ranking__cell ranking__cell--num">0</span>
              <span className="ranking__cell ranking__cell--num">0</span>
            </div>
          ))}
          {under && (
            <>
              <p className={`ranking__gap ${missing ? "" : "is-dots"}`}>{missing ?? "···"}</p>
              <RankingRow
                place={under.place}
                entry={under}
                mine
                marked
                last={lastCell(under)}
                score={format(under.score)}
                foot
              />
            </>
          )}
          {ties && <p className="ranking__gap">{t("topScores.tieNote")}</p>}
          {invite && <p className="ranking__invite">{t("topScores.notYet")}</p>}
        </div>
      </div>
    </div>
  );
}

/** What a row needs, whatever the ranking it comes from */
interface RowEntry {
  name: string;
  score: number;
  code?: string;
  level?: number;
  /** The daily: when the last word was found */
  seconds?: number | null;
  user_id?: string | null;
  verified?: boolean;
  clan_id?: string | null;
  clan?: ClanBadge;
  players?: number;
}

/** A game in the ranking. The first three, rows of metal; the player's best
 *  one, a cream glow */
function RankingRow({
  place,
  entry,
  mine,
  marked,
  last,
  score,
  foot = false,
}: {
  place: number;
  entry: RowEntry;
  /** Theirs (or their clan's) */
  mine: boolean;
  /** Their best one: it glows */
  marked: boolean;
  /** Level, floor or time */
  last: string;
  score: string;
  /** Under the list: not among its ten */
  foot?: boolean;
}) {
  const podium = place <= 3;
  const classes = [
    "ranking__row",
    podium ? `ranking__row--podium ranking__row--p${place}` : "",
    marked ? "ranking__row--mine" : "",
    foot ? "ranking__row--foot" : "",
  ];
  const account = entry.verified || !!entry.user_id;
  return (
    <div className={classes.filter(Boolean).join(" ")} aria-current={marked ? "true" : undefined}>
      {/* (the gold's shine, clipped on its own) */}
      {place === 1 && <i className="ranking__shine" aria-hidden="true" />}
      <span className="ranking__cell ranking__cell--rank">{place}</span>
      <span className="ranking__cell ranking__cell--name ranking__cell--group">
        <span className="ranking__name-text">{entry.name}</span>
        {entry.clan ? (
          <RankingClan clanId={entry.clan_id} saved={entry.clan} />
        ) : account && entry.players === undefined ? (
          <UserMark userId={entry.user_id ?? undefined} name={entry.name} className="ranking__verified" />
        ) : (
          mine && <UserLetter name={entry.name} className="ranking__verified user-mark" />
        )}
        {entry.players !== undefined && <GroupSizeChip count={entry.players} />}
      </span>
      <span className="ranking__cell ranking__cell--num ranking__cell--level">{last}</span>
      <span className="ranking__cell ranking__cell--num ranking__cell--score">{score}</span>
    </div>
  );
}

/** A clan's emblem in a ranking: the current one (the saved one meanwhile) */
function RankingClan({
  clanId,
  saved,
}: {
  clanId?: string | null;
  saved: ClanBadge;
}) {
  const badge = useClanBadge(clanId, saved) ?? saved;
  return (
    <ClanEmblem
      emblem={badge.emblem}
      color={badge.color}
      ink={badge.ink}
      size="sm"
      className="ranking__clan"
    />
  );
}
