/**
 * FIESTA on the host (the main screen): starts the party, runs its clock and
 * applies what the phones send. The rules are in ./engine (pure).
 */
import useFiestaStore, { FIESTA_MAX_PLAYERS, type FiestaRunState } from "../../store/useFiestaStore";
import { pickLeader } from "../../realtime/roomLeader";
import useGameStore from "../../store/useGameStore";
import { loadWordList, type WordListKey } from "../../data/wordLists";
import { loadFullWords, loadTenWords } from "../../data/fullWords";
import { finishRoundToLost, withRetry } from "../../services/multiplayer";
import { roomRealtime } from "../../realtime/roomRealtime";
import { discardFiesta, saveFiestaGame, saveFiestaProgress, saveFiestaResult } from "../../services/gameHistory";
import {
  TRIAL_SEED,
  act,
  addPlayers,
  advance,
  back,
  changeGame,
  chooseGame,
  control,
  giveCaptain,
  practice,
  startParty,
  stopPractice,
  tick,
  waitingForPick,
  withoutPlayers,
  type EngineCtx,
} from "./engine";
import { seededRng, type Rng } from "./words";
import { setFiestaActionHandler } from "./room";
import { gameDetail } from "./detail";
import { fiestaRecord, stepTrack } from "./record";
import type { PlayedCounts } from "./plan";
import { PLAYABLE_GAMES, wordsOfRound } from "./registry";
import { recentWords, rememberBoard } from "../../utils/recentWords";
import { setScoringLanguage } from "./games2";
import { setGamesDictionary } from "./games5";
import { setFarolDictionary } from "./games6";
import { setDerrumbeDictionary } from "./games7";
import { setDiezDictionary } from "./games11";
import { setEveryWord, setPartyLanguage } from "./words";
import type { FiestaAction, FiestaControl, FiestaGameId, FiestaPlayer } from "./types";
import { getPlayLanguage } from "../../i18n/playLanguage";

const TICK_MS = 120;

let words: EngineCtx["words"] | null = null;
/** The language of the dictionaries loaded */
let wordsLanguage = "";
let clock: ReturnType<typeof setInterval> | null = null;

/** The host's dice: seeded in a trial party (the same boards every time) */
let rng: Rng = Math.random;
const ctx = (): EngineCtx => ({
  now: Date.now(),
  rng,
  // (a trial party always has the same boards, whatever was seen before)
  words: useFiestaStore.getState().trial ? words! : { ...words!, recent: recentWords() },
});

/** FIESTA has no difficulty: every game's boards are made of the common words
 *  (Estándar), and where any word is good, every real one counts. Experto is
 *  only for ¿EXISTE?'s and FAROL's real words, and so
 *  that no real word passes for a made-up one; Difícil, to know which ones of
 *  Experto are the rarest */
const listsFor = (language: string): WordListKey[] =>
  language === "en" ? ["en-easy", "en-hard", "en-medium"] : ["es-easy", "es-hard", "es-medium"];

/** The dictionaries the games need, in the room's language (kept for the next
 *  party, unless it's in the other one) */
async function loadWords() {
  const language = getPlayLanguage() === "en" ? "en" : "es";
  if (words && wordsLanguage === language) return;
  const [easy, rare, medium, real, full, ten] = await Promise.all([
    ...listsFor(language).map((k) => loadWordList(k)),
    // (a party can do without it)
    loadWordList(language === "en" ? "en-real" : "es-real").catch((): string[] => []),
    loadFullWords(language).catch((): string[] => []),
    loadTenWords(language).catch((): string[] => []),
  ]);
  setScoringLanguage(language);
  setPartyLanguage(language);
  // (ESCALERA, LEXIDLE and DERRUMBE check words as they come)
  setGamesDictionary(easy);
  setDerrumbeDictionary(easy);
  const dict = new Set(easy);
  for (const list of [medium, rare, real, full]) for (const w of list) dict.add(w);
  setEveryWord(dict);
  // (FAROL refuses the ones that exist, also after a reload)
  setFarolDictionary(dict);
  const known = new Set([...easy, ...medium]);
  const every = [...medium, ...full, ...ten];
  setDiezDictionary([easy, rare, every]);
  words = { easy, rare, rarest: rare.filter((w) => !known.has(w)), dict, full: every };
  wordsLanguage = language;
}

function apply(next: FiestaRunState | null) {
  if (!next) return;
  const before = useFiestaStore.getState();
  const prev = before.phase;
  // A round begins: its words are seen (any mode's next boards avoid them)
  if (next.phase === "play" && prev !== "play" && !next.trial && next.game) {
    const [word, ...rest] = wordsOfRound(next.game, next.round);
    if (word) rememberBoard(word, rest);
  }
  before.patch({ ...next, track: stepTrack(before, next, Date.now()) });
  // A game is over: what was put in in it
  if (next.history.length > before.history.length && next.ended !== "unsaved") saveGame(before, next);
  // As far as it has got: each game that starts and each one that ends
  if (next.phase !== prev && (next.phase === "explain" || next.phase === "score") && !next.practice) saveProgress();
  if (next.phase === "podium" && prev !== "podium") onPartyEnd();
  // (once it really starts: from the rules it can still be changed, and the
  // party can end before its last game)
  else if (next.phase === "order" && prev === "explain" && next.game && !next.trial) savePlayed([next.game]);
}

