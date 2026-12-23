import { useEffect, useRef, useState } from "react";
import { getDailyChallenge, getDailyResult } from "../services/dailyChallenge";
import { flushPendingScores } from "../services/scoreUpload";
import useGameStore from "../store/useGameStore";
import { soloPlayName } from "../utils/soloName";
import type { DailyChallenge, DailyResult } from "../types/DailyChallenge";
import { dailyMechanics } from "../modes/daily/board";
import { hasLeftDaily, settleLeftDaily } from "../modes/daily/live";
import { usePlayLanguage } from "../i18n/playLanguage";

/** A new challenge at 0:00 UTC, the same moment for everyone */
const utcDay = () => new Date().toISOString().slice(0, 10);

export default function useDailyChallenge() {
  // Each language has its own
  const language = usePlayLanguage();
  const [loaded, setLoaded] = useState<DailyChallenge | null>(null);
  const dailyChallenge = loaded?.language === language ? loaded : null;
  const [loading, setLoading] = useState(false);
  // (not asked again and again by itself: when the connection or the app
  // comes back)
  const [failed, setFailed] = useState(false);
  // undefined = not checked yet (the "not played" tag waits for the answer,
  // so it never flashes for someone who already played) · null = not played
  const [result, setResult] = useState<DailyResult | null | undefined>(undefined);
  // (an answer that arrives after a newer question is dropped)
  const asked = useRef(0);
  const loadedDay = useRef("");

  const loadDailyChallenge = async () => {
    const id = ++asked.current;
    const isLast = () => id === asked.current;
    setLoading(true);
    setFailed(false);
    // Unknown again until the answer (the name may have changed)
    setResult(undefined);
    try {
      const { data, error } = await getDailyChallenge(language);
      if (!isLast()) return;
      if (error || !data) {
        console.error("Daily challenge not loaded:", error);
        setFailed(true);
        return;
      }
      setLoaded(data);
      loadedDay.current = utcDay();
      const name = soloPlayName();
      const mine = name ? await getDailyResult(name, data.challenge_number, language) : null;
      if (isLast()) setResult(mine);
    } catch (error) {
      console.error("Daily challenge not loaded:", error);
      if (isLast()) setFailed(true);
    } finally {
      if (isLast()) setLoading(false);
    }
  };

  // Another language: its challenge
  const languageSeen = useRef(language);
  useEffect(() => {
    if (languageSeen.current === language) return;
    languageSeen.current = language;
    if (loaded || loading) void loadDailyChallenge();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  // The app or the connection back: a new day's challenge, or the one that
  // couldn't be loaded
  const refresh = useRef(() => {});
  refresh.current = () => {
    if (document.visibilityState !== "visible" || loading) return;
    if (failed || (loaded && loadedDay.current !== utcDay())) void loadDailyChallenge();
  };
  useEffect(() => {
    const onBack = () => refresh.current();
    window.addEventListener("online", onBack);
    document.addEventListener("visibilitychange", onBack);
    return () => {
      window.removeEventListener("online", onBack);
      document.removeEventListener("visibilitychange", onBack);
    };
  }, []);

  const startDailyChallenge = () => {
    if (!dailyChallenge) return;
    // One left halfway counts before this one
    if (settleLeftDaily(true)) void flushPendingScores();
    const { board } = dailyChallenge;
    const s = useGameStore.getState();
    s.setPlayers("single");
    s.setGameMode("daily");
    // Played with the challenge's word list
    s.setGameDifficulty(dailyChallenge.difficulty);
    s.setCurrentChallengeNumber(dailyChallenge.challenge_number);
    s.setDailyBoard(board);
    s.setDailySaved(null);
    s.setGameMechanics(dailyMechanics(board));
    s.setGameTime(dailyChallenge.time_seconds);
    s.setLevel(1);
    s.setTotalPoints(0);
    s.setLevelsToAdvance(0);
    s.setNumberOfPerfectRounds(0);
    s.setNumberOfRounds(0);
    s.setPreviousRoundsWords([]);
    s.setMode("loading");
  };

  // (one left halfway is the one that counts, even if not sent yet)
  const played =
    !!result ||
    (!!dailyChallenge && hasLeftDaily(soloPlayName(), dailyChallenge.challenge_number, dailyChallenge.language));

  return {
    dailyChallenge,
    loading,
    failed,
    dailyResult: result ?? null,
    alreadyPlayed: played,
    playedCheck: result === undefined ? null : played,
    loadDailyChallenge,
    startDailyChallenge,
  };
}
