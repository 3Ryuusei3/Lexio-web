/**
 * SPRINT being played: the bar (level, clock, points and words of the
 * level), the board and the field. Between levels the clock stops and the
 * next level is announced in the board's place; the field stays where it is
 * (the phone's keyboard never goes down).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { NO_MECHANICS } from "../../constant/noMechanics";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import BabelPanel from "../../atoms/BabelPanel";
import BackHomeButton from "../../atoms/BackHomeButton";
import DifficultyTag from "../../atoms/DifficultyTag";
import FullscreenButton from "../../atoms/FullscreenButton";
import GameSound from "../../atoms/GameSound";
import KeyboardReserve from "../../atoms/KeyboardReserve";
import RoundTimer from "../../atoms/RoundTimer";
import ScreenSign from "../../atoms/ScreenSign";
import SelectedWord from "../../atoms/SelectedWord";
import WordInput, { type WordInputHandle } from "../../atoms/WordInput";
import WordList from "../../atoms/WordList";
import useMobileLayout from "../../hooks/useMobileLayout";
import useMobileUserAgent from "../../hooks/useMobileUserAgent";
import useSecondTicks from "../../hooks/useSecondTicks";
import useGameStore from "../../store/useGameStore";
import useSprintStore from "../../store/useSprintStore";
import { uniqueHints } from "../../modes/arcade/lexio";
import {
  BREATHER_MS,
  GOLDEN_TIMES,
  SPRINT_MS,
  giftOf,
  goldenLetterOf,
  laneScore,
  neededOn,
  resultTotal,
  timeLeft,
  wordsNeeded,
  type Lane,
  type SprintBoard,
} from "../../modes/sprint/engine";
import { laneCtx, laneSize, writeWord } from "../../modes/sprint/controller";
import { seeded } from "../../utils/giftHints";
import { requestExit } from "../../utils/leaveToHome";
import { sfx } from "../../utils/sfx";
import { RUNNING_OUT_OF_TIME_PERCENTAGE } from "../../constant";
import type ShuffledWordObjectType from "../../types/ShuffledWordObject";
import type Word from "../../types/Word";
import useSprintSounds from "./useSprintSounds";
import { fmt, useStandings } from "./parts";
import { notePlayed } from "./played";

/** The board stays a moment with its last word before the next level */
const LAST_WORD_LOOK_MS = 700;
const SHUFFLE_MS = 10_000;

/** The board's letters in their `turn`-th order: drawn with a seed, so in a
 *  room everyone sees them in the same one */
function tilesOf(word: string, turn: number): ShuffledWordObjectType[] {
  const rand = seeded(`tiles:${word}:${turn}`);
  const out = [...word];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  // (never the word itself)
  if (out.join("") === word) out.push(out.shift()!);
  return out.map((letter) => ({
    letter,
    isFake: false,
    isHidden: false,
    isDark: false,
    isCommon: false,
    isStill: false,
    isMirrored: false,
  }));
}

/** The board's tiles, in another order every 10 s of the level's clock */
function useTiles(board: SprintBoard | undefined, { phase, since }: Lane): ShuffledWordObjectType[] {
  const word = board?.word ?? "";
  const playing = phase === "play";
  const [now, setNow] = useState({ word, turn: 0 });
  useLayoutEffect(() => {
    if (!playing) return;
    let id: ReturnType<typeof setTimeout>;
    const next = () => {
      const gone = Math.max(0, Date.now() - since);
      const turn = Math.floor(gone / SHUFFLE_MS);
      // (never back: `since` may move a little in a room)
      setNow((n) => (n.word === word && n.turn >= turn ? n : { word, turn }));
      id = setTimeout(next, SHUFFLE_MS - (gone % SHUFFLE_MS) + 5);
    };
    next();
    return () => clearTimeout(id);
  }, [word, playing, since]);
  const turn = now.word === word ? now.turn : 0;
  return useMemo(() => tilesOf(word, turn), [word, turn]);
}

