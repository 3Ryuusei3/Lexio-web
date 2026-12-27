/** FIESTA on a player's phone: only what this player needs right now */
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import closeIcon from "../../assets/close.svg";

import useFiestaStore from "../../store/useFiestaStore";
import { useNavigate } from "react-router-dom";
import { requestExit } from "../../utils/leaveToHome";
import RoomCodeButton from "../../atoms/RoomCodeButton";
import { IN_A_GAME } from "../../modes/fiesta/types";
import { myPlayerId, sendFiestaAction } from "../../modes/fiesta/room";
import { GAME_VIEWS, explainSteps } from "./games";
import type { FiestaGameId } from "../../modes/fiesta/types";
import {
  Crown,
  ModTag,
  PhaseCountdown,
  PhoneClock,
  PlayerTile,
  ReactBar,
  ReactionsLayer,
  ScoreChips,
  TimeAlarm,
  gameColor,
  PracticeTag,
  StepNumber,
  useContinueLabel,
  useExplainParams,
  useMe,
  usePhones,
} from "./parts";
import { useReview } from "./review";
import Whose from "./Whose";
import WordListDisplay from "../../atoms/WordListDisplay";
import { canChangeGame, canReplay, waitingForPick } from "../../modes/fiesta/engine";
import { GAMES } from "../../modes/fiesta/registry";
import { AHORCADO_TURN_MS } from "../../modes/fiesta/games4";
import { ESCALERA_TURN_MS, LEXIDLE_GUESS_MS } from "../../modes/fiesta/games5";
import { farolPhaseMs, type FarolPhase } from "../../modes/fiesta/games6";
import { TICTAC_ORDER_MS, TICTAC_SHOW_MS } from "../../modes/fiesta/games7";
import { falsoPhaseMs, type FalsoX } from "../../modes/fiesta/games8";
import { useElapsed } from "./games2";
import { TypingContext, keepsKeyboard, openFiestaKeyboard, typesIn } from "./WordEntry";
import KeyboardReserve from "../../atoms/KeyboardReserve";
import useMobileLayout from "../../hooks/useMobileLayout";
import { Reel } from "./FiestaReel";
import FiestaGrid from "./FiestaGrid";
import { ScorePhone } from "./FiestaScore";
import FiestaPodium from "./FiestaPodium";
import { FiestaOptions, FiestaOptionsButton, OfflineNotice, controlParty, useCanControl } from "./FiestaOptions";
import FitText from "../../atoms/FitText";
import { autoKeyboard, primeMobileKeyboard, releaseMobileKeyboard } from "../../utils/mobileKeyboard";

/** Inside a tap that starts a game or its next round: the keyboard comes up
 *  now, ready for it (iOS only opens it with a tap) */
function primeForTyping() {
  if (typesIn(useFiestaStore.getState(), myPlayerId() ?? undefined)) primeMobileKeyboard();
}
/** A window opens over the game: the keyboard would cover it. Closing it (a
 *  tap) brings it back */
const hideKeyboard = () => (document.activeElement as HTMLElement | null)?.blur();
function backToTyping() {
  if (keepsKeyboard(useFiestaStore.getState(), myPlayerId() ?? undefined)) openFiestaKeyboard();
}

type TurnX = { turnAt?: number; at?: number; turn?: number | null; phase?: FarolPhase | "tic" | "tac" | FalsoX["phase"] };
/** Games with turns: the phone's top bar is the turn's clock, not the
 *  game's (one clock per screen; the TV keeps the game's) */
const TURN_CLOCK: Partial<Record<FiestaGameId, { ms: number | ((x: TurnX | undefined) => number); at: (x: TurnX | undefined) => number | null }>> = {
  ahorcado: { ms: AHORCADO_TURN_MS, at: (x) => (x?.turn != null ? (x.turnAt ?? 0) : null) },
  escalera: { ms: ESCALERA_TURN_MS, at: (x) => (x?.turn != null ? (x.turnAt ?? 0) : null) },
  lexidle: { ms: LEXIDLE_GUESS_MS, at: (x) => x?.at ?? 0 },
  farol: { ms: (x) => farolPhaseMs(x?.phase as FarolPhase | undefined), at: (x) => x?.at ?? 0 },
  tictac: { ms: (x) => (x?.phase === "tac" ? TICTAC_SHOW_MS : TICTAC_ORDER_MS), at: (x) => x?.at ?? 0 },
  falso: { ms: (x) => falsoPhaseMs((x as FalsoX | undefined)?.phase), at: (x) => x?.at ?? 0 },
};

