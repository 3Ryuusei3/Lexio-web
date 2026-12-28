import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import Chevron from "../../atoms/Chevron";
import { usePlayLanguage } from "../../i18n/playLanguage";
import useBabelStore, { type BabelTrial as Trial, type BabelTrialGame, type EventTier } from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import { finishTrial, roomVoters } from "../../modes/babel/controller";
import { sendBabelAction } from "../../modes/babel/room";
import { TRIAL_EXAMPLES, TRIAL_HOWTO_MS, TRIAL_ROUNDS, TRIAL_TIERS, hasAnswered, trialFallMs, trialMs } from "../../modes/babel/trial";
import useSecondTicks from "../../hooks/useSecondTicks";
import { dropTiles } from "../../utils/dropTiles";
import { sfx } from "../../utils/sfx";

const TIERS: EventTier[] = [0, 1, 2, 3];
/** "0–1", "2–3", "4", "5": the right answers each medal needs */
const hitsFor = (tier: EventTier) => {
  const from = TRIAL_TIERS[tier];
  const to = tier < 3 ? TRIAL_TIERS[tier + 1] - 1 : TRIAL_ROUNDS;
  return from === to ? `${from}` : `${from}–${to}`;
};
/** (the one with the same letters isn't FIESTA's PAREJAS, only its idea) */
const nameKey = (game: BabelTrialGame) => (game === "parejas" ? "babel.trial.sameLetters" : `fiesta.games.${game}.name`);

/** The medal of the event's game: its metal and what it says */
export function TrialMedal({ tier, children }: { tier: EventTier; children: React.ReactNode }) {
  return <span className={`babel-medal babel-medal--${tier}`}>{children}</span>;
}

/** The five games to come and what each result gives. (Not which rewards:
 *  they are found out at the end; asked for by the user) */
export function BabelTrialIntro({ trial }: { trial: Trial }) {
  const { t } = useTranslation();
  if (!trial.rounds.length) return <p className="babel-trial__wait">{t("babel.trial.loading")}</p>;
  return (
    <div className="babel-trial">
      <h2 className="babel-screen__title babel-trial__name">{t("babel.trial.title")}</h2>
      <ol className="babel-trial__games">
        {trial.rounds.map((r, i) => (
          <li key={i}>
            <b>{i + 1}</b>
            {t(nameKey(r.game))}
          </li>
        ))}
      </ol>
      <p className="babel-trial__label">{t("babel.trial.byHits")}</p>
      <div className="babel-trial__medals">
        {TIERS.map((tier) => (
          <TrialMedal key={tier} tier={tier}>
            <b>{t(`babel.trial.tier.${tier}`)}</b>
            <small>{hitsFor(tier)}</small>
          </TrialMedal>
        ))}
      </div>
    </div>
  );
}

/** The rules of one of its games, always before it: an example with the
 *  right one marked, and a line */
function TrialRules({ game, seconds }: { game: BabelTrialGame; seconds: number }) {
  const { t } = useTranslation();
  const language = usePlayLanguage() === "en" ? "en" : "es";
  const example = TRIAL_EXAMPLES[language].find((r) => r.game === game)!;
  return (
    <>
      <h2 className="babel-screen__title babel-trial__name">{t(nameKey(game))}</h2>
      <div className="babel-trial__example" aria-hidden="true">
        {example.letters && (
          <div className="babel-trial__example-letters">
            {example.letters.map((c, i) => (
              <span key={i}>{c}</span>
            ))}
          </div>
        )}
        {game === "desorden" ? (
          <>
            <Chevron className="babel-trial__example-arrow" />
            <div className="babel-trial__example-letters is-made">
              {[...example.options[0]].map((c, i) => (
                <span key={i} style={{ animationDelay: `${0.7 + i * 0.25}s` }}>
                  {c}
                </span>
              ))}
            </div>
          </>
        ) : (
          <div className="babel-trial__example-options">
            {example.options.map((o, i) => (
              <span key={o} className={i === example.right ? "is-right" : ""}>
                {o}
              </span>
            ))}
          </div>
        )}
      </div>
      <p className="babel-trial__how">{t(`babel.trial.how.${game}`)}</p>
      <p className="babel-trial__label">{t("babel.trial.seconds", { n: Math.round(seconds) })}</p>
    </>
  );
}

/** A room: they all start together, in so many seconds at most */
function TrialStartsIn({ trial }: { trial: Trial }) {
  const { t } = useTranslation();
  const now = useSecondTicks(trial.goAt);
  const n = Math.max(0, Math.ceil(((trial.goAt ?? 0) - now) / 1000));
  return (
    <p className="babel-trial__label babel-trial__together" role="status">
      {t(trial.startsAt || n === 0 ? "babel.trial.starting" : "babel.trial.together", { n })}
    </p>
  );
}