export default function SprintGame({ lane, canWrite }: { lane: Lane; canWrite: boolean }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const isMobile = useMobileLayout();
  const isPhone = useMobileUserAgent();
  const kind = useSprintStore((s) => s.kind);
  const board = useSprintStore((s) => s.boards[lane.level - 1]) as SprintBoard | undefined;
  const players = useSprintStore((s) => s.players);
  const runId = useSprintStore((s) => s.runId);
  useEffect(() => notePlayed(runId), [runId]);
  const difficulty = useGameStore((s) => s.gameDifficulty);
  const myName = useGameStore((s) => s.playerName);

  const playing = lane.phase === "play";
  const now = useSecondTicks(playing ? lane.since + lane.leftMs : null);
  const left = Math.min(lane.leftMs, timeLeft(lane, Math.max(now, lane.since)));
  useSprintSounds(left, playing);
  const seconds = Math.ceil(left / 1000);

  // (the letters drop in first: the clock waits for them)
  const [startedFor, setStartedFor] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => setStartedFor(lane.since), Math.max(0, lane.since - Date.now()));
    return () => clearTimeout(id);
  }, [playing, lane.since]);
  const running = playing && (startedFor === lane.since || lane.since <= now);

  const ctx = laneCtx(lane);
  const need = neededOn(lane, ctx);
  const got = lane.found.length;
  const score = laneScore(lane);

  // Between levels: the last word a moment longer, then what comes next
  const [announce, setAnnounce] = useState(false);
  useEffect(() => {
    if (lane.phase !== "breather") {
      setAnnounce(false);
      return;
    }
    const id = setTimeout(() => setAnnounce(true), Math.max(0, lane.since + LAST_WORD_LOOK_MS - Date.now()));
    return () => clearTimeout(id);
  }, [lane.phase, lane.since]);

  const tiles = useTiles(board, lane);
  const golden = useMemo(() => (board ? goldenLetterOf(board) : ""), [board]);
  const words: Word[] = useMemo(() => {
    if (!board) return [];
    const nameOf = (id?: number) => players.find((p) => p.id === id)?.name;
    return board.words.map((word) => {
      const found = lane.found.find((f) => f.word === word);
      // (only once found: before, it would tell which ones have the letter)
      const isGolden = !!found && word.includes(golden);
      return {
        word,
        guessed: !!found,
        ...(kind === "coop" && found ? { guessedByName: nameOf(found.by) } : {}),
        ...(isGolden
          ? { golden: true, bonus: found.points - found.points / GOLDEN_TIMES, bonusTag: `×${GOLDEN_TIMES}` }
          : {}),
      };
    });
  }, [board, lane.found, golden, kind, players]);
  const hints = useMemo(
    () => (board ? uniqueHints([...giftOf(board, lane.level), ...lane.hints]) : []),
    [board, lane.level, lane.hints],
  );

  // (steady while typing: the board only draws again when a word is found)
  const wordPoints = useMemo(
    () =>
      kind === "coop"
        ? undefined
        : (w: string) => lane.found.find((f) => f.word === w)?.points ?? 0,
    [kind, lane.found],
  );

  // ── The field ──
  const [typed, setTyped] = useState("");
  const [answer, setAnswer] = useState("");
  const answerTimer = useRef<ReturnType<typeof setTimeout>>();
  const inputRef = useRef<WordInputHandle>(null);
  // (whatever was half written is of the board before: gone as soon as the
  // level is passed, and what was typed on the card, when the next starts)
  useEffect(() => setTyped(""), [lane.level, lane.phase]);
  useEffect(() => () => clearTimeout(answerTimer.current), []);
  const send = () => {
    if (!typed.trim()) return;
    const result = writeWord(typed);
    setTyped("");
    if (result === "closed") return;
    if (result === "wrong") sfx("wrong");
    if (result === "repeated") sfx("repeat");
    setAnswer(result === "ok" ? "animate-success" : result === "wrong" ? "animate-error" : "animate-repeated");
    clearTimeout(answerTimer.current);
    answerTimer.current = setTimeout(() => setAnswer(""), 500);
  };

  const alarm = playing && seconds > 0 && seconds <= 10 ? (seconds <= 3 ? "last" : "soon") : null;

  return (
    <>
      <div className="game-hud sprint-hud">
        {alarm && <div key={seconds} className={`time-alarm time-alarm--${alarm}`} aria-hidden="true" />}
        <div className="game-hud__side game-hud__side--start">
          {!isMobile && <BackHomeButton className="back-control--hud" />}
          <div className="game-hud__card game-hud__card--level">
            <div className="game-hud__stat">
              <span className="game-hud__label">{t("common.level").toUpperCase()}</span>
              <span className="game-hud__value">{lane.level}</span>
            </div>
            <DifficultyTag gameDifficulty={difficulty} />
          </div>
        </div>
        <RoundTimer
          timeLeft={left}
          percentage={(left / SPRINT_MS) * 100}
          // (one ring for the whole game: it goes on from where it was)
          startedAt={lane.since - (SPRINT_MS - lane.leftMs)}
          durationMs={SPRINT_MS}
          stopped={!running}
          RUNNING_OUT_OF_TIME_PERCENTAGE={RUNNING_OUT_OF_TIME_PERCENTAGE}
          SHOW_LETTERS_PERCENTAGE={0}
          onClick={isMobile ? () => requestExit(navigate) : undefined}
          clickLabel={t("game.backHome")}
        />
        <div className="game-hud__side game-hud__side--end">
          <div className={`game-hud__card game-hud__card--score ${lane.phase === "breather" ? "is-popping" : ""}`}>
            <div className="game-hud__stat">
              <span className="game-hud__label">{t("sprint.points")}</span>
              <span className="game-hud__value">{fmt(score, i18n.language)}</span>
            </div>
            <div className="game-hud__stat">
              <span className="game-hud__label">{t("game.foundWords").toUpperCase()}</span>
              <span className="game-hud__value game-hud__value--words">
                {got}
                <small>/{need}</small>
              </span>
            </div>
          </div>
          {!isMobile && (
            <>
              <FullscreenButton className="volume-control--hud" />
              <GameSound className="volume-control--hud" />
            </>
          )}
        </div>
      </div>

      <div
        className={`game__container sprint-board ${canWrite ? "game__container--player" : ""}`}
        // Phones: tapping the board must not close the keyboard
        onMouseDown={
          isPhone
            ? (e) => {
                if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
              }
            : undefined
        }
      >
        {/* (between levels it stays: the one just passed) */}
        {lane.phase !== "over" && (
          <FindSign key={lane.level} left={Math.max(0, need - got)} level={lane.level} />
        )}
        {kind === "versus" && canWrite && (
          <div className="sprint-row">
            <MyPlace score={score} />
          </div>
        )}
        {announce ? (
          <Breather lane={lane} />
        ) : (
          <>
            <div className="game__header">
              <div className="v-section">
                {/* (a new board: its tiles drop in) */}
                <SelectedWord
                  key={board?.word}
                  shuffledWordObject={tiles}
                  percentage={100}
                  gameMechanics={NO_MECHANICS}
                  SHOW_LETTERS_PERCENTAGE={0}
                  goldLetter={golden}
                  startsAt={lane.since}
                />
              </div>
            </div>
            <WordList
              key={`${lane.level}-${board?.word}`}
              words={words}
              playerName={kind === "versus" ? "" : myName}
              percentage={100}
              gameMechanics={NO_MECHANICS}
              SHOW_LETTERS_PERCENTAGE={0}
              wordPoints={wordPoints}
              hints={hints}
              names={kind === "coop"}
            />
          </>
        )}
        {canWrite && (
          <div className="babel-input-plain">
            <WordInput
              ref={inputRef}
              className={`mx-auto ${answer}`}
              inputWord={typed}
              handleChange={(e) => setTyped(e.target.value)}
              handleKeyDown={(e) => {
                if (e.key === "Enter") send();
              }}
              possibleWords={[]}
              correctWords={[]}
              // (it says itself how each word went)
              feedback={false}
              percentage={100}
              disabled={lane.phase === "over"}
            />
          </div>
        )}
      </div>
      {/* (by the layout, not the device: see HostGameView) */}
      {isMobile && canWrite && <KeyboardReserve onActivate={() => inputRef.current?.focus()} />}
      {lane.phase === "over" && (
        <ScreenSign tone={left > 0 ? "over" : "time"} text={left > 0 ? t("game.lost") : t("game.timeUpSign")} />
      )}
    </>
  );
}

