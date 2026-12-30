/** Small pieces shared by the FIESTA screens (TV and phones) */
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { NO_MECHANICS } from "../../constant/noMechanics";
import { useTranslation } from "react-i18next";

import WordList from "../../atoms/WordList";
import UserIcon from "../../atoms/UserIcon";
import { useUserIcon } from "../../store/useUserIcons";
import useFiestaStore from "../../store/useFiestaStore";
import type Word from "../../types/Word";
import useGameStore from "../../store/useGameStore";
import { REACTIONS, type FiestaPlayer, type PlayerOutcome } from "../../modes/fiesta/types";
import { sendFiestaAction } from "../../modes/fiesta/room";
import FitText from "../../atoms/FitText";
import useSecondTicks from "../../hooks/useSecondTicks";
import { hostPlaysNow } from "../../hooks/useHostPlays";
import { dropTiles } from "../../utils/dropTiles";

/** Player colours: the app's accents, in order of arrival */
const PLAYER_COLORS = [
  "var(--clr-accent-primary)",
  "var(--clr-babel)",
  "var(--clr-still)",
  "var(--clr-win)",
  "var(--clr-mirrored)",
  "var(--clr-tip)",
  "var(--clr-cream)",
  // Up to 12 players, each their own (the app's other shades)
  "var(--clr-lose-dim)",
  "var(--clr-win-highlight)",
  "var(--clr-accent-terciary)",
  "var(--clr-lose-highlight)",
  "var(--clr-mirrored-highlight)",
];

export function playerColor(players: FiestaPlayer[], id: number) {
  // (by the order they came: the others keep theirs when someone is gone)
  const seat = useFiestaStore.getState().seats?.indexOf(id) ?? -1;
  const i = seat >= 0 ? seat : players.findIndex((p) => p.id === id);
  return PLAYER_COLORS[(i < 0 ? 0 : i) % PLAYER_COLORS.length];
}

export function PlayerTile({
  player,
  size = "sm",
  className = "",
}: {
  player: FiestaPlayer;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const players = useFiestaStore((s) => s.players);
  // Their account's icon if they have one; else the initial on their colour
  const icon = useUserIcon(player.userId);
  if (icon) {
    return (
      <span
        className={`player-tile fiesta-ptile--icon ${size === "md" ? "" : `player-tile--${size}`} ${className}`}
        aria-hidden="true"
      >
        <UserIcon icon={icon.icon} color={icon.color} ink={icon.ink} size="sm" />
      </span>
    );
  }
  return (
    <span
      className={`player-tile ${size === "md" ? "" : `player-tile--${size}`} ${className}`}
      style={{ background: playerColor(players, player.id) }}
      aria-hidden="true"
    >
      {player.name.charAt(0)}
    </span>
  );
}

/**
 * A comic "pow" burst: many spikes, every other one a bit longer, an ink
 * edge that keeps its width however it's stretched, a lighter middle and a
 * drop shadow (CSS) that follows the whole shape
 */
export function Burst({
  className = "fiesta-burst-svg",
  fill = "var(--clr-lose)",
}: {
  className?: string;
  fill?: string;
}) {
  const star = (scale: number) =>
    Array.from({ length: 36 }, (_, i) => {
      const a = (i / 36) * Math.PI * 2 - Math.PI / 2;
      const r = (i % 2 === 1 ? 0.8 : i % 4 === 0 ? 1 : 0.92) * scale;
      return `${(50 + Math.cos(a) * 48 * r).toFixed(2)},${(50 + Math.sin(a) * 48 * r).toFixed(2)}`;
    }).join(" ");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={className} aria-hidden="true">
      <polygon
        points={star(1)}
        fill={fill}
        stroke="var(--clr-ink)"
        strokeWidth="6"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <polygon points={star(0.72)} fill="rgba(255, 255, 255, 0.16)" />
    </svg>
  );
}

/** Re-renders every `ms` while mounted (countdowns, bars) */
export function useNow(ms = 200) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** Time left in the current phase (ms) and how much of it is gone (0–1) */
export function usePhaseClock(ms = 200) {
  const now = useNow(ms);
  const deadline = useFiestaStore((s) => s.deadline);
  const phaseMs = useFiestaStore((s) => s.phaseMs);
  // (full while the letters drop in: the clock hasn't started)
  const left = Math.max(0, Math.min(phaseMs || Infinity, deadline - now));
  return { left, gone: phaseMs > 0 ? 1 - left / phaseMs : 1 };
}

