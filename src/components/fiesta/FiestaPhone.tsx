/** FIESTA on a player's phone: only what this player needs right now */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import closeIcon from "../../assets/close.svg";

import useFiestaStore from "../../store/useFiestaStore";
import { useNavigate } from "react-router-dom";
import { requestExit } from "../../utils/leaveToHome";
import { sendFiestaAction } from "../../modes/fiesta/room";
import { GAME_VIEWS, explainSteps } from "./games";
import type { FiestaGameId } from "../../modes/fiesta/types";
import {
  Crown,
  GroupPoints,
  ModTag,
  PhaseCountdown,
  PhoneClock,
  PlayerTile,
  ReactBar,
  ScoreChips,
  TimeAlarm,
  gameColor,
  PracticeTag,
  StepNumber,
  useContinueLabel,
  useExplainParams,
  useMe,
} from "./parts";
import { waitingForPick } from "../../modes/fiesta/engine";
import { GAMES } from "../../modes/fiesta/registry";
import { AHORCADO_TURN_MS } from "../../modes/fiesta/games4";
import { ESCALERA_TURN_MS, LEXIDLE_GUESS_MS } from "../../modes/fiesta/games5";
import { useElapsed } from "./games2";
import { KEEPS_KEYBOARD, TYPING_GAMES } from "./WordEntry";
import KeyboardReserve from "../../atoms/KeyboardReserve";
import useMobileLayout from "../../hooks/useMobileLayout";
import FiestaGrid from "./FiestaGrid";
import { ScorePhone } from "./FiestaScore";
import FiestaPodium from "./FiestaPodium";
import FitText from "../../atoms/FitText";
import { primeMobileKeyboard, releaseMobileKeyboard } from "../../utils/mobileKeyboard";


/** Games whose phone already asks it in so many words: no rule line */
const RULE_IN_VIEW = new Set<FiestaGameId>(["enOrden", "correcta"]);

/** Games with turns: the phone's top bar is the turn's clock, not the
 *  game's (one clock per screen; the TV keeps the game's) */
const TURN_CLOCK: Partial<Record<FiestaGameId, { ms: number; at: (x: { turnAt?: number; at?: number; turn?: number | null } | undefined) => number | null }>> = {
  ahorcado: { ms: AHORCADO_TURN_MS, at: (x) => (x?.turn != null ? (x.turnAt ?? 0) : null) },
  escalera: { ms: ESCALERA_TURN_MS, at: (x) => (x?.turn != null ? (x.turnAt ?? 0) : null) },
  lexidle: { ms: LEXIDLE_GUESS_MS, at: (x) => x?.at ?? 0 },
};

function TurnClock({ game }: { game: FiestaGameId }) {
  const elapsed = useElapsed(250);
  const x = useFiestaStore((s) => s.play.x as Parameters<NonNullable<(typeof TURN_CLOCK)[FiestaGameId]>["at"]>[0]);
  const def = TURN_CLOCK[game]!;
  const at = def.at(x);
  // Between turns (passing it on): a full bar
  return <PhoneClock turn={{ left: at === null ? def.ms : at + def.ms - elapsed, total: def.ms }} />;
}