const finalScores = (f: FiestaRunState) =>
  // (also whoever the party went on without)
  [...f.players, ...(f.bench ?? [])].map((p) => ({ id: p.id, score: Math.round(f.scores[p.id] ?? 0) }));

/** The party so far, for the history: what is left of it if nobody gets to
 *  the podium. One at a time and in order; one that doesn't get there
 *  doesn't matter, the next one has it all */
let saving: Promise<unknown> = Promise.resolve();
function saveProgress() {
  const f = useFiestaStore.getState();
  const code = useGameStore.getState().roomCode;
  // (the lab has no room)
  if (!code || f.trial || labAdvanceSink) return;
  const scores = finalScores(f);
  const record = fiestaRecord(f);
  saving = saving.then(() => saveFiestaProgress(code, scores, record)).catch(() => {});
}

/** What was put in in the game that has just ended (./detail). It goes its
 *  own way: what's lost with no connection isn't missed by the party */
function saveGame(before: FiestaRunState, after: FiestaRunState) {
  const code = useGameStore.getState().roomCode;
  if (!code || after.trial || labAdvanceSink) return;
  const n = after.history.length - 1;
  const played = after.history[n];
  const detail = gameDetail(before.track?.log?.rounds, played.team, played.level);
  if (!detail) return;
  saving = saving.then(() => saveFiestaGame(code, n, played.game, detail)).catch(() => {});
}

function onPartyEnd() {
  stopClock();
  const code = useGameStore.getState().roomCode;
  if (!code) return;
  // The podium to the history (not the trial party): before the room ends
  const f = useFiestaStore.getState();
  const saved = f.trial
    ? Promise.resolve()
    : f.ended === "unsaved"
      ? // (also what it had sent on the way, once it has got there)
        saving.then(() => discardFiesta(code)).catch((e) => console.error("Error discarding FIESTA:", e))
      : saveFiestaResult(code, finalScores(f), fiestaRecord(f)).catch((e) => console.error("Error saving FIESTA result:", e));
  void saved.then(() => withRetry(() => finishRoundToLost(code))).then(() => roomRealtime.resync());
}

function stopClock() {
  if (clock) clearInterval(clock);
  clock = null;
}

function handleAction(from: number, action: FiestaAction) {
  if (!words) return;
  // The remote's «continue» goes through the same guard as the main
  // screen's button (a double tap mustn't skip a screen)
  if (action.type === "advance") {
    if (from === useFiestaStore.getState().captain) advanceFiesta();
    return;
  }
  apply(act(useFiestaStore.getState(), from, action, ctx()));
  if (action.type === "passCaptain" && useFiestaStore.getState().captain === action.to) pickLeader(action.to);
}

/** Games this main screen has played in earlier parties (the next party
 *  starts with the ones played least) */
const PLAYED_KEY = "lexio-fiesta-played";
function readPlayed(): PlayedCounts {
  try {
    return JSON.parse(localStorage.getItem(PLAYED_KEY) ?? "{}") as PlayedCounts;
  } catch {
    return {};
  }
}
function savePlayed(plan: FiestaGameId[]) {
  const played = readPlayed();
  for (const g of plan) played[g] = (played[g] ?? 0) + 1;
  // Only how they compare matters: keep the numbers small
  const all = PLAYABLE_GAMES;
  const least = Math.min(...all.map((g) => played[g] ?? 0));
  if (least > 0) for (const g of all) played[g] = (played[g] ?? 0) - least;
  try {
    localStorage.setItem(PLAYED_KEY, JSON.stringify(played));
  } catch {
    /* private mode */
  }
}

/** Host: starts the party with the players in the room */
export async function startFiesta(players: FiestaPlayer[], phones = false) {
  const s = useFiestaStore.getState();
  if (s.phase !== "idle") return;
  await loadWords();
  if (useFiestaStore.getState().phase !== "idle") return;
  setFiestaActionHandler(handleAction);
  // The first ones in, as many as a party takes (useRoomSync takes the rest out)
  const inParty = players.slice(0, FIESTA_MAX_PLAYERS);
  rng = s.trial ? seededRng(TRIAL_SEED) : Math.random;
  apply(
    startParty(
      useFiestaStore.getState(),
      { list: s.list, count: s.count, players: inParty, played: readPlayed(), picked: s.picked, trial: s.trial, phones },
      ctx(),
    ),
  );
  stopClock();
  clock = setInterval(() => apply(tick(useFiestaStore.getState(), ctx())), TICK_MS);
}