/** The fuse of the short games: it burns from left to right */
export function Fuse() {
  const { gone } = usePhaseClock(100);
  return <FuseBar gone={gone} />;
}

/** The fuse itself, burnt this much (0–1): also for a game's own phases */
export function FuseBar({ gone }: { gone: number }) {
  return (
    <div className="fiesta-fuse" style={{ "--p": `${Math.min(100, gone * 100)}%` } as React.CSSProperties}>
      <i />
      <b />
      <s />
    </div>
  );
}

/** The long games' clock (the app's round timer) */
export function RoundClock() {
  const { left, gone } = usePhaseClock(250);
  const secs = Math.ceil(left / 1000);
  const state = gone > 0.75 ? "late" : gone > 0.4 ? "mid" : "";
  return (
    <div className={`round-timer ${state ? `round-timer--${state}` : ""} fiesta-clock`}>
      <svg className="round-timer__ring" viewBox="0 0 120 120" aria-hidden="true">
        <circle className="round-timer__track" cx="60" cy="60" r="54" />
        <circle
          className="round-timer__fill"
          cx="60"
          cy="60"
          r="54"
          pathLength={100}
          style={{ strokeDashoffset: Math.min(100, gone * 100), animation: "none" }}
        />
      </svg>
      <div className="round-timer__face">
        <span className={`round-timer__secs ${secs >= 100 ? "round-timer__secs--long" : ""}`}>{secs}</span>
        <span className="round-timer__unit">S</span>
      </div>
    </div>
  );
}

/** A quick sign over the screen each time `trigger` changes (not when it
 *  first shows): a catch, a miss… */
export function Flash({
  trigger,
  tone,
  ms = 1100,
  children,
}: {
  trigger: number | string;
  tone: "good" | "bad";
  ms?: number;
  children?: React.ReactNode;
}) {
  const prev = useRef(trigger);
  const [key, setKey] = useState(0);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (prev.current === trigger) return;
    prev.current = trigger;
    setKey((k) => k + 1);
    setOn(true);
    const id = setTimeout(() => setOn(false), ms);
    return () => clearTimeout(id);
  }, [trigger, ms]);
  if (!on) return null;
  return (
    <div key={key} className={`fiesta-flash fiesta-flash--${tone}`} role="status" style={{ animationDuration: `${ms}ms` }}>
      {children && <strong className="fiesta-flash__text">{children}</strong>}
    </div>
  );
}

/** Place with ties shared (two on 150 are both 1.º, the next one is 3.º) */
export function placeOf(ranking: { id: number }[], scores: Record<number, number>, id: number): number {
  const mine = scores[id] ?? 0;
  return 1 + ranking.filter((p) => (scores[p.id] ?? 0) > mine).length;
}

/** The podium: 2.º, 1.º and 3.º on their blocks (gold, silver, bronze) */
export function PodiumBlocks({
  ranking,
  scores,
  className = "",
}: {
  ranking: FiestaPlayer[];
  scores: Record<number, number>;
  className?: string;
}) {
  const podium = [ranking[1], ranking[0], ranking[2]];
  return (
    <div className={`fiesta-podium__blocks ${className}`}>
      {podium.map((p, i) =>
        p ? (
          <div key={p.id} className={`fiesta-podium__col fiesta-podium__col--${Math.min(3, placeOf(ranking, scores, p.id))}`}>
            <PlayerTile player={p} />
            <h5><FitText>{p.name}</FitText></h5>
            <span className="btn btn--deco btn--xs">{(scores[p.id] ?? 0).toLocaleString("es-ES")}</span>
            <div className="fiesta-podium__block">{placeOf(ranking, scores, p.id)}</div>
          </div>
        ) : (
          <div key={i} className="fiesta-podium__col" />
        ),
      )}
    </div>
  );
}

/** Phones, while the TV shows something with a time (the countdown before
 *  a round, a result that moves on by itself): how long until it goes on */
export function PhaseCountdown({ label }: { label?: string }) {
  // (its bar eases over 0.25 s: one step each time, no need for more)
  const { left, gone } = usePhaseClock(250);
  const phaseMs = useFiestaStore((s) => s.phaseMs);
  if (!phaseMs || left <= 0) return null;
  return (
    <div className="fiesta-phone-clock fiesta-phone-clock--phase" role="timer">
      {label && <span className="fiesta-phone-clock__label">{label}</span>}
      <span className="fiesta-phone-clock__bar">
        <i style={{ transform: `translateX(${-Math.max(0, Math.min(100, gone * 100))}%)` }} />
      </span>
      <strong className="fiesta-phone-clock__secs">
        {Math.ceil(left / 1000)}
        <small>S</small>
      </strong>
    </div>
  );
}

