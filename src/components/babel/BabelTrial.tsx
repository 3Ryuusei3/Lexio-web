import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import Chevron from "../../atoms/Chevron";
import { usePlayLanguage } from "../../i18n/playLanguage";
import useBabelStore, { type BabelTrial as Trial, type BabelTrialGame, type EventTier } from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import { finishTrial, roomVoters } from "../../modes/babel/controller";
import { sendBabelAction } from "../../modes/babel/room";
import { TRIAL_EXAMPLES, TRIAL_HOWTO_MS, TRIAL_ROUNDS, TRIAL_SHOW_MS, TRIAL_TIERS, trialMs } from "../../modes/babel/trial";
import { dropMs, dropTiles } from "../../utils/dropTiles";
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

/** Its five games, each with its rules before. Each device plays them on its
 *  own and, at the end, says how many were right */
export function BabelTrialPlay({
  trial,
  read,
  onRead,
  onRules,
}: {
  trial: Trial;
  /** The last rules read (the button under the panel) */
  read: number;
  onRead: (at: number) => void;
  /** Whose rules are on view (null: playing) */
  onRules: (at: number | null) => void;
}) {
  const { t } = useTranslation();
  const multi = useBabelStore((s) => s.multi);
  const myId = useGameStore((s) => s.playerId);
  const voters = multi ? roomVoters() : [];
  const plays = !multi || voters.some((p) => p.id === myId);
  // Each answer so far (true: right)
  const [marks, setMarks] = useState<boolean[]>([]);
  // The question on view, answered (-1: out of time)
  const [picked, setPicked] = useState<number | null>(null);
  const at = Math.min(marks.length - (picked === null ? 0 : 1), TRIAL_ROUNDS - 1);
  const round = trial.rounds[at];
  const mine = multi && myId !== null ? trial.hits[String(myId)] : undefined;
  const [sent, setSent] = useState<number | null>(null);
  const done = sent ?? mine ?? null;

  // (`i`: the option taken; DESORDEN says `right` when the word is made)
  const answer = (i: number) => {
    if (picked !== null || done !== null) return;
    const ok = i === round.right;
    sfx(ok ? "right" : "miss");
    setPicked(i);
    setMarks([...marks, ok]);
  };
  // (the latest one, for the timer)
  const answerRef = useRef(answer);
  answerRef.current = answer;

  // The clock starts once the tiles are down
  const letters = round?.letters ?? [];
  const falling = letters.length ? dropMs(letters.length) : 0;
  const kids = useGameStore((s) => s.gameDifficulty) === "kids";
  const limit = trialMs(round.game, kids);
  const tiles = useRef<HTMLDivElement>(null);
  const inPlay = plays && done === null;
  const rules = inPlay && picked === null && read < at;
  const playing = inPlay && !rules;
  // (the button that goes on is the screen's; a room doesn't wait for ever)
  const calls = useRef({ onRead, onRules });
  calls.current = { onRead, onRules };
  useLayoutEffect(() => {
    calls.current.onRules(rules ? at : null);
    if (!rules || !multi) return;
    const id = setTimeout(() => calls.current.onRead(at), TRIAL_HOWTO_MS);
    return () => clearTimeout(id);
  }, [rules, at, multi]);
  useLayoutEffect(() => () => calls.current.onRules(null), []);
  useLayoutEffect(() => {
    if (playing && tiles.current) dropTiles(tiles.current.querySelectorAll<HTMLElement>(".selectedLetter"));
  }, [at, playing]);
  useEffect(() => {
    if (!playing || picked !== null) return;
    const id = setTimeout(() => answerRef.current(-1), falling + limit);
    return () => clearTimeout(id);
  }, [at, playing, picked, falling, limit]);

  // The right one stays on view a moment; then the next, or the end
  useEffect(() => {
    if (picked === null) return;
    const id = setTimeout(() => {
      setPicked(null);
      if (marks.length < TRIAL_ROUNDS) return;
      const hits = marks.filter(Boolean).length;
      setSent(hits);
      if (multi) sendBabelAction({ type: "trialDone", hits });
      else finishTrial(hits);
    }, TRIAL_SHOW_MS);
    return () => clearTimeout(id);
  }, [picked, marks, multi]);

  // (a message lost on a bad connection: again until the host has it)
  useEffect(() => {
    if (!multi || sent === null || mine !== undefined) return;
    const id = setInterval(() => sendBabelAction({ type: "trialDone", hits: sent }), 2500);
    return () => clearInterval(id);
  }, [multi, sent, mine]);

  if (!inPlay) {
    return (
      <div className="babel-trial babel-trial--wait">
        <h2 className="babel-screen__title">
          {done === null ? t("babel.trial.onPhones") : t("babel.trial.mine", { n: done, total: TRIAL_ROUNDS })}
        </h2>
        <p className="babel-trial__wait">
          {t("babel.trial.finished", { n: Object.keys(trial.hits).length, total: voters.length })}
        </p>
      </div>
    );
  }
  return (
    <div className="babel-trial babel-trial--play">
      <div className="babel-trial__marks" role="img" aria-label={`${at + 1}/${TRIAL_ROUNDS}`}>
        {trial.rounds.map((_, i) => (
          <span key={i} className={marks[i] === undefined ? (i === at ? "is-now" : "") : marks[i] ? "is-right" : "is-wrong"} />
        ))}
      </div>
      {rules ? (
        <TrialRules key={at} game={round.game} seconds={limit / 1000} />
      ) : (
        <>
          <div className="babel-trial__time" aria-hidden="true">
            <span
              key={at}
              className={picked !== null ? "is-stopped" : ""}
              style={{ animationDuration: `${limit}ms`, animationDelay: `${falling}ms` }}
            />
          </div>
          {round.game === "desorden" ? (
            <div key={`w${at}`} ref={tiles} className="babel-trial__scramble">
              <Scramble letters={letters} words={round.options} over={picked} onRight={() => answer(round.right)} />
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
                      picked === null ? "" : i === round.right ? "is-right" : i === picked ? "is-wrong" : "is-off"
                    }`}
                    aria-disabled={picked !== null}
                    onClick={() => answer(i)}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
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
  /** Answered (-1: out of time) */
  over: number | null;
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

  const missed = over !== null && over < 0;
  const shown = missed ? words[0].split("") : taken.map((i) => letters[i]);
  const n = { "--n": letters.length } as React.CSSProperties;
  return (
    <>
      <div className={`babel-trial__slots ${over !== null ? "is-right" : wrong ? "is-wrong" : ""}`} style={n}>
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
      <button type="button" className="btn btn--ghost babel-trial__undo" disabled={!taken.length || locked} onClick={undo}>
        {t("babel.trial.undo")}
      </button>
    </>
  );
}