/** Where this device is in its five games. Each one: its rules, playing it,
 *  waiting for the rest (rooms) and its result, until someone goes on.
 *  `watch`: a screen that doesn't play · `done`: the five done, in the room of
 *  a host with an older app */
export interface TrialGame {
  at: number;
  stage: "rules" | "play" | "wait" | "result" | "watch" | "done";
  /** A room: the game starts on every screen at once, this device ready */
  together: boolean;
  ready: boolean;
  /** The option taken (-1: out of time; undefined: not known here) */
  picked?: number;
  /** Right or not, by game */
  marks: (boolean | undefined)[];
  answer: (option: number) => void;
  /** The rules read: play */
  go: () => void;
  /** The result seen: on */
  next: () => void;
}

export function useTrialGame(trial: Trial | null): TrialGame {
  const multi = useBabelStore((s) => s.multi);
  const myId = useGameStore((s) => s.playerId);
  const me = String(myId);
  const [ownAt, setOwnAt] = useState(0);
  const [read, setRead] = useState(-1);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [sent, setSent] = useState<number | null>(null);
  const active = trial?.state === "play";
  // A room plays them together, where the host says; alone (or with a host
  // whose app is older), at this device's own pace
  const own = !multi || trial?.at === undefined;
  const at = own ? ownAt : trial!.at!;
  const plays = !multi || roomVoters().some((p) => p.id === myId);
  const rightAt = (i: number) => {
    const said = trial?.answers?.[me]?.[i];
    if (typeof said === "boolean") return said;
    return picks[i] === undefined || !trial ? undefined : picks[i] === trial.rounds[i]?.right;
  };
  const marks = Array.from({ length: TRIAL_ROUNDS }, (_, i) => rightAt(i));
  const answered = marks[at] !== undefined;
  // Its rules: read here (alone, or with a host whose app is older), or by
  // everyone, and then it starts on every screen at the same moment
  const together = !own && trial!.ready !== undefined;
  const startsAt = together ? (trial!.startsAt ?? null) : null;
  const now = useSecondTicks(startsAt);
  const started = together ? startsAt !== null && now >= startsAt : read >= at;
  const ready = together && (read >= at || !!trial!.ready![me]);
  const shown = own ? answered : !!trial!.shown;
  const stage: TrialGame["stage"] =
    sent !== null || (multi && own && trial?.hits[me] !== undefined)
      ? "done"
      : shown
        ? "result"
        : !plays
          ? "watch"
          : answered
            ? "wait"
            : started
              ? "play"
              : "rules";

  // (two taps in a row on the same button: the second isn't for what has
  // just come up)
  const since = useRef(0);
  useLayoutEffect(() => {
    since.current = Date.now();
  }, [at, stage]);
  const early = () => Date.now() - since.current < 350;

  const answer = (option: number) => {
    if (!trial || stage !== "play") return;
    const ok = option === trial.rounds[at].right;
    setPicks({ ...picks, [at]: option });
    if (own) sfx(ok ? "right" : "miss");
    else {
      sfx("pick");
      sendBabelAction({ type: "trialAnswer", at, right: ok });
    }
  };
  const go = () => {
    if (early() || read >= at) return;
    setRead(at);
    if (together) sendBabelAction({ type: "trialReady", at });
  };
  const next = () => {
    if (stage !== "result" || early()) return;
    if (!own) return sendBabelAction({ type: "trialNext" });
    if (at + 1 < TRIAL_ROUNDS) return setOwnAt(at + 1);
    const hits = marks.filter(Boolean).length;
    if (!multi) return finishTrial(hits);
    setSent(hits);
    sendBabelAction({ type: "trialDone", hits });
  };

  // A room doesn't wait for ever for the rules to be read (together, the
  // host counts)
  useEffect(() => {
    if (!active || !multi || together || stage !== "rules") return;
    const id = setTimeout(() => setRead(at), TRIAL_HOWTO_MS);
    return () => clearTimeout(id);
  }, [active, multi, together, stage, at]);
  // The result comes out in a room: how mine went
  const mark = marks[at];
  useEffect(() => {
    if (active && !own && stage === "result") sfx(mark === undefined ? "reveal" : mark ? "right" : "miss");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, own, stage, at]);
  // (a message lost on a bad connection: again until the host has it)
  const pending = own
    ? sent !== null && trial?.hits[me] === undefined
    : picks[at] !== undefined
      ? trial!.answers?.[me]?.[at] == null
      : stage === "rules" && ready && !startsAt && !trial!.ready![me];
  const unready = pending && !own && picks[at] === undefined;
  useEffect(() => {
    if (!active || !multi || !pending) return;
    const id = setInterval(
      () =>
        sendBabelAction(
          unready
            ? { type: "trialReady", at }
            : sent !== null
              ? { type: "trialDone", hits: sent }
              : { type: "trialAnswer", at, right: !!mark },
        ),
      1200,
    );
    return () => clearInterval(id);
  }, [active, multi, pending, unready, sent, at, mark]);

  return { at, stage, together, ready, picked: picks[at], marks, answer, go, next };
}