/** While playing, the last seconds: the screen's edges glow red with each
 *  one (harder in the last 3), like the normal board. Short games: only
 *  their last third or so */
export function TimeAlarm() {
  // Only whole seconds matter here
  const deadline = useFiestaStore((s) => s.deadline);
  const left = Math.max(0, deadline - useSecondTicks(deadline));
  const phase = useFiestaStore((s) => s.phase);
  const phaseMs = useFiestaStore((s) => s.phaseMs);
  const secs = Math.ceil(left / 1000);
  const from = Math.min(10, Math.ceil((phaseMs / 1000) * 0.35));
  if (phase !== "play" || secs <= 0 || secs > from) return null;
  return (
    <div
      className={`time-alarm time-alarm--${secs <= 3 ? "last" : "soon"}`}
      key={secs}
      aria-hidden="true"
    />
  );
}

/** Phones: the time left while playing (a bar and the seconds) */
export function PhoneClock({ turn }: { turn?: { left: number; total: number } }) {
  const phase = usePhaseClock(250);
  // Games with turns show the turn's clock instead (one clock per screen)
  const left = turn ? Math.max(0, Math.min(turn.total, turn.left)) : phase.left;
  const gone = turn ? 1 - left / turn.total : phase.gone;
  const secs = Math.ceil(left / 1000);
  const state = gone > 0.75 ? "late" : gone > 0.4 ? "mid" : "";
  return (
    <div className={`fiesta-phone-clock ${state ? `is-${state}` : ""}`} role="timer" aria-label={`${secs} s`}>
      <span className="fiesta-phone-clock__bar">
        <i style={{ transform: `translateX(${-Math.max(0, Math.min(100, gone * 100))}%)` }} />
      </span>
      <strong className="fiesta-phone-clock__secs">
        {secs}
        <small>S</small>
      </strong>
    </div>
  );
}