function TurnClock({ game }: { game: FiestaGameId }) {
  const elapsed = useElapsed(250);
  const x = useFiestaStore((s) => s.play.x as TurnX | undefined);
  const def = TURN_CLOCK[game]!;
  const at = def.at(x);
  const total = typeof def.ms === "function" ? def.ms(x) : def.ms;
  // Between turns (passing it on): a full bar
  return <PhoneClock turn={{ left: at === null ? total : at + total - elapsed, total }} />;
}

function LookAtTv({ sub }: { sub?: string }) {
  const { t } = useTranslation();
  const phones = usePhones();
  // (nowhere to look at: only what goes on)
  if (phones)
    return (
      <div className="fiesta-phone__center">
        <section className="babel-panel babel-panel--pink fiesta-phone__look">
          <p>{t("modes.fiesta")}</p>
        </section>
        {sub && <p className="fiesta-phone__ask">{sub}</p>}
      </div>
    );
  return (
    <div className="fiesta-phone__center">
      <section className="babel-panel babel-panel--pink fiesta-phone__look">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="fiesta-tv-icon">
          <rect x="2.5" y="4" width="19" height="13" rx="2.5" />
          <path d="M8 21h8M12 17v4" />
        </svg>
        <p>{t("fiesta.phone.lookTv")}</p>
      </section>
      {sub && <p className="fiesta-phone__ask">{sub}</p>}
    </div>
  );
}

