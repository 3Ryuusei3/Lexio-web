/** FIESTA on the main screen (the room's host): the show everyone watches */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import useFiestaStore from "../../store/useFiestaStore";
import { BabelTileCard } from "../../atoms/BabelCard";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { advanceFiesta, changeGameFiesta, chooseGameFiesta, giveCaptainFiesta, practiceFiesta, stopPracticeFiesta } from "../../modes/fiesta/controller";
import { canChangeGame, waitingForPick } from "../../modes/fiesta/engine";
import { GAMES } from "../../modes/fiesta/registry";
import { FINAL_ROUND, LAST_GAME } from "../../modes/fiesta/scoring";
import type { FiestaGameId } from "../../modes/fiesta/types";
import { GAME_VIEWS, explainSteps } from "./games";
import { explainArt } from "./explainArt";
import {
  Crown,
  Fuse,
  GroupPoints,
  ModTag,
  PlayerTile,
  ReactionsLayer,
  RoundClock,
  ScoreChips,
  TimeAlarm,
  gameColor,
  playerColor,
  useContinueLabel,
  PracticeTag,
  useExplainParams,
} from "./parts";
import FiestaGrid from "./FiestaGrid";
import { ScoreTv } from "./FiestaScore";
import TvFrame from "./TvFrame";
import FiestaPodium from "./FiestaPodium";
import FitText from "../../atoms/FitText";
import KickButton from "../../atoms/KickButton";
import WordListDisplay from "../../atoms/WordListDisplay";
import type Word from "../../types/Word";
import { sfx } from "../../utils/sfx";