/** Host after a reload: the party restored from this tab goes on */
export async function resumeFiesta() {
  const s = useFiestaStore.getState();
  if (s.phase === "idle" || s.phase === "podium" || clock) return;
  // (the time it was closed isn't the party's)
  if (s.track) s.patch({ track: { ...s.track, upTo: Date.now() } });
  await loadWords();
  setFiestaActionHandler(handleAction);
  stopClock();
  clock = setInterval(() => apply(tick(useFiestaStore.getState(), ctx())), TICK_MS);
}

/** Host (the main screen): «continue» after the roulette, the rules and
 *  each round */
/** Dev lab: the TV's «continue» goes to the lab's host instead */
type LabStep = "practice" | "stopPractice" | "changeGame" | { captain: number } | { choose: FiestaGameId } | { control: FiestaControl };
let labAdvanceSink: ((what?: LabStep) => void) | null = null;
export const setLabAdvanceSink = (sink: typeof labAdvanceSink) => {
  labAdvanceSink = sink;
};

let lastAdvance = 0;
export function advanceFiesta() {
  if (labAdvanceSink) {
    labAdvanceSink();
    return;
  }
  if (!words) return;
  // By hand, with no game marked yet: there's nothing to go on to
  if (waitingForPick(useFiestaStore.getState())) return;
  // A double click (or a key held down) mustn't skip a screen
  const now = Date.now();
  if (now - lastAdvance < 700) return;
  lastAdvance = now;
  apply(advance(useFiestaStore.getState(), ctx()));
}

/** Host (the main screen): a practice round, from the rules */
export function practiceFiesta() {
  if (labAdvanceSink) {
    labAdvanceSink("practice");
    return;
  }
  if (!words) return;
  apply(practice(useFiestaStore.getState(), ctx()));
}

/** Host (the main screen): another game instead of the one explained */
export function changeGameFiesta() {
  if (labAdvanceSink) {
    labAdvanceSink("changeGame");
    return;
  }
  if (!words) return;
  apply(changeGame(useFiestaStore.getState(), ctx()));
}

/** Host (the main screen): cut the practice round, back to the rules */
export function stopPracticeFiesta() {
  if (labAdvanceSink) {
    labAdvanceSink("stopPractice");
    return;
  }
  if (!words) return;
  apply(stopPractice(useFiestaStore.getState(), ctx()));
}

/** Host (the main screen): the remote goes to this player */
export function giveCaptainFiesta(to: number) {
  if (labAdvanceSink) {
    labAdvanceSink({ captain: to });
    return;
  }
  apply(giveCaptain(useFiestaStore.getState(), to));
  pickLeader(to);
}

/** Host (the main screen): by hand, marks the next game on the grid */
export function chooseGameFiesta(game: FiestaGameId) {
  if (labAdvanceSink) {
    labAdvanceSink({ choose: game });
    return;
  }
  apply(chooseGame(useFiestaStore.getState(), game));
}

/** The party's options, from the host's device (the main screen, or its phone
 *  without one) */
export function controlFiesta(action: FiestaControl) {
  if (labAdvanceSink) {
    labAdvanceSink({ control: action });
    return;
  }
  if (!words) return;
  apply(control(useFiestaStore.getState(), action, ctx()));
}

/** Host: who is connected now (the ones it went on without are back) */
export function syncOnline(ids: number[]) {
  apply(back(useFiestaStore.getState(), ids));
}

/** Host: people who joined mid-party, and those taken out of the room (or
 *  who left it): out of the party too (their points stay in the summary) */
export function syncPlayers(players: FiestaPlayer[]) {
  let s = useFiestaStore.getState();
  if (s.phase === "idle" || s.phase === "podium") return;
  const inRoom = new Set(players.map((p) => p.id));
  if (players.length > 0 && s.players.some((p) => !inRoom.has(p.id))) {
    apply(withoutPlayers(s, s.players.filter((p) => !inRoom.has(p.id)).map((p) => p.id), ctx()));
    s = useFiestaStore.getState();
  }
  const known = new Set([...s.players, ...(s.bench ?? [])].map((p) => p.id));
  const room = Math.max(0, FIESTA_MAX_PLAYERS - s.players.length);
  apply(addPlayers(s, players.filter((p) => !known.has(p.id)).slice(0, room)));
}

/** Leaving the room / a new party (trial: a trial party comes next) */
export function resetFiesta(trial = false) {
  stopClock();
  setFiestaActionHandler(null);
  useFiestaStore.getState().reset();
  if (trial) useFiestaStore.getState().patch({ trial: true });
}

/** Dev lab: run an engine step with the host's clock and dictionaries */
export function labRun(step: (s: FiestaRunState, c: EngineCtx) => FiestaRunState | null) {
  if (!words) return;
  apply(step(useFiestaStore.getState(), ctx()));
}

/** Dev lab: stop / restart the party's clock (the lab keeps the time left) */
export function setFiestaPaused(paused: boolean) {
  if (paused) {
    stopClock();
    return;
  }
  const s = useFiestaStore.getState();
  if (clock || s.phase === "idle" || s.phase === "podium") return;
  clock = setInterval(() => apply(tick(useFiestaStore.getState(), ctx())), TICK_MS);
}