function LookAtTv({ sub }: { sub?: string }) {
  const { t } = useTranslation();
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
  if (!roulette || roulette.stopped || roulette.picker !== me?.id) return <LookAtTv />;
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
            if (TYPING_GAMES.has(game)) primeMobileKeyboard();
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
  return (
    <div className="fiesta-phone__center">
      <h2 className="screen-ribbon screen-ribbon--pink fiesta-phone__ready">
        {rounds > 1 ? t("fiesta.tv.roundBig", { n: roundNo }) : t("fiesta.phone.getReady")}
      </h2>
      <PhaseCountdown />
      <ModTag desc />
      <p className="fiesta-phone__hint">{t("fiesta.phone.lookTv")}</p>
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
  if (!result || !me) return <LookAtTv />;
  const o = result.players[me.id];
  const juntos = result.team === "juntos";
  const short = !!game && GAMES[game].kind === "short";
  // Always how YOU did; together, also how the team did
  const verdict = o?.ok === true ? "right" : o?.ok === false ? "wrong" : "none";
  const words = short
    ? { right: "fiesta.result.youRight", wrong: "fiesta.result.youWrong", none: "fiesta.result.youNone" }
    : { right: "fiesta.result.right", wrong: "fiesta.result.wrong", none: "fiesta.result.none" };
  return (
    <div className="fiesta-phone__center">
      <div className={`fiesta-phone__verdict ${verdict === "right" ? "is-good" : verdict === "wrong" ? "is-bad" : "is-none"}`}>
        <span>{t(words[verdict])}</span>
        {o?.points ? <strong>+{o.points}</strong> : null}
      </div>
      {juntos && (
        <span className={`fiesta-tag ${result.teamOk ? "fiesta-tag--good" : "fiesta-tag--pink"}`}>
          {t(short ? (result.teamOk ? "fiesta.result.teamPassed" : "fiesta.result.teamFailed") : result.teamOk ? "fiesta.result.teamDone" : "fiesta.result.teamNotDone")}
        </span>
      )}
      <ScoreChips o={o} />
      {result.endKey && <p className="fiesta-phone__ask">{t(result.endKey)}</p>}
      {list !== "juntos" && <p className="fiesta-phone__ask">{t("fiesta.phone.total", { n: scores[me.id] ?? 0 })}</p>}
      <PhaseCountdown label={t("fiesta.phone.nextIn")} />
      <p className="fiesta-phone__hint">{t("fiesta.phone.lookTv")}</p>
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
 * The phone's header: you on the left, the game's name in the middle (tap
 * it for the rules, even mid-game) and your points on the right
 */
function PhoneHead() {
  const { t } = useTranslation();
  const me = useMe();
  const phase = useFiestaStore((s) => s.phase);
  const game = useFiestaStore((s) => s.game);
  const scores = useFiestaStore((s) => s.scores);
  const list = useFiestaStore((s) => s.list);
  const captain = useFiestaStore((s) => s.captain);
  const hand = useFiestaStore((s) => !!s.roulette?.hand);
  const [rules, setRules] = useState(false);
  const [passing, setPassing] = useState(false);
  const [menu, setMenu] = useState(false);
  const inGame = !!game && phase !== "idle" && phase !== "roulette";
  const title = inGame ? t(`fiesta.games.${game}.name`) : phase === "roulette" ? t(hand ? "fiesta.tv.pickGame" : "fiesta.tv.roulette") : t("modes.fiesta");
  return (
    <header className="fiesta-phone__head">
      {/* You: tap for your menu (leave the room, hand the remote over); no
          back button on the remote, it was too easy to hit */}
      <button type="button" className="fiesta-phone__me" onClick={() => setMenu(true)} title={t("fiesta.phone.menu")}>
        {me && (
          <span className={`fiesta-phone__avatar ${captain === me.id ? "is-captain" : ""}`}>
            <PlayerTile player={me} />
            {captain === me.id && <Crown />}
          </span>
        )}
        <FitText className="fiesta-phone__name">{me?.name}</FitText>
      </button>
      {inGame ? (
        <button type="button" className="fiesta-phone__title" onClick={() => setRules(true)} title={t("fiesta.phone.seeRules")}>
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
      <span className="fiesta-phone__score">
        {/* Your points (together: the group's) */}
        {list === "juntos" ? (
          <GroupPoints className="fiesta-phone__group" />
        ) : (
          <span className="fiesta-phone__points">
            <strong>{scores[me?.id ?? -1] ?? 0}</strong>
            <small>{t("fiesta.phone.pts")}</small>
          </span>
        )}
      </span>
      {rules && game && <RulesModal game={game} onClose={() => setRules(false)} />}
      {passing && <PassModal onClose={() => setPassing(false)} />}
      {menu && (
        <MeModal
          onClose={() => setMenu(false)}
          onPass={() => {
            setMenu(false);
            setPassing(true);
          }}
        />
      )}
    </header>
  );
}

/** Your menu (tap your name): hand the remote over, or leave the room */
function MeModal({ onClose, onPass }: { onClose: () => void; onPass: () => void }) {
  const { t } = useTranslation();
  const me = useMe();
  const captain = useFiestaStore((s) => s.captain);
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
  const others = useFiestaStore((s) => s.players.length > 1);
  const label = useContinueLabel();
  const [passing, setPassing] = useState(false);
  if (!me || captain !== me.id) return null;
  return (
    <div className="fiesta-captain">
      {hold ? (
        <>
          {/* From the rules: a practice round for everyone first */}
          {phase === "explain" && (
            <button type="button" className="btn btn--ghost btn--sm fiesta-captain__go" onClick={() => sendFiestaAction({ type: "practice" })}>
              {t("fiesta.practice.try")}
            </button>
          )}
          {/* Yellow: it moves everyone on (not the pink «¡ENTENDIDO!», only yours) */}
          <button type="button" className="btn fiesta-captain__go" onClick={() => sendFiestaAction({ type: "advance" })}>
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
  // Nothing to type outside a game: the kept keyboard goes down
  useEffect(() => {
    if (phase !== "order" && phase !== "play" && phase !== "result") releaseMobileKeyboard();
  }, [phase]);
  const isMobile = useMobileLayout();
  if (phase === "podium") return <FiestaPodium />;
  // The party is full: this phone only watches
  const watching = phase !== "idle" && !!me && !players.some((p) => p.id === me.id);
  const keepKeyboard =
    !watching && !!game && KEEPS_KEYBOARD.has(game) && (phase === "order" || phase === "play" || phase === "result");
  return (
    <div className={`game__container game__container--player fiesta-phone fiesta-phone--${phase}`}>
      <PhoneHead />
      {/* The time left (the TV shows it too, but not everyone looks up) */}
      {!watching && phase === "play" && (game && TURN_CLOCK[game] ? <TurnClock game={game} /> : !noClock && <PhoneClock />)}
      {!watching && <PracticeTag className="fiesta-phone__practice" />}
      {/* The game's key rule, always in sight while playing */}
      {!watching && phase === "play" && game && !RULE_IN_VIEW.has(game) && (
        <p className="fiesta-phone__rule">{t(`fiesta.games.${game}.rule`)}</p>
      )}
      {!watching && <TimeAlarm />}
      <main className="fiesta-phone__body">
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
      </main>
      {!watching && !picking && (phase === "roulette" || phase === "result" || phase === "score") && <ReactBar />}
      {!watching && phase !== "idle" && <CaptainBar />}
      {/* Typing games: the keyboard's space stays for the whole game (also
          once you got it, between rounds and on the round's banner), at
          the bottom as in the other modes, so nothing jumps */}
      {isMobile && keepKeyboard && (
        <KeyboardReserve
          onActivate={() =>
            document.querySelector<HTMLInputElement>(".fiesta-entry input:not(:disabled)")?.focus({ preventScroll: true })
          }
        />
      )}
    </div>
  );
}