/** On the box's top edge: the words still to find. The number jumps with
 *  each one; none left, the level is done */
function FindSign({ left, level }: { left: number; level: number }) {
  const { t } = useTranslation();
  return (
    <div className={`sprint-sign ${left === 0 ? "is-done" : left === 1 ? "is-last" : ""}`} role="status">
      {left === 0 ? (
        t("sprint.levelDone", { n: level })
      ) : (
        <>
          {t("sprint.find")}
          <b key={left}>{left}</b>
          {t("sprint.findWords", { count: left })}
        </>
      )}
    </div>
  );
}

/** The level asks for more words than the one before: the old number is
 *  seen first, then the new one drops in */
const MORE_AT_MS = 850;

/** What the level just passed gave, part by part, and the next one: its
 *  number and its words, in the game's own pieces (dark panel with its pill, the sign's
 *  tile, the board's slots). A bar says when it starts */
function Breather({ lane }: { lane: Lane }) {
  const { t } = useTranslation();
  const next = lane.level + 1;
  const needNow = wordsNeeded(lane.level, laneSize());
  const need = wordsNeeded(next, laneSize());
  const more = Math.max(0, need - needNow);
  const [shownAt] = useState(() => Date.now());
  const total = Math.max(0, lane.since + BREATHER_MS - shownAt);
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    if (!more) return;
    const id = setTimeout(() => {
      setGrown(true);
      sfx("speedUp", { volume: 0.7 });
    }, MORE_AT_MS);
    return () => clearTimeout(id);
  }, [more]);
  const shown = more && !grown ? needNow : need;
  return (
    <div className="sprint-breather" role="status">
      <Gained lane={lane} />
      <BabelPanel
        tone={grown ? "yellow" : "cyan"}
        label={<span key={shown}>{grown ? t("sprint.moreWords", { count: more }) : t("sprint.next")}</span>}
        className={`sprint-breather__next ${grown ? "is-more" : ""}`}
      >
        <strong>{t("sprint.level", { n: next })}</strong>
        <span className="sprint-breather__find">
          {t("sprint.find")}
          <b key={shown}>{shown}</b>
          {t("sprint.findWords", { count: shown })}
        </span>
        <span className="sprint-pips" aria-hidden="true">
          {Array.from({ length: shown }, (_, i) => (
            <i key={i} className={i >= needNow ? "is-new" : ""} />
          ))}
        </span>
        <span className="sprint-breather__bar" aria-hidden="true">
          <i style={{ animationDuration: `${total}ms` }} />
        </span>
      </BabelPanel>
    </div>
  );
}