/** The party so far: one dot per game, and the rounds of this one */
/** «JUEGO 3 / 10» and a dot per game of the party */
function GameProgress({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  const index = useFiestaStore((s) => s.index);
  const plan = useFiestaStore((s) => s.plan);
  const trial = useFiestaStore((s) => s.trial);
  // By hand nobody knows yet what the next ones are
  const hand = useFiestaStore((s) => s.choose === "hand" && !s.trial);
  return (
    <div className={`fiesta-progress ${className}`}>
      {trial && <span className="fiesta-tag fiesta-tag--hot">{t("fiesta.tv.trial")}</span>}
      <span className="fiesta-progress__label">
        {t("fiesta.tv.gameOf", {
          n: Math.min(index + 1, plan.length),
          total: plan.length,
        })}
      </span>
      <div className="fiesta-progress__dots">
        {plan.map((g, i) => (
          <span
            key={i}
            className={`fiesta-progress__dot ${i < index ? "is-done" : ""} ${i === index ? "is-now" : ""} ${
              GAMES[g].kind === "long" && (!hand || i < index) ? "is-long" : ""
            }`}
          />
        ))}
      </div>
    </div>
  );
}

function TopBar() {
  const { t } = useTranslation();
  const index = useFiestaStore((s) => s.index);
  const plan = useFiestaStore((s) => s.plan);
  const list = useFiestaStore((s) => s.list);
  const game = useFiestaStore((s) => s.game);
  const team = useFiestaStore((s) => s.team);
  const phase = useFiestaStore((s) => s.phase);
  const roundNo = useFiestaStore((s) => s.roundNo);
  const rounds = useFiestaStore((s) => s.rounds);
  const inGame = !!game && phase !== "roulette";
  const lastGame = index >= plan.length - 1;
  const finalRound = rounds > 1 && roundNo >= rounds;
  const scoring = inGame && team === "todos";
  const groupName = useRoomRealtimeStore((s) => s.room?.name || "");
  return (
    <header className="fiesta-tv__bar">
      {groupName && <span className="fiesta-tag fiesta-tag--hot">{groupName}</span>}
      {phase === "roulette" ? <RouletteTags /> : <GameProgress />}
      {inGame && rounds > 1 && (
        <div className="fiesta-progress fiesta-progress--rounds">
          <span className="fiesta-progress__label">{t("fiesta.tv.roundOf", { n: roundNo, total: rounds })}</span>
          <div className="fiesta-progress__dots">
            {Array.from({ length: rounds }, (_, i) => (
              <span
                key={i}
                className={`fiesta-progress__dot ${i < roundNo - 1 ? "is-done" : ""} ${i === roundNo - 1 ? "is-now" : ""}`}
              />
            ))}
          </div>
        </div>
      )}
      <span className="fiesta-tv__spacer" />
      {scoring && lastGame && (
        <span className="fiesta-tag fiesta-tag--hot">{t("fiesta.tv.double", { n: LAST_GAME })}</span>
      )}
      {scoring && finalRound && (
        <span className="fiesta-tag fiesta-tag--hot">{t("fiesta.tv.finalRound", { n: FINAL_ROUND })}</span>
      )}
      {inGame && <ModTag />}
      <PracticeTag />
      <StopPractice />
      {inGame && <span className="fiesta-tag">{t(`fiesta.team.${team}`)}</span>}
      {list === "juntos" && <GroupPoints />}
    </header>
  );
}

/** During a practice round: cut it, back to the rules */
function StopPractice() {
  const { t } = useTranslation();
  const on = useFiestaStore((s) => s.practice && s.phase === "play");
  if (!on) return null;
  return (
    <button type="button" className="btn btn--xs btn--ghost fiesta-stop-practice" onClick={() => stopPracticeFiesta()}>
      {t("fiesta.practice.stopPractice")}
    </button>
  );
}

function PlayersStrip({ label, column = false }: { label?: string; column?: boolean }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const phase = useFiestaStore((s) => s.phase);
  const answers = useFiestaStore((s) => s.play.answers);
  const ready = useFiestaStore((s) => s.ready);
  const scores = useFiestaStore((s) => s.scores);
  const streaks = useFiestaStore((s) => s.streaks);
  const list = useFiestaStore((s) => s.list);
  const long = useFiestaStore((s) => (s.game ? GAMES[s.game].kind === "long" : false));
  const captain = useFiestaStore((s) => s.captain);
  // The roulette's column: by ranking (together there's no ranking)
  const byRank = column && list !== "juntos";
  const ranked = byRank ? [...players].sort((a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0)) : players;
  const placeOf = (id: number) => 1 + players.filter((q) => (scores[q.id] ?? 0) > (scores[id] ?? 0)).length;
  return (
    <div className={`fiesta-strip ${column ? "fiesta-strip--column" : ""}`}>
      {label && <span className="fiesta-strip__label">{label}</span>}
      {ranked.map((p) => {
        const done = phase === "play" ? !long && !!answers[p.id] : phase === "explain" ? ready.includes(p.id) : false;
        const status =
          phase === "play" && !long
            ? done
              ? t("fiesta.tv.ready")
              : t("fiesta.tv.thinking")
            : phase === "explain"
              ? done
                ? t("fiesta.tv.ready")
                : t("fiesta.tv.reading")
              : list === "juntos"
                ? ""
                : String(scores[p.id] ?? 0);
        const streak = streaks[p.id] ?? 0;
        return (
          <div
            key={p.id}
            className={`player-row fiesta-strip__p ${done ? "is-ready" : ""} ${
              byRank && placeOf(p.id) <= 3 && (scores[p.id] ?? 0) > 0 ? `player-row--p${placeOf(p.id)}` : ""
            }`}
          >
            {byRank && <span className="fiesta-strip__place">{placeOf(p.id)}.º</span>}
            {/* Tap someone else: they get the remote (the host left, or
                isn't answering) */}
            <button
              type="button"
              className="fiesta-strip__avatar"
              disabled={p.id === captain}
              title={p.id === captain ? undefined : t("fiesta.tv.giveCaptain", { name: p.name })}
              onClick={() => giveCaptainFiesta(p.id)}
            >
              <PlayerTile player={p} />
              {p.id === captain && <Crown />}
            </button>
            <div className="fiesta-strip__text">
              <h5><FitText>{p.name}</FitText></h5>
              {status && <small>{status}</small>}
            </div>
            {streak >= 2 && list !== "juntos" && (
              <span className="fiesta-streak" title={t("fiesta.score.streak")}>
                ×{streak}
              </span>
            )}
            {/* The main screen takes someone out (on hover; not mid-game) */}
            {phase !== "play" && (
              <span className="fiesta-strip__kick">
                <KickButton playerId={p.id} name={p.name} />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Height of a name on the reel (rem) */
const REEL_ITEM = 4.25;
// Fast at first (a name every 45 ms), then 3 s slowing down to the pick
const REEL_SPIN_MS = 45;
const REEL_STOP_MS = 3000;

/**
 * The slot machine: names go round fast; when it's stopped, it slows down
 * name by name until the one picked sits in the middle.
 */
function Reel({
  options,
  pick,
  stopped,
}: {
  options: FiestaGameId[];
  pick: FiestaGameId;
  stopped: boolean;
}) {
  const { t } = useTranslation();
  const n = options.length;
  // Enough copies for a long spin and the slow end
  const copies = 14;
  const items = useMemo(() => Array.from({ length: n * copies }, (_, i) => options[i % n]), [options, n]);
  const [pos, setPos] = useState(0);
  const [settled, setSettled] = useState(false);
  const startRef = useRef(Date.now());
  const posRef = useRef(0);
  // The options come anew with every sync: compare them by content
  const key = options.join(",");
  const pickAt = options.indexOf(pick);
  useEffect(() => {
    let raf = 0;
    const move = (p: number) => {
      posRef.current = p;
      setPos(p);
    };
    if (!stopped) {
      setSettled(false);
      const tick = () => {
        // Constant speed, round and round (first copies only)
        move(((Date.now() - startRef.current) / REEL_SPIN_MS) % (n * 4));
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }
    // Stopped: slow down to the pick, a couple of turns ahead
    const from = posRef.current;
    // About a turn ahead: the ease-out starts as fast as the spin went
    let target = Math.floor(from) + n + 6;
    target += (pickAt - (target % n) + n) % n;
    const t0 = Date.now();
    const tick = () => {
      const k = Math.min(1, (Date.now() - t0) / REEL_STOP_MS);
      // Ease out (cubic): fast at first, crawling at the end
      move(from + (target - from) * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(tick);
      else setSettled(true);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stopped, pickAt, key, n]);
  const center = Math.round(pos);
  // A click each time a name passes the middle (at most one every 90 ms
  // while it spins fast), and a chime when it lands
  const lastClickRef = useRef(0);
  useEffect(() => {
    const now = Date.now();
    if (settled || now - lastClickRef.current < 90) return;
    lastClickRef.current = now;
    sfx("roulette", { volume: 0.5 });
  }, [center, settled]);
  useEffect(() => {
    if (settled) sfx("rouletteStop");
  }, [settled]);
  return (
    <div className={`fiesta-slot__panel ${settled ? "is-stopped" : ""}`}>
      <div className="fiesta-slot__track" style={{ transform: `translateY(${(2 - pos) * REEL_ITEM}rem)` }}>
        {items.map((g, i) =>
          settled && i === center ? (
            <span key={i} className="fiesta-slot__item">
              <span
                className="screen-ribbon fiesta-slot__pick"
                style={{ background: gameColor(g), "--len": t(`fiesta.games.${g}.name`).length } as React.CSSProperties}
              >
                {t(`fiesta.games.${g}.name`)}
              </span>
            </span>
          ) : (
            <span key={i} className={`fiesta-slot__item ${Math.abs(i - pos) < 0.5 ? "is-center" : ""}`}>
              {/* The one passing the middle wears its game's colour */}
              <span className="fiesta-slot__name" style={{ "--gc": gameColor(g) } as React.CSSProperties}>
                {t(`fiesta.games.${g}.name`)}
              </span>
            </span>
          ),
        )}
      </div>
    </div>
  );
}

/** The roulette's corner: what kind of party this is (and the group's tag,
 *  in the bar before it) */
function RouletteTags() {
  const { t } = useTranslation();
  const list = useFiestaStore((s) => s.list);
  return (
    <div className="fiesta-roulette__tags">
      <span className="fiesta-tag">{t(`fiesta.room.lists.${list}`)}</span>
    </div>
  );
}

function Roulette() {
  const { t } = useTranslation();
  const roulette = useFiestaStore((s) => s.roulette);
  const picker = useFiestaStore((s) => s.players.find((p) => p.id === s.roulette?.picker));
  if (!roulette) return null;
  const choosing = !!roulette.choices?.length && !roulette.stopped;
  return (
    <div className="fiesta-roulette">
      {/* Remontada: whoever is last picks one of two games */}
      {choosing && picker && (
        <div className="fiesta-chooser">
          <span className="fiesta-tag fiesta-tag--hot">{t("fiesta.tv.chooses", { name: picker.name })}</span>
          <div className="fiesta-chooser__games">
            {roulette.choices!.map((g, i) => (
              <span key={g} className="fiesta-chooser__item">
                {i > 0 && <small>{t("fiesta.tv.or")}</small>}
                <span className="screen-ribbon fiesta-chooser__game" style={{ background: gameColor(g) }}>
                  {t(`fiesta.games.${g}.name`)}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="fiesta-slot">
        <svg viewBox="0 0 24 24" className="fiesta-slot__arrow" aria-hidden="true">
          <path d="M5 3.5 20 12 5 20.5z" />
        </svg>
        <Reel options={roulette.options} pick={roulette.pick} stopped={roulette.stopped} />
        <svg viewBox="0 0 24 24" className="fiesta-slot__arrow" aria-hidden="true">
          <path d="M19 3.5 4 12l15 8.5z" />
        </svg>
      </div>
    </div>
  );
}

function Explain() {
  const { t } = useTranslation();
  const game = useFiestaStore((s) => s.game)!;
  const team = useFiestaStore((s) => s.team);
  const rounds = useFiestaStore((s) => s.rounds);
  const params = useExplainParams();
  const art = explainArt(game);
  return (
    <div className="fiesta-explain">
      <ModTag desc className="fiesta-explain__mod" />
      <p className="fiesta-explain__team">
        {t(`fiesta.teamExplain.${team}`)}
        {rounds > 1 && <span className="fiesta-tag fiesta-tag--hot">{t("fiesta.tv.rounds", { n: rounds })}</span>}
      </p>
      <div className="fiesta-explain__steps">
        {Array.from({ length: explainSteps(game) }, (_, i) => (
          <section key={i} className="babel-panel babel-panel--pink fiesta-step">
            <h2 className="babel-panel__label">{i + 1}</h2>
            <div className="fiesta-step__art">{art[i]}</div>
            <p>{t(`fiesta.games.${game}.explain.${i + 1}`, params)}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

/** Speed lines crossing behind the command (fixed pattern) */
const SPEED_LINES = [
  { top: 14, left: 4, w: 16, d: 0 },
  { top: 24, left: 70, w: 22, d: 0.15 },
  { top: 78, left: 8, w: 24, d: 0.3 },
  { top: 86, left: 64, w: 18, d: 0.05 },
  { top: 18, left: 38, w: 10, d: 0.4 },
  { top: 82, left: 40, w: 12, d: 0.22 },
];

/**
 * The command, WarioWare style: a pink band crossing the whole box with the
 * order on it, a yellow one under it with the hint, and speed lines behind
 */
function Order() {
  const { t } = useTranslation();
  const game = useFiestaStore((s) => s.game)!;
  const roundNo = useFiestaStore((s) => s.roundNo);
  const rounds = useFiestaStore((s) => s.rounds);
  const later = roundNo > 1;
  return (
    <div className="fiesta-order-screen fiesta-band-screen">
      {SPEED_LINES.map((l, i) => (
        <i
          key={i}
          className="fiesta-speedline"
          style={{ top: `${l.top}%`, left: `${l.left}%`, width: `${l.w}%`, animationDelay: `${l.d}s` }}
          aria-hidden="true"
        />
      ))}
      <div className="fiesta-band">
        <h1 className="fiesta-band__text">
          {later ? t("fiesta.tv.roundBig", { n: roundNo }) : t(`fiesta.games.${game}.command`)}
        </h1>
      </div>
      <div className="fiesta-band fiesta-band--hint">
        <span className="fiesta-band__text">
          {later
            ? roundNo >= rounds
              ? t("fiesta.tv.lastRound")
              : t("fiesta.tv.roundOf", { n: roundNo, total: rounds })
            : rounds > 1
              ? t("fiesta.tv.roundsHint", { n: rounds })
              : t(`fiesta.games.${game}.hint`)}
        </span>
      </div>
      {!later && <ModTag desc className="fiesta-order-mod" />}
    </div>
  );
}

function Result() {
  const { t } = useTranslation();
  const result = useFiestaStore((s) => s.result);
  const players = useFiestaStore((s) => s.players);
  const scores = useFiestaStore((s) => s.scores);
  const list = useFiestaStore((s) => s.list);
  const rounds = useFiestaStore((s) => s.rounds);
  const game = useFiestaStore((s) => s.game);
  const round = useFiestaStore((s) => s.round) as { board?: unknown[]; valid?: unknown[] } | null;
  const foundBy = useFiestaStore((s) => (s.play.x as { words?: Record<string, number> } | undefined)?.words);
  if (!result) return null;
  // What could have been found, like a room's lobby: a board game's whole
  // board (found ones with who), or the words that would have done
  const board =
    Array.isArray(round?.board) && typeof round.board[0] === "string" ? (round.board as string[]) : null;
  const answered = new Set(
    Object.values(result.players)
      .map((o) => o.label)
      .filter((l): l is string => !!l && !l.startsWith("fiesta.")),
  );
  const nameOf = (id?: number) => players.find((p) => p.id === id)?.name;
  const review: Word[] | null = board
    ? board.map((w) => ({ word: w, guessed: foundBy?.[w] !== undefined, guessedByName: nameOf(foundBy?.[w]) }))
    : game && COULD_HAVE.has(game) && Array.isArray(round?.valid)
      ? [...(round.valid as string[])]
          .sort((a, b) => a.length - b.length || a.localeCompare(b, "es"))
          // (MÁS LARGA: its longest ones, the dictionary has many)
          .slice(-24)
          .map((w) => ({ word: w, guessed: answered.has(w) }))
      : game && FOUND_WORDS.has(game) && Object.keys(foundBy ?? {}).length
        ? Object.keys(foundBy!)
            .sort((a, b) => a.length - b.length || a.localeCompare(b, "es"))
            .slice(-24)
            .map((w) => ({ word: w, guessed: true, guessedByName: nameOf(foundBy![w]) }))
        : null;
  // Many players: smaller cards, so they all fit beside the words
  const cardsZoom = review ? (players.length > 8 ? 0.6 : players.length > 4 ? 0.66 : 0.8) : 1;
  const juntos = result.team === "juntos";
  const showPoints = list !== "juntos";
  const right = players.filter((p) => result.players[p.id]?.ok).length;
  const nobody = right === 0;
  // The answer is the headline (green good news, red bad); the verdict under it
  const tone =
    result.revealTone === "good" ? "screen-ribbon--green" : result.revealTone === "bad" ? "screen-ribbon--pink" : "";
  // Together, rounds of a short game: how many got it (a long game's
  // verdict comes on its points screen)
  const verdict = juntos
    ? rounds > 1
      ? result.teamOk
        ? t("fiesta.result.teamRight", { n: right, total: players.length })
        : t("fiesta.result.teamWrong", { n: right, total: players.length })
      : null
    : nobody
      ? t("fiesta.result.nobody")
      : null;
  return (
    <div className="fiesta-result">
      {result.endKey && <span className="round-burst__ribbon fiesta-end-sign">{t(result.endKey)}</span>}
      <h2 className={`screen-ribbon fiesta-big-ribbon fiesta-reveal ${tone}`}>
        {result.revealWord ? t(result.revealKey, { word: result.revealWord }) : t("fiesta.result.points")}
      </h2>
      {verdict && (
        <span className={`fiesta-tag ${juntos && result.teamOk ? "fiesta-tag--green" : "fiesta-tag--ink"}`}>
          {verdict}
        </span>
      )}
      <div className={review ? "fiesta-result__split" : "fiesta-result__whole"}>
      <div className="fiesta-result__cards" style={{ zoom: cardsZoom }}>
        {players.map((p) => {
          const o = result.players[p.id];
          const label = o?.label ? (o.label.startsWith("fiesta.") ? t(o.label, o.labelVars) : o.label) : null;
          const how = o?.ok ? "right" : o?.ok === false ? "wrong" : "none";
          // (a game may say it its own way; `card`: shorter, beside the points)
          const said = t([
            ...(o?.ok ? [`fiesta.games.${game}.verdict.card`] : []),
            `fiesta.games.${game}.verdict.${how}`,
            `fiesta.result.${how}`,
          ]);
          return (
            <div
              key={p.id}
              className={`fiesta-pcard-slot ${o?.ok === false ? "is-wrong" : ""} ${o?.ok ? "is-right" : ""} ${o?.ok == null ? "is-none" : ""}`}
              style={{ "--pc": playerColor(players, p.id) } as React.CSSProperties}
            >
              {/* The player as a BABEL card: their colour round the edge
                  (a miss: the card goes dim) */}
              <BabelTileCard
                symbol={p.name.charAt(0)}
                name={p.name}
                desc={label ?? ""}
                tone="item"
                variant="tall"
                className="fiesta-pcard"
                kindLabel={said}
                extra={showPoints && o?.points ? <span className="fiesta-pcard__plus">+{o.points}</span> : undefined}
                footer={
                  showPoints ? (
                    <div className="fiesta-pcard__foot">
                      <ScoreChips o={o} />
                      <span className="fiesta-pcard__total">{scores[p.id] ?? 0}</span>
                    </div>
                  ) : undefined
                }
              />
            </div>
          );
        })}
      </div>
      {review && (
        <WordListDisplay
          lastLevelWords={review}
          columns={review.length > 12 ? 3 : 2}
          title={t(board ? "fiesta.result.board" : game && FOUND_WORDS.has(game) ? "fiesta.result.found" : "fiesta.result.couldHave")}
        />
      )}
      </div>
    </div>
  );
}

/** Games whose result lists other words that would have done */
const COULD_HAVE = new Set<FiestaGameId>(["sinLaE", "desorden", "masLarga", "unica"]);
/** …and the ones with no board that list what was written, and by whom */
const FOUND_WORDS = new Set<FiestaGameId>(["derrumbe", "tictac"]);

function Play() {
  const game = useFiestaStore((s) => s.game);
  const round = useFiestaStore((s) => s.round);
  if (!game || !round) return null;
  const { Tv } = GAME_VIEWS[game];
  return <Tv round={round} />;
}

/** The host's «continue» (the main screen has a mouse or a keyboard):
 *  after the roulette, the rules and each round. Enter / space too. */
function HostContinue() {
  const { t } = useTranslation();
  const hold = useFiestaStore((s) => s.hold);
  const label = useContinueLabel();
  const captain = useFiestaStore((s) => s.players.find((p) => p.id === s.captain));
  const phase = useFiestaStore((s) => s.phase);
  const waiting = useFiestaStore(waitingForPick);
  const canChange = useFiestaStore(canChangeGame);
  useEffect(() => {
    if (!hold || waiting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      // (another game of the grid, with the keyboard: that marks it)
      if (e.target instanceof Element && e.target.closest('.fiesta-grid__game[aria-pressed="false"]')) return;
      e.preventDefault();
      advanceFiesta();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hold, waiting]);
  if (!hold) return null;
  return (
    <div className="fiesta-continue-wrap">
      <div className="fiesta-continue-row">
        {/* From the rules: not this one, another game */}
        {canChange && (
          <button type="button" className="btn btn--ghost fiesta-continue fiesta-continue--practice" onClick={() => changeGameFiesta()}>
            {t("fiesta.tv.changeGame")}
          </button>
        )}
        {/* From the rules: try a round first (it scores nothing) */}
        {phase === "explain" && (
          <button type="button" className="btn fiesta-continue fiesta-continue--practice" onClick={() => practiceFiesta()}>
            {t("fiesta.practice.try")}
          </button>
        )}
        <button type="button" className="btn btn--lose fiesta-continue" disabled={waiting} onClick={() => advanceFiesta()}>
          {label}
          <span className="fiesta-continue__key" aria-hidden="true">
            ⏎
          </span>
        </button>
      </div>
      {/* Who moves it on from their phone */}
      {captain && (
        <small className="fiesta-continue__captain">
          {t(waiting ? "fiesta.tv.whichSub" : "fiesta.tv.captain", { name: captain.name })}
        </small>
      )}
    </div>
  );
}

/** The ribbon on the box's top edge: what's on now */
function useRibbon(): string | null {
  const { t } = useTranslation();
  const phase = useFiestaStore((s) => s.phase);
  const game = useFiestaStore((s) => s.game);
  const hand = useFiestaStore((s) => !!s.roulette?.hand);
  if (phase === "roulette") return t(hand ? "fiesta.tv.pickGame" : "fiesta.tv.roulette");
  if (phase === "idle" || !game) return t("modes.fiesta");
  return t(`fiesta.games.${game}.name`);
}

export default function FiestaTv() {
  const { t } = useTranslation();
  const phase = useFiestaStore((s) => s.phase);
  const game = useFiestaStore((s) => s.game);
  const ribbon = useRibbon();
  const hand = useFiestaStore((s) => s.phase === "roulette" && !!s.roulette?.hand);
  const long = game ? GAMES[game].kind === "long" : false;
  if (phase === "podium") return <FiestaPodium tv />;
  return (
    <TvFrame className={`fiesta-tv--${phase} ${hand ? "fiesta-tv--grid" : ""}`} ribbon={ribbon}>
      <TopBar />
      <main className="fiesta-tv__stage">
        {phase === "idle" ? null : hand ? (
          <FiestaGrid onPick={chooseGameFiesta} sound />
        ) : phase === "roulette" ? (
          // The players on the right (the button under it stays put)
          <div className="fiesta-roulette-layout">
            <Roulette />
            <PlayersStrip column />
          </div>
        ) : phase === "explain" ? (
          <Explain />
        ) : phase === "order" ? (
          <Order />
        ) : phase === "play" ? (
          <Play />
        ) : phase === "score" ? (
          <ScoreTv />
        ) : (
          <Result />
        )}
      </main>
      <footer className="fiesta-tv__foot">
        {/* (AHORCADO: no clock for the game, only its turns) */}
        {phase === "play" && !(game && GAMES[game].noClock) && (long ? <RoundClock /> : <Fuse />)}
        <TimeAlarm />
        <div className="fiesta-tv__foot-row">
          {phase === "roulette" && <GameProgress className="fiesta-progress--foot" />}
          {/* (the points screen lists everyone already: with many players
              the strip wrapped past the bottom) */}
          {phase !== "roulette" && phase !== "score" && (
            <PlayersStrip label={phase === "explain" ? t("fiesta.tv.areReady") : undefined} />
          )}
          <HostContinue />
        </div>
      </footer>
      <ReactionsLayer />
    </TvFrame>
  );
}