/** Together: the group's points (everyone's added up), as one score */
export function GroupPoints({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  const scores = useFiestaStore((s) => s.scores);
  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  return (
    <span className={`fiesta-tag fiesta-tag--hot fiesta-group-points ${className}`}>
      {t("fiesta.score.groupChip", { n: total.toLocaleString("es-ES") })}
    </span>
  );
}

/** When the round's clock starts (its letters have dropped in by then) */
export const roundStartsAt = () => {
  const s = useFiestaStore.getState();
  return s.phase === "play" ? s.deadline - s.phaseMs : 0;
};

/** A round begins: its letters drop in, as in the other modes (`startsAt`:
 *  when their own clock starts, for a game with several) */
export function useDropIn<E extends HTMLElement>(startsAt?: number) {
  const ref = useRef<E>(null);
  useLayoutEffect(() => {
    if (ref.current) dropTiles(ref.current.querySelectorAll<HTMLElement>(":scope > .selectedLetter"), startsAt ?? roundStartsAt());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ref;
}

/** Letter tiles (the board's) in a row */
export function Tiles({
  letters,
  size,
  className = "",
}: {
  letters: string[];
  size?: "sm" | "lg";
  className?: string;
}) {
  const ref = useDropIn<HTMLDivElement>();
  return (
    <div ref={ref} className={`selectedWord fiesta-tiles ${size ? `fiesta-tiles--${size}` : ""} ${className}`}>
      {letters.map((c, i) =>
        c ? (
          <span key={i} className="selectedLetter">
            {c}
          </span>
        ) : (
          <span key={i} className="selectedLetter hidden" aria-label="?">
            ?
          </span>
        ),
      )}
    </div>
  );
}

/** A word on a board (the app's word list piece) */
export function BoardWord({ word, shown, className = "" }: { word: string; shown: boolean; className?: string }) {
  return (
    <div className={`word ${shown ? "active" : ""} ${className}`}>
      <div className="wordLetters">
        {word.split("").map((c, i) => (
          <span key={i} className="letter">
            <span>{c}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** A word to guess as empty cells, with its first `shown` letters (the hints
 *  of DESORDEN and PALABRA MÁS LARGA) */
export function HintWord({ word, shown, className = "" }: { word: string; shown: number; className?: string }) {
  return (
    <div className={`word fiesta-hint-word ${className}`}>
      {word.split("").map((c, i) => (
        <span key={i} className={`letter ${i < shown ? "letter--hint" : ""}`}>
          <span>{i < shown ? c : ""}</span>
        </span>
      ))}
    </div>
  );
}

/** No main screen: what it would show, on the phones */
export const usePhones = () => useFiestaStore((s) => s.phones) || hostPlaysNow();

/** This device's player (phones) */
export function useMe(): FiestaPlayer | null {
  const id = useGameStore((s) => s.playerId);
  const players = useFiestaStore((s) => s.players);
  const name = useGameStore((s) => s.playerName);
  if (id === null) return null;
  return players.find((p) => p.id === id) ?? { id, name };
}

/** Where a player's points came from: chips, BABEL style */
export function ScoreChips({ o }: { o: PlayerOutcome | undefined }) {
  const { t } = useTranslation();
  const p = o?.parts;
  if (!p || p.total <= 0) return null;
  return (
    <div className="fiesta-chips fiesta-chips--score">
      {p.speed > 0 && <span className="fiesta-chip">{t("fiesta.score.speed", { n: p.speed })}</span>}
      {p.streak > 1 && <span className="fiesta-chip">{t("fiesta.score.streakX", { n: p.streak.toFixed(1) })}</span>}
      {p.round > 1 && <span className="fiesta-chip">×{p.round}</span>}
      {p.comeback > 0 && <span className="fiesta-chip">{t("fiesta.score.comeback", { n: p.comeback })}</span>}
    </div>
  );
}

/**
 * A board like a normal LEXIO round (the same word list), without the
 * input: letters on top, the words to find under them, with who found
 * each one. `found`: word → player id (or just the words).
 */
function FiestaBoardView({
  board,
  found,
  letters,
  tiles,
  size,
  reveal = false,
  className = "",
}: {
  board: string[];
  /** After the game: the words nobody found show too (in another look) */
  reveal?: boolean;
  found: Record<string, number> | string[];
  letters?: string[];
  /** Instead of `letters` (tiles with their own looks) */
  tiles?: React.ReactNode;
  size?: "lg";
  className?: string;
}) {
  const players = useFiestaStore((s) => s.players);
  // The hint letters the host gave (the gift letter, after a while without
  // a word, every few words: see modes/fiesta/hints)
  const hints = useFiestaStore((s) => s.play.hints?.shown);
  // Phones: yours look like yours, the rest's like someone else's (as in
  // INFINITO's rooms: the list marks those whose name isn't yours, so yours
  // carry no name)
  const me = useMe();
  const byWord = Array.isArray(found) ? null : found;
  const list = Array.isArray(found) ? new Set(found) : null;
  const words: Word[] = board.map((w) => {
    const who = byWord ? players.find((p) => p.id === byWord[w]) : undefined;
    const mine = !!me && byWord?.[w] === me.id;
    return {
      word: w,
      guessed: byWord ? byWord[w] !== undefined : !!list?.has(w),
      guessedByName: mine ? undefined : who?.name,
    };
  });
  return (
    <div className={`fiesta-lexio ${size ? `fiesta-lexio--${size}` : ""} ${className}`}>
      {(tiles || letters) && <div className="fiesta-lexio__letters">{tiles ?? <Tiles letters={letters!} />}</div>}
      <WordList
        words={words}
        playerName=""
        percentage={0}
        gameMechanics={NO_MECHANICS}
        SHOW_LETTERS_PERCENTAGE={100}
        revealedWords={reveal ? board : undefined}
        hints={hints}
        fill={size === "lg"}
        finder={
          size === "lg" && byWord
            ? (w) => {
                const who = players.find((p) => p.id === byWord[w]);
                return who ? <PlayerTile player={who} /> : null;
              }
            : undefined
        }
      />
    </div>
  );
}

/** (memo: the games redraw several times a second for their clocks; the
 *  board only changes when a word is found) */
export const FiestaBoard = memo(FiestaBoardView);

const FLAG_COLORS = ["#f85091", "#ffcc1f", "#1dffee", "#1ae940", "#c88efe", "#ff9d3d", "#fff6dc"];

/** Confetti: always falling behind the main screen's box, or `once` over it */
function ConfettiView({ pieces = 90, party = false, once = false }: { pieces?: number; party?: boolean; once?: boolean }) {
  return (
    <div className={`fiesta-confetti ${party ? "fiesta-confetti--party" : ""} ${once ? "fiesta-confetti--once" : ""}`} aria-hidden="true">
      {/* The end: a blast of confetti from the middle first */}
      {party &&
        Array.from({ length: 36 }, (_, i) => {
          const a = (i / 36) * Math.PI * 2;
          const d = 30 + ((i * 17) % 25);
          return (
            <b
              key={`b${i}`}
              style={
                {
                  "--c": FLAG_COLORS[i % FLAG_COLORS.length],
                  "--x": `${(Math.cos(a) * d).toFixed(1)}vw`,
                  "--y": `${(Math.sin(a) * d * 0.8).toFixed(1)}vh`,
                  "--r": `${(i * 47) % 720}deg`,
                  animationDelay: `${(i % 6) * 40}ms`,
                } as React.CSSProperties
              }
            />
          );
        })}
      {Array.from({ length: pieces }, (_, i) => {
        // Spread by a fixed pattern (same on every render)
        // Two of every three fall at the sides of the box (where they show)
        const side = (i * 37) % 16;
        const left = i % 3 === 0 ? (i * 37) % 100 : i % 2 ? side : 100 - side - 1;
        const delay = once ? (i * 0.37) % 1.4 : -((i * 1.7) % 12);
        const dur = once ? 2.4 + ((i * 13) % 7) * 0.22 : 9 + ((i * 13) % 7);
        const size = 0.5 + ((i * 7) % 5) * 0.12;
        return (
          <i
            key={i}
            style={
              {
                left: `${left}%`,
                animationDelay: `${delay}s`,
                animationDuration: `${dur}s`,
                "--c": FLAG_COLORS[i % FLAG_COLORS.length],
                "--s": `${size}rem`,
                "--sway": `${((i * 29) % 7) - 3}rem`,
                borderRadius: i % 3 === 0 ? "50%" : "0.125rem",
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

/** (memo: the same pieces on every redraw of the screen behind them) */
export const Confetti = memo(ConfettiView);

/** What «continue» says now (main screen and the phone with the remote) */
/** Numbers some rules quote from this round (PATATA's goal) */
export function useExplainParams(): Record<string, unknown> {
  const goal = useFiestaStore((s) => (s.round as { goal?: number } | null)?.goal);
  // (no main screen: the texts that name it have their own, `…_phones`)
  const phones = useFiestaStore((s) => s.phones);
  return { goal: goal ?? "", ...(phones ? { context: "phones" } : {}) };
}

/** A rule's step number: a cream tile, big enough to read */
export function StepNumber({ n }: { n: number }) {
  return <span className="fiesta-stepnum">{n}</span>;
}

export function useContinueLabel(): string {
  const { t } = useTranslation();
  const phase = useFiestaStore((s) => s.phase);
  const roundNo = useFiestaStore((s) => s.roundNo);
  const rounds = useFiestaStore((s) => s.rounds);
  const isLast = useFiestaStore((s) => s.index >= s.plan.length - 1);
  const practice = useFiestaStore((s) => s.practice);
  if (phase === "result" && practice) return t("fiesta.practice.back");
  if (phase === "roulette") return t("fiesta.tv.playShort");
  if (phase === "explain") return t("fiesta.tv.play");
  if (phase === "score") return isLast ? t("fiesta.tv.toPodium") : t("fiesta.tv.nextGame");
  return roundNo + 1 >= rounds ? t("fiesta.tv.lastRoundGo") : t("fiesta.tv.nextRound", { n: roundNo + 1, total: rounds });
}

/** Each game's own colour (the roulette's pick, so it isn't pink on pink) */
const GAME_COLORS: Record<string, string> = {
  existe: "var(--clr-win)",
  intrusa: "var(--clr-accent-primary)",
  desorden: "var(--clr-still)",
  rellena: "var(--clr-babel)",
  sinLaE: "var(--clr-mirrored)",
  correcta: "var(--clr-tip)",
  memoriza: "var(--clr-babel)",
  enOrden: "var(--clr-win)",
  bailan: "var(--clr-mirrored)",
  patata: "var(--clr-accent-primary)",
  masLarga: "var(--clr-still)",
  tictac: "var(--clr-tip)",
  mentira: "var(--clr-lose-dim)",
  compartir: "var(--clr-accent-terciary)",
  pesca: "var(--clr-win)",
  ahorcado: "var(--clr-lose)",
  destapa: "var(--clr-tip)",
  escalera: "var(--clr-still)",
  lexidle: "var(--clr-win)",
  parejas: "var(--clr-mirrored)",
  unica: "var(--clr-accent-primary)",
  telepatia: "var(--clr-babel)",
  farol: "var(--clr-tip)",
  derrumbe: "var(--clr-mirrored)",
  falso: "var(--clr-lose-dim)",
  sopa: "var(--clr-babel)",
  cuenta: "var(--clr-still)",
  abecedario: "var(--clr-mirrored)",
  gritos: "var(--clr-accent-primary)",
  diez: "var(--clr-win)",
};
export const gameColor = (game: string) => GAME_COLORS[game] ?? "var(--clr-accent-primary)";

/** The player with the remote: a little crown on their tile */
export function Crown({ className = "" }: { className?: string }) {
  return (
    <span className={`fiesta-crown ${className}`} aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" />
      </svg>
    </span>
  );
}

/** This game's twist (see FiestaMod): a hot tag with its name, and what it
 *  does under it when `desc` */
/** A practice round is on: it scores nothing */
export function PracticeTag({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  const on = useFiestaStore((s) => s.practice && (s.phase === "play" || s.phase === "result"));
  if (!on) return null;
  return <span className={`fiesta-tag fiesta-tag--pink fiesta-practice ${className}`}>{t("fiesta.practice.tag")}</span>;
}

export function ModTag({ desc = false, className = "" }: { desc?: boolean; className?: string }) {
  const { t } = useTranslation();
  const mod = useFiestaStore((s) => s.mod);
  if (!mod) return null;
  return (
    <span className={`fiesta-mod ${desc ? "fiesta-mod--desc" : ""} ${className}`}>
      <span className="fiesta-mod__label">{t("fiesta.mod.label")}</span>
      <b className="fiesta-mod__name">{t(`fiesta.mod.${mod}.name`)}</b>
      {desc && <small className="fiesta-mod__desc">{t(`fiesta.mod.${mod}.desc`)}</small>}
    </span>
  );
}

/** How long a reaction floats on the TV */
const REACTION_MS = 2600;

/**
 * The TV: the phones' reactions float up from the bottom, each with its
 * sender's name in their colour. Only the ones sent after it showed up.
 */
export function ReactionsLayer() {
  const reactions = useFiestaStore((s) => s.reactions);
  const players = useFiestaStore((s) => s.players);
  const seenRef = useRef<number | null>(null);
  // (each batch leaves on its own timer: a new reaction mustn't keep the
  // earlier ones on screen)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const [floating, setFloating] = useState<{ n: number; e: number; name: string; color: string; x: number }[]>([]);
  useEffect(() => {
    const list = reactions ?? [];
    const lastN = list[list.length - 1]?.n ?? 0;
    // (the first time: what was already there doesn't float)
    if (seenRef.current === null || lastN < seenRef.current) {
      seenRef.current = lastN;
      return;
    }
    const fresh = list.filter((r) => r.n > seenRef.current!);
    if (!fresh.length) return;
    seenRef.current = lastN;
    const added = fresh.map((r) => ({
      n: r.n,
      e: r.e,
      name: players.find((p) => p.id === r.from)?.name ?? "",
      color: playerColor(players, r.from),
      x: 8 + Math.random() * 84,
    }));
    setFloating((cur) => [...cur, ...added].slice(-16));
    timers.current.push(
      setTimeout(() => setFloating((cur) => cur.filter((f) => !added.some((a) => a.n === f.n))), REACTION_MS),
    );
  }, [reactions, players]);
  if (!floating.length) return null;
  return (
    <div className="fiesta-reactions" aria-hidden="true">
      {floating.map((f) => (
        <span key={f.n} className="fiesta-reaction" style={{ left: `${f.x}%`, "--pc": f.color } as React.CSSProperties}>
          <span className="fiesta-reaction__emoji">{REACTIONS[f.e]}</span>
          <small className="fiesta-reaction__name">{f.name}</small>
        </span>
      ))}
    </div>
  );
}

/** A phone: emojis for the TV (between games) */
export function ReactBar() {
  const { t } = useTranslation();
  const phones = useFiestaStore((s) => s.phones);
  return (
    <div className="fiesta-react" role="group" aria-label={t("fiesta.phone.react", phones ? { context: "phones" } : {})}>
      {REACTIONS.map((emoji, i) => (
        <button key={i} type="button" className="fiesta-react__btn" onClick={() => sendFiestaAction({ type: "react", emoji: i })}>
          {emoji}
        </button>
      ))}
    </div>
  );
}