/** The game it's on: its rules, its question or its result */
export function BabelTrialPlay({ trial, game }: { trial: Trial; game: TrialGame }) {
  const { t } = useTranslation();
  const multi = useBabelStore((s) => s.multi);
  const { at, stage, together, picked, marks, answer } = game;
  const round = trial.rounds[at];
  const voters = multi ? roomVoters() : [];
  const kids = useGameStore((s) => s.gameDifficulty) === "kids";
  const limit = trialMs(round.game, kids);
  // The clock starts once the tiles are down
  const letters = round.letters ?? [];
  const falling = trialFallMs(round);
  const tiles = useRef<HTMLDivElement>(null);
  const playing = stage === "play";
  const result = stage === "result";
  // (a room: how late this screen gets to it, so its time ends with the rest)
  const startsAt = together ? trial.startsAt : null;
  const startsRef = useRef(startsAt);
  startsRef.current = startsAt;
  const late = useMemo(
    () => (playing && startsRef.current ? Math.max(0, Date.now() - startsRef.current) : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [at, playing],
  );
  useLayoutEffect(() => {
    if (playing && tiles.current)
      dropTiles(
        tiles.current.querySelectorAll<HTMLElement>(".selectedLetter"),
        startsRef.current ? startsRef.current + falling : undefined,
      );
  }, [at, playing, falling]);
  // (the latest one, for the timer)
  const answerRef = useRef(answer);
  answerRef.current = answer;
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => answerRef.current(-1), Math.max(0, falling + limit - late));
    return () => clearTimeout(id);
  }, [at, playing, falling, limit, late]);

  const dots = (
    <div className="babel-trial__marks" role="img" aria-label={`${at + 1}/${TRIAL_ROUNDS}`}>
      {trial.rounds.map((_, i) => {
        // (a room: not whether it was right before everyone has answered)
        const mark = i < at || result ? marks[i] : undefined;
        return <span key={i} className={mark === undefined ? (i === at ? "is-now" : "") : mark ? "is-right" : "is-wrong"} />;
      })}
    </div>
  );

  // (a main screen: the rules too, everyone reads them there)
  const rules = stage === "rules" || (stage === "watch" && together && !trial.startsAt);
  if (rules) {
    return (
      <div className="babel-trial babel-trial--play">
        {dots}
        <TrialRules key={at} game={round.game} seconds={limit / 1000} />
        {together && <TrialStartsIn key={`s${at}`} trial={trial} />}
      </div>
    );
  }

  if (stage === "done" || stage === "watch") {
    const n = stage === "done"
      ? Object.keys(trial.hits).length
      : voters.filter((p) => hasAnswered(trial, String(p.id), at)).length;
    return (
      <div className="babel-trial babel-trial--wait">
        {stage === "watch" && dots}
        <h2 className="babel-screen__title">
          {stage === "done"
            ? t("babel.trial.mine", { n: marks.filter(Boolean).length, total: TRIAL_ROUNDS })
            : t(nameKey(round.game))}
        </h2>
        {stage === "watch" && <p>{t("babel.trial.onPhones")}</p>}
        <p className="babel-trial__wait">
          {t(`babel.trial.${stage === "done" ? "finished" : "waiting"}`, { n, total: voters.length })}
        </p>
      </div>
    );
  }
  // How it went (a room: once everyone has answered)
  const mark = marks[at];
  const verdict = mark ? "right" : picked === -1 ? "late" : mark === undefined ? "result" : "wrong";
  const got = voters.filter((p) => trial.answers?.[String(p.id)]?.[at]);
  const heard = voters.filter((p) => typeof trial.answers?.[String(p.id)]?.[at] === "boolean");
  return (
    <div className={`babel-trial babel-trial--play ${result ? "is-result" : ""}`}>
      {dots}
      {result ? (
        <p key={`r${at}`} className={`babel-trial__verdict is-${verdict}`} role="status">
          {t(`babel.trial.${verdict}`)}
        </p>
      ) : stage === "wait" ? (
        <p className="babel-trial__verdict is-sent" role="status">
          {t(picked === -1 ? "babel.trial.late" : "babel.trial.sent")}
        </p>
      ) : (
        <div className="babel-trial__clock">
          <div className="babel-trial__time" aria-hidden="true">
            <span key={at} style={{ animationDuration: `${limit}ms`, animationDelay: `${falling - late}ms` }} />
          </div>
        </div>
      )}
      {round.game === "desorden" ? (
        <div key={`w${at}`} ref={tiles} className="babel-trial__scramble">
          <Scramble
            letters={letters}
            words={round.options}
            over={result ? (mark ? "right" : "missed") : playing ? null : mark ? "right" : "waiting"}
            onRight={() => answer(round.right)}
          />
        </div>
      ) : (
        <>
          {letters.length > 0 && (
            <div
              key={`w${at}`}
              ref={tiles}
              className="selectedWord babel-trial__tiles"
              style={{ "--n": letters.length } as React.CSSProperties}
            >
              {letters.map((c, i) => (
                <span key={i} className="selectedLetter">
                  {c}
                </span>
              ))}
            </div>
          )}
          <h2 className="babel-trial__ask">{t(`babel.trial.ask.${round.game}`)}</h2>
          <div className="babel-trial__options">
            {round.options.map((o, i) => (
              <button
                key={`${at}-${i}`}
                type="button"
                className={`btn babel-trial__option ${
                  result
                    ? i === round.right
                      ? "is-right"
                      : i === picked
                        ? "is-wrong"
                        : "is-off"
                    : playing
                      ? ""
                      : i === picked
                        ? "is-mine"
                        : "is-off"
                }`}
                aria-disabled={!playing}
                onClick={() => answer(i)}
              >
                {o}
              </button>
            ))}
          </div>
        </>
      )}
      {stage === "wait" && (
        <p className="babel-trial__wait">
          {t("babel.trial.waiting", {
            n: voters.filter((p) => hasAnswered(trial, String(p.id), at)).length,
            total: voters.length,
          })}
        </p>
      )}
      {result && trial.at !== undefined && heard.length > 0 && (
        <div className="babel-trial__group">
          <p className="babel-trial__label">{t("babel.trial.gotIt", { n: got.length, total: heard.length })}</p>
          <ul className="babel-trial__who">
            {heard.map((p) => (
              <li key={p.id} className={got.includes(p) ? "is-right" : "is-wrong"}>
                <i aria-hidden="true">{got.includes(p) ? "✓" : "✕"}</i>
                <span>{p.name}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** DESORDEN: the word, made by tapping its tiles in order (or typing them).
 *  A wrong one empties it, and again until the time is up */
function Scramble({
  letters,
  words,
  over,
  onRight,
}: {
  letters: string[];
  /** What counts; the first is shown if it isn't found */
  words: string[];
  /** Made · its time up (the word isn't said until the result) · the result
   *  without it: the word */
  over: "right" | "waiting" | "missed" | null;
  onRight: () => void;
}) {
  const { t } = useTranslation();
  // The tiles taken, in order
  const [taken, setTaken] = useState<number[]>([]);
  const [wrong, setWrong] = useState(false);
  const locked = over !== null || wrong;

  const take = (i: number) => {
    if (locked || taken.includes(i)) return;
    const next = [...taken, i];
    setTaken(next);
    if (next.length < letters.length) return;
    if (words.includes(next.map((k) => letters[k]).join(""))) onRight();
    else {
      sfx("wrong");
      setWrong(true);
    }
  };
  const undo = () => !locked && setTaken(taken.slice(0, -1));
  useEffect(() => {
    if (!wrong) return;
    const id = setTimeout(() => {
      setTaken([]);
      setWrong(false);
    }, 450);
    return () => clearTimeout(id);
  }, [wrong]);

  // (a keyboard: the letters, and Backspace)
  const keys = useRef({ take, undo, taken });
  keys.current = { take, undo, taken };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = keys.current;
      if (e.key === "Backspace") return void k.undo();
      const i = letters.findIndex((c, n) => c === e.key.toUpperCase() && !k.taken.includes(n));
      if (i >= 0) k.take(i);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [letters]);

  // (made on this device before reloading: which one isn't known, the first)
  const known = over === "missed" || (over === "right" && taken.length < letters.length);
  const shown = known ? words[0].split("") : taken.map((i) => letters[i]);
  const n = { "--n": letters.length } as React.CSSProperties;
  return (
    <>
      <div className={`babel-trial__slots ${over === "right" || over === "missed" ? "is-right" : wrong ? "is-wrong" : ""}`} style={n}>
        {letters.map((_, i) => (
          <span key={i} className={shown[i] ? "is-in" : ""}>
            {shown[i]}
          </span>
        ))}
      </div>
      <h2 className="babel-trial__ask">{t("babel.trial.ask.desorden")}</h2>
      <div className="babel-trial__pile" style={n}>
        {letters.map((c, i) => (
          <button key={i} type="button" className="selectedLetter" disabled={taken.includes(i) || over !== null} onClick={() => take(i)}>
            {c}
          </button>
        ))}
      </div>
      {over === null && (
        <button type="button" className="btn btn--ghost babel-trial__undo" disabled={!taken.length || locked} onClick={undo}>
          {t("babel.trial.undo")}
        </button>
      )}
    </>
  );
}