/** The points of the level just passed: words, golden letter, speed and
 *  bonus, one after the other, and all of them */
function Gained({ lane }: { lane: Lane }) {
  const { t, i18n } = useTranslation();
  const done = lane.results[lane.results.length - 1];
  if (!done) return null;
  const parts: [string, number, string][] = [
    [t("sprint.words"), done.points, ""],
    [t("sprint.colGolden"), done.golden ?? 0, "is-golden"],
    [t("sprint.colSpeed"), done.speed ?? 0, ""],
    [t("sprint.colBonus"), done.bonus, ""],
    [t("arcade.end.colTotal"), resultTotal(done), "is-total"],
  ];
  return (
    <dl className="sprint-gained">
      {parts.map(([label, points, cls], i) => (
        <div key={label} className={cls} style={{ animationDelay: `${0.1 + i * 0.12}s` }}>
          <dt>{label}</dt>
          <dd>{points ? `+${fmt(points, i18n.language)}` : "–"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** VERSUS, while playing: my place, and how far the next one is */
function MyPlace({ score }: { score: number }) {
  const { t, i18n } = useTranslation();
  const me = useGameStore((s) => s.playerId);
  const others = useStandings().filter((r) => r.player.id !== me);
  const ahead = others.filter((r) => r.standing.score > score);
  const place = ahead.length + 1;
  // The one just ahead; going first, the one just behind
  const rival = ahead[ahead.length - 1] ?? others[0];
  if (!rival) return null;
  const gap = Math.abs(rival.standing.score - score);
  return (
    <span className={`sprint-place ${place === 1 ? "is-first" : ""}`}>
      <b>{t("sprint.place", { n: place })}</b>
      <span>
        {rival.player.name} {rival.standing.score >= score ? "+" : "−"}
        {fmt(gap, i18n.language)}
      </span>
    </span>
  );
}