function Roulette() {
  const { t } = useTranslation();
  const me = useMe();
  const roulette = useFiestaStore((s) => s.roulette);
  const captain = useFiestaStore((s) => s.players.find((p) => p.id === s.captain));
  const picker = useFiestaStore((s) => s.players.find((p) => p.id === s.roulette?.picker));
  const phones = usePhones();
  // By hand: the grid on the phone with the remote; the rest, who's picking
  if (roulette?.hand) {
    if (captain && captain.id === me?.id)
      return <FiestaGrid onPick={(game) => sendFiestaAction({ type: "stopRoulette", game })} />;
    return (
      <LookAtTv
        sub={
          roulette.stopped
            ? t("fiesta.tv.nowGame", { game: t(`fiesta.games.${roulette.pick}.name`) })
            : captain && t("fiesta.phone.picking", { name: captain.name })
        }
      />
    );
  }
  // (no main screen: the reel spins on every phone, over whoever stops it)
  const reel = phones && roulette && (
    <div className="fiesta-phone__reel">
      <Reel options={roulette.options} pick={roulette.pick} stopped={roulette.stopped} />
    </div>
  );
  if (!roulette || roulette.stopped || roulette.picker !== me?.id)
    return reel ? (
      <div className="fiesta-phone__center">
        {reel}
        {!roulette?.stopped && picker && (
          <p className="fiesta-phone__ask">{t(roulette?.choices?.length ? "fiesta.tv.chooses" : "fiesta.phone.stops", { name: picker.name })}</p>
        )}
      </div>
    ) : (
      <LookAtTv />
    );
  // Remontada: last in points, they pick one of two games
  if (roulette.choices?.length) {
    return (
      <div className="fiesta-phone__center">
        <p className="fiesta-phone__ask">{t("fiesta.phone.youChoose")}</p>
        <div className="fiesta-choose">
          {roulette.choices.map((g) => (
            <button
              key={g}
              type="button"
              className="screen-ribbon fiesta-choose__btn"
              style={{ background: gameColor(g) }}
              onClick={() => sendFiestaAction({ type: "stopRoulette", game: g })}
            >
              {t(`fiesta.games.${g}.name`)}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="fiesta-phone__center">
      {reel}
      <p className="fiesta-phone__ask">{t("fiesta.phone.youPick")}</p>
      <button
        type="button"
        className="fiesta-stop"
        onClick={() => sendFiestaAction({ type: "stopRoulette" })}
      >
        {t("fiesta.phone.stop")}
      </button>
    </div>
  );
}

function Explain() {
  const { t } = useTranslation();
  const me = useMe();
  const game = useFiestaStore((s) => s.game)!;
  const ready = useFiestaStore((s) => s.ready);
  const players = useFiestaStore((s) => s.players.length);
  const team = useFiestaStore((s) => s.team);
  const params = useExplainParams();
  const imReady = !!me && ready.includes(me.id);
  const steps = explainSteps(game);
  return (
    <>
      <ModTag desc />
      {/* Together or each for themselves (the TV says it too) */}
      <p className="fiesta-phone__team">
        <span className={`fiesta-tag ${team === "juntos" ? "fiesta-tag--team" : ""}`}>{t(`fiesta.team.${team}`)}</span>
      </p>
      <section className="babel-panel babel-panel--pink fiesta-phone__role">
        <h2 className="babel-panel__label">{t("fiesta.phone.yourRole")}</h2>
        {Array.from({ length: steps }, (_, i) => (
          <p key={i}>
            <StepNumber n={i + 1} />
            {t(`fiesta.games.${game}.role.${i + 1}`, params)}
          </p>
        ))}
      </section>
      <div className="fiesta-phone__bottom">
        <small>{t("fiesta.phone.readyCount", { n: ready.length, total: players })}</small>
        <button
          type="button"
          className="btn btn--lose"
          disabled={imReady}
          onClick={() => {
            // (this tap opens the keyboard for the game, ready when it starts)
            primeForTyping();
            sendFiestaAction({ type: "ready" });
          }}
        >
          {imReady ? t("fiesta.phone.waitingOthers") : t("fiesta.phone.understood")}
        </button>
      </div>
    </>
  );
}

function Play() {
  const me = useMe();
  const game = useFiestaStore((s) => s.game);
  const round = useFiestaStore((s) => s.round);
  const mine = useFiestaStore((s) => (me ? s.play.answers[me.id]?.value ?? null : null));
  if (!game || !round || !me) return <LookAtTv />;
  const { Phone } = GAME_VIEWS[game];
  return (
    <Phone
      round={round}
      mine={mine}
      meId={me.id}
      send={(value) => sendFiestaAction({ type: "answer", value })}
    />
  );
}

/** Before each round (a moment, on the TV): get ready, and how long */
function Order() {
  const { t } = useTranslation();
  const roundNo = useFiestaStore((s) => s.roundNo);
  const rounds = useFiestaStore((s) => s.rounds);
  const phones = usePhones();
  return (
    <div className="fiesta-phone__center">
      <h2 className="screen-ribbon screen-ribbon--pink fiesta-phone__ready">
        {rounds > 1 ? t("fiesta.tv.roundBig", { n: roundNo }) : t("fiesta.phone.getReady")}
      </h2>
      <PhaseCountdown />
      <ModTag desc />
      {!phones && <p className="fiesta-phone__hint">{t("fiesta.phone.lookTv")}</p>}
    </div>
  );
}

function Result() {
  const { t } = useTranslation();
  const me = useMe();
  const result = useFiestaStore((s) => s.result);
  const scores = useFiestaStore((s) => s.scores);
  const game = useFiestaStore((s) => s.game);
  const list = useFiestaStore((s) => s.list);
  const players = useFiestaStore((s) => s.players);
  const phones = usePhones();
  const review = useReview();
  if (!result || !me) return <LookAtTv />;
  const o = result.players[me.id];
  const juntos = result.team === "juntos";
  const short = !!game && GAMES[game].kind === "short";
  // No main screen: a long game's words, and what each one wrote
  const board = phones && !short ? review : null;
  const wrote = phones && (game === "unica" || game === "telepatia" || game === "cuenta" || game === "abecedario");
  // Always how YOU did; together, also how the team did
  const verdict = o?.ok === true ? "right" : o?.ok === false ? "wrong" : "none";
  const words = short
    ? { right: "fiesta.result.youRight", wrong: "fiesta.result.youWrong", none: "fiesta.result.youNone" }
    : { right: "fiesta.result.right", wrong: "fiesta.result.wrong", none: "fiesta.result.none" };
  return (
    <div className={`fiesta-phone__center fiesta-phone__result ${board ? "has-words" : wrote ? "has-whose" : ""}`}>
      <div className={`fiesta-phone__verdict ${verdict === "right" ? "is-good" : verdict === "wrong" ? "is-bad" : "is-none"}`}>
        {/* (a game may say it its own way: ÚNICA's «¡REPETIDA!») */}
        <span>{t([`fiesta.games.${game}.verdict.${verdict}`, words[verdict]])}</span>
        {o?.points ? <strong>+{o.points}</strong> : null}
      </div>
      {/* (what it was: the TV's headline) */}
      {phones && result.revealWord && (
        <p className={`fiesta-phone__ask fiesta-phone__reveal ${result.revealTone ? `is-${result.revealTone}` : ""}`}>
          {t(result.revealKey, { word: result.revealWord })}
        </p>
      )}
      {wrote && (
        <Whose
          list={players.map((p) => ({
            key: String(p.id),
            word: result.players[p.id]?.label ?? "–",
            player: p,
            tone: result.players[p.id]?.ok ? "good" : "",
          }))}
        />
      )}
      {juntos && (
        <span className={`fiesta-tag ${result.teamOk ? "fiesta-tag--good" : "fiesta-tag--pink"}`}>
          {t(short ? (result.teamOk ? "fiesta.result.teamPassed" : "fiesta.result.teamFailed") : result.teamOk ? "fiesta.result.teamDone" : "fiesta.result.teamNotDone")}
        </span>
      )}
      <ScoreChips o={o} />
      {result.endKey && <p className="fiesta-phone__ask">{t(result.endKey)}</p>}
      {list !== "juntos" && <p className="fiesta-phone__ask fiesta-phone__sum">{t("fiesta.phone.total", { n: scores[me.id] ?? 0 })}</p>}
      {board && <WordListDisplay lastLevelWords={board.words} columns={3} title={t(board.title)} playerName={me.name} showOthers />}
      <PhaseCountdown label={t("fiesta.phone.nextIn")} />
      {!phones && <p className="fiesta-phone__hint fiesta-phone__look-tv">{t("fiesta.phone.lookTv")}</p>}
    </div>
  );
}

function RulesModal({ game, onClose }: { game: FiestaGameId; onClose: () => void }) {
  const { t } = useTranslation();
  const steps = explainSteps(game);
  const params = useExplainParams();
  const list = (key: "explain" | "role") =>
    Array.from({ length: steps }, (_, i) => (
      <p key={i}>
        <StepNumber n={i + 1} />
        {t(`fiesta.games.${game}.${key}.${i + 1}`, params)}
      </p>
    ));
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content fiesta-settings-modal fiesta-rules-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t(`fiesta.games.${game}.name`)}
      >
        <button type="button" className="modal__close btn btn--lost btn--xs" onClick={onClose} aria-label={t("common.close")}>
          <img src={closeIcon} alt="close" width={16} height={16} />
        </button>
        <h2 className="screen-ribbon screen-ribbon--pink">{t(`fiesta.games.${game}.name`)}</h2>
        <section className="babel-panel babel-panel--pink fiesta-phone__role">
          <h3 className="babel-panel__label">{t("fiesta.phone.howItGoes")}</h3>
          {list("explain")}
        </section>
        <section className="babel-panel babel-panel--pink fiesta-phone__role">
          <h3 className="babel-panel__label">{t("fiesta.phone.yourRole")}</h3>
          {list("role")}
        </section>
        <button type="button" className="btn btn--lose" onClick={onClose}>
          {t("fiesta.room.done")}
        </button>
      </div>
    </div>,
    document.body,
  );
}

/**
 * The phone's header: you on the left and the game's name on the right (tap
 * it for the rules, even mid-game). The points are on the TV
 */
function PhoneHead() {
  const { t } = useTranslation();
  const me = useMe();
  const phase = useFiestaStore((s) => s.phase);
  const game = useFiestaStore((s) => s.game);
  const captain = useFiestaStore((s) => s.captain);
  const hand = useFiestaStore((s) => !!s.roulette?.hand);
  const [rules, setRules] = useState(false);
  const [passing, setPassing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [options, setOptions] = useState(false);
  const open = (set: (on: boolean) => void) => {
    hideKeyboard();
    set(true);
  };
  const close = (set: (on: boolean) => void) => {
    set(false);
    backToTyping();
  };
  const inGame = !!game && phase !== "idle" && phase !== "roulette";
  const title = inGame ? t(`fiesta.games.${game}.name`) : phase === "roulette" ? t(hand ? "fiesta.tv.pickGame" : "fiesta.tv.roulette") : t("modes.fiesta");
  return (
    <header className="fiesta-phone__head">
      {/* You: tap for your menu (leave the room, hand the remote over); no
          back button on the remote, it was too easy to hit */}
      <button type="button" className="fiesta-phone__me" onClick={() => open(setMenu)} title={t("fiesta.phone.menu")}>
        {me && (
          <span className={`fiesta-phone__avatar ${captain === me.id ? "is-captain" : ""}`}>
            <PlayerTile player={me} />
            {captain === me.id && <Crown />}
          </span>
        )}
        <FitText className="fiesta-phone__name">{me?.name}</FitText>
      </button>
      {inGame ? (
        <button type="button" className="fiesta-phone__title" onClick={() => open(setRules)} title={t("fiesta.phone.seeRules")}>
          <span className="fiesta-phone__title-text">{title}</span>
          {/* In the button's top right corner (it took room from the name) */}
          <span className="fiesta-phone__help" aria-hidden="true">
            ?
          </span>
        </button>
      ) : (
        <span className="fiesta-phone__title">
          <span className="fiesta-phone__title-text">{title}</span>
        </span>
      )}
      {rules && game && <RulesModal game={game} onClose={() => close(setRules)} />}
      {passing && <PassModal onClose={() => close(setPassing)} />}
      {options && <FiestaOptions onClose={() => close(setOptions)} />}
      {menu && (
        <MeModal
          onClose={() => close(setMenu)}
          onPass={() => {
            setMenu(false);
            setPassing(true);
          }}
          onOptions={() => {
            setMenu(false);
            setOptions(true);
          }}
        />
      )}
    </header>
  );
}

/** Your menu (tap your name): hand the remote over, the party's options, or
 *  leave the room */
function MeModal({ onClose, onPass, onOptions }: { onClose: () => void; onPass: () => void; onOptions: () => void }) {
  const { t } = useTranslation();
  const me = useMe();
  const captain = useFiestaStore((s) => s.captain);
  const phase = useFiestaStore((s) => s.phase);
  const canControl = useCanControl();
  const navigate = useNavigate();
  if (!me) return null;
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content fiesta-settings-modal fiesta-me-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={me.name}
      >
        <button type="button" className="modal__close btn btn--lost btn--xs" onClick={onClose} aria-label={t("common.close")}>
          <img src={closeIcon} alt="close" width={16} height={16} />
        </button>
        <span className="fiesta-me-modal__who">
          <PlayerTile player={me} size="lg" />
          {captain === me.id && <Crown />}
        </span>
        <h2 className="screen-ribbon screen-ribbon--pink">{me.name}</h2>
        {captain === me.id && (
          <button type="button" className="btn btn--sta" onClick={onPass}>
            {t("fiesta.phone.passCaptain")}
          </button>
        )}
        {canControl && phase !== "idle" && (
          <button type="button" className="btn btn--sta" onClick={onOptions}>
            {t("fiesta.options.title")}
          </button>
        )}
        {/* (never during a game) */}
        {!IN_A_GAME.includes(phase) && <RoomCodeButton label />}
        <button
          type="button"
          className="btn btn--lose"
          onClick={() => {
            onClose();
            requestExit(navigate);
          }}
        >
          {t("fiesta.podium.leave")}
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** Hand the remote to someone else */
function PassModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const me = useMe();
  const players = useFiestaStore((s) => s.players);
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content fiesta-settings-modal fiesta-pass-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("fiesta.phone.passTitle")}
      >
        <button type="button" className="modal__close btn btn--lost btn--xs" onClick={onClose} aria-label={t("common.close")}>
          <img src={closeIcon} alt="close" width={16} height={16} />
        </button>
        <h2 className="screen-ribbon screen-ribbon--pink">{t("fiesta.phone.passTitle")}</h2>
        <div className="fiesta-pass-list">
          {players
            .filter((p) => p.id !== me?.id)
            .map((p) => (
              <button
                key={p.id}
                type="button"
                className="player-row fiesta-pass-list__p"
                onClick={() => {
                  sendFiestaAction({ type: "passCaptain", to: p.id });
                  onClose();
                }}
              >
                <PlayerTile player={p} />
                <h5><FitText>{p.name}</FitText></h5>
              </button>
            ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * The player with the remote: «continue» from the phone (the same as the
 * main screen's button); handing it over is on their tile, in the header
 */
function CaptainBar() {
  const { t } = useTranslation();
  const me = useMe();
  const captain = useFiestaStore((s) => s.captain);
  // (by hand, with no game marked yet: nothing to go on to)
  const hold = useFiestaStore((s) => s.hold && !waitingForPick(s));
  const phase = useFiestaStore((s) => s.phase);
  const practicing = useFiestaStore((s) => s.practice && s.phase === "play");
  const practiced = useFiestaStore((s) => s.practice);
  const canChange = useFiestaStore(canChangeGame);
  const again = useFiestaStore(canReplay);
  const others = useFiestaStore((s) => s.players.length > 1);
  const label = useContinueLabel();
  const [passing, setPassing] = useState(false);
  if (!me || captain !== me.id) return null;
  return (
    <div className="fiesta-captain">
      {hold ? (
        <>
          {/* From the rules: another game, or a practice round for everyone
              first */}
          {phase === "explain" && (
            <div className="fiesta-captain__pair">
              {canChange && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm fiesta-captain__go"
                  onClick={() => {
                    releaseMobileKeyboard();
                    sendFiestaAction({ type: "changeGame" });
                  }}
                >
                  {t("fiesta.tv.changeGame")}
                </button>
              )}
              <button
                type="button"
                className="btn btn--ghost btn--sm fiesta-captain__go"
                onClick={() => {
                  primeForTyping();
                  sendFiestaAction({ type: "practice" });
                }}
              >
                {t("fiesta.practice.try")}
              </button>
            </div>
          )}
          {/* From a game's points: the same one again */}
          {again && (
            <button type="button" className="btn btn--ghost btn--sm fiesta-captain__go" onClick={() => controlParty({ type: "replay" })}>
              {t("fiesta.tv.replay")}
            </button>
          )}
          {/* Yellow: it moves everyone on (not the pink «¡ENTENDIDO!», only yours) */}
          <button
            type="button"
            className="btn fiesta-captain__go"
            onClick={() => {
              // (the game, or its next round: not leaving a practice one)
              if (phase === "explain" || (phase === "result" && !practiced)) primeForTyping();
              sendFiestaAction({ type: "advance" });
            }}
          >
            {phase === "explain" ? t("fiesta.phone.startAll") : label}
          </button>
        </>
      ) : practicing ? (
        // (a «go» button: it stays above the keyboard's space)
        <button type="button" className="btn btn--ghost btn--sm fiesta-captain__go" onClick={() => sendFiestaAction({ type: "stopPractice" })}>
          {t("fiesta.practice.stopPractice")}
        </button>
      ) : null}
      {/* You have the remote, and you can hand it over (it was hidden in your
          menu) */}
      <div className="fiesta-captain__row">
        <small className="fiesta-captain__hint">{t("fiesta.phone.captainHint")}</small>
        {others && (
          <button type="button" className="btn btn--xs btn--ghost fiesta-captain__pass" onClick={() => setPassing(true)}>
            {t("fiesta.phone.passCaptain")}
          </button>
        )}
        <FiestaOptionsButton className="fiesta-captain__pass" />
      </div>
      {passing && <PassModal onClose={() => setPassing(false)} />}
    </div>
  );
}

export default function FiestaPhone() {
  const { t } = useTranslation();
  const me = useMe();
  const phase = useFiestaStore((s) => s.phase);
  const players = useFiestaStore((s) => s.players);
  const game = useFiestaStore((s) => s.game);
  const noClock = !!game && !!GAMES[game].noClock;
  // Between games: emojis for the TV (not while picking the game)
  const picking = useFiestaStore((s) => s.phase === "roulette" && (!s.roulette?.stopped || s.roulette.hand) && s.roulette?.picker === me?.id);
  // The party is full: this phone only watches
  const watching = phase !== "idle" && !!me && !players.some((p) => p.id === me.id);
  // Typing: from «¡ENTENDIDO!» (that tap opens the keyboard) to the last
  // round's answer the keyboard stays up, and its space with it at the
  // bottom, as in the other modes, so nothing jumps
  const [entry, setEntry] = useState(false);
  const typing = useFiestaStore((s) => keepsKeyboard(s, me?.id));
  const primed = useFiestaStore(
    (s) => s.phase === "explain" && autoKeyboard() && !!me && s.ready.includes(me.id) && typesIn(s, me.id),
  );
  const keyboard = !watching && (typing || primed || entry);
  // Nothing (more) to type: the kept keyboard goes down
  useEffect(() => {
    if (!keyboard) releaseMobileKeyboard();
  }, [keyboard, phase]);
  const isMobile = useMobileLayout();
  const phones = usePhones();
  // A practice round: the one with the remote has the button that says so
  const stopsPractice = useFiestaStore((s) => s.phase === "play" && !!me && s.captain === me.id);
  const onTouch = useCallback((e: React.MouseEvent) => {
    // (a window over it, or something of its own to tap)
    if (!e.currentTarget.contains(e.target as Node) || (e.target as Element).closest("button, input")) return;
    if (document.activeElement?.tagName !== "INPUT") backToTyping();
  }, []);
  if (phase === "podium") return <FiestaPodium />;
  return (
    <div
      className={`game__container game__container--player fiesta-phone fiesta-phone--${phase}`}
      // Phones: tapping the screen never closes the keyboard, and opens it if
      // it was closed
      onMouseDown={
        isMobile
          ? (e) => {
              if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
            }
          : undefined
      }
      onClick={isMobile ? onTouch : undefined}
    >
      <PhoneHead />
      {/* The time left (the TV shows it too, but not everyone looks up) */}
      {!watching && phase === "play" && (game && TURN_CLOCK[game] ? <TurnClock game={game} /> : !noClock && <PhoneClock />)}
      {!watching && !stopsPractice && <PracticeTag className="fiesta-phone__practice" />}
      {!watching && <TimeAlarm />}
      <main className="fiesta-phone__body">
        <TypingContext.Provider value={setEntry}>
          {watching ? (
            <LookAtTv sub={t("fiesta.phone.full")} />
          ) : phase === "idle" ? (
            <LookAtTv sub={t("fiesta.phone.starting")} />
          ) : phase === "roulette" ? (
            <Roulette />
          ) : phase === "explain" ? (
            <Explain />
          ) : phase === "order" ? (
            <Order />
          ) : phase === "play" ? (
            <Play />
          ) : phase === "result" ? (
            <Result />
          ) : phase === "score" ? (
            <ScorePhone />
          ) : (
            <LookAtTv />
          )}
        </TypingContext.Provider>
      </main>
      {!watching && !picking && (phase === "roulette" || phase === "result" || phase === "score") && <ReactBar />}
      {/* (no main screen: they float here) */}
      {phones && <ReactionsLayer />}
      <OfflineNotice />
      {!watching && phase !== "idle" && <CaptainBar />}
      {isMobile && keyboard && <KeyboardReserve onActivate={openFiestaKeyboard} />}
    </div>
  );
}
