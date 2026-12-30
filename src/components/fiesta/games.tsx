/**
 * Each FIESTA game as it is drawn: the main screen (Tv) and the phones
 * (Phone). The rules live in modes/fiesta/games.
 */
import { useTranslation } from "react-i18next";

import useFiestaStore from "../../store/useFiestaStore";
import type {
  CorrectaRound,
  DesordenRound,
  ExisteRound,
  IntrusaRound,
  RellenaRound,
} from "../../modes/fiesta/games";
import type { FiestaGameId } from "../../modes/fiesta/types";
import { desordenHint } from "../../modes/fiesta/games";
import { BoardWord, HintWord, PlayerTile, Tiles, usePhaseClock } from "./parts";
import { GAME_VIEWS_2 } from "./games2";
import { GAME_VIEWS_3 } from "./games3";
import { GAME_VIEWS_4 } from "./games4";
import { GAME_VIEWS_5 } from "./games5";
import { GAME_VIEWS_6 } from "./games6";
import { GAME_VIEWS_7 } from "./games7";
import { GAME_VIEWS_8 } from "./games8";
import { GAME_VIEWS_9 } from "./games9";
import { GAME_VIEWS_10 } from "./games10";
import { GAME_VIEWS_11 } from "./games11";
import WordEntry from "./WordEntry";

export interface PhoneProps<R> {
  round: R;
  /** This player's answer (null: none yet) */
  mine: unknown;
  meId: number;
  send: (value: unknown) => void;
}

export function Answered() {
  const { t } = useTranslation();
  return (
    <div className="fiesta-phone__center">
      <p className="fiesta-phone__done">{t("fiesta.phone.answered")}</p>
    </div>
  );
}

// ── ¿EXISTE? ──────────────────────────────────────────────────────────────

function ExisteTv({ round }: { round: ExisteRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players.length);
  const answered = useFiestaStore((s) => Object.keys(s.play.answers).length);
  return (
    <div className="fiesta-play fiesta-play--center">
      <h2 className="fiesta-question">{t("fiesta.games.existe.question")}</h2>
      <Tiles letters={round.word.split("")} size="lg" />
      <span className="btn btn--deco btn--xs btn--ghost fiesta-count">
        {t("fiesta.tv.voted", { n: answered, total: players })}
      </span>
    </div>
  );
}

function ExistePhone({ round, mine, send }: PhoneProps<ExisteRound>) {
  const { t } = useTranslation();
  return (
    <>
      <section className="babel-panel babel-panel--pink fiesta-phone__card">
        <h2 className="babel-panel__label">{t("fiesta.games.existe.command")}</h2>
        <p className="fiesta-phone__word">{round.word}</p>
      </section>
      {mine === null ? (
        <div className="fiesta-phone__answers fiesta-phone__answers--big">
          <button type="button" className="btn btn--daily" onClick={() => send(true)}>
            {t("fiesta.games.existe.yes")}
          </button>
          <button type="button" className="btn btn--lose" onClick={() => send(false)}>
            {t("fiesta.games.existe.no")}
          </button>
        </div>
      ) : (
        <Answered />
      )}
    </>
  );
}

// ── INTRUSA ───────────────────────────────────────────────────────────────

function IntrusaTv({ round }: { round: IntrusaRound }) {
  const { t } = useTranslation();
  return (
    <div className="fiesta-play fiesta-play--center">
      <Tiles letters={round.letters} />
      <h2 className="fiesta-question">{t("fiesta.games.intrusa.question")}</h2>
      <div className="fiesta-options">
        {round.options.map((w, i) => (
          <div key={w} className="fiesta-option">
            <span className="btn btn--deco btn--xs">{"ABCD"[i]}</span>
            {w}
          </div>
        ))}
      </div>
    </div>
  );
}

function IntrusaPhone({ round, mine, send }: PhoneProps<IntrusaRound>) {
  const { t } = useTranslation();
  if (mine !== null) return <Answered />;
  return (
    <>
      <Tiles letters={round.letters} size="sm" />
      <p className="fiesta-phone__ask">{t("fiesta.games.intrusa.ask")}</p>
      <div className="fiesta-phone__answers">
        {round.options.map((w, i) => (
          <button key={w} type="button" className="btn" onClick={() => send(i)}>
            {w}
          </button>
        ))}
      </div>
    </>
  );
}

// ── DESORDEN ──────────────────────────────────────────────────────────────

function DesordenTv({ round }: { round: DesordenRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const answers = useFiestaStore((s) => s.play.answers);
  const { gone } = usePhaseClock(250);
  return (
    <div className="fiesta-play fiesta-play--center">
      <h2 className="fiesta-question">{t("fiesta.games.desorden.question")}</h2>
      <Tiles letters={round.letters} size="lg" className="fiesta-shake" />
      <HintWord word={round.word} shown={desordenHint(gone, round.word.length)} />
      <div className="fiesta-chips">
        {players
          .filter((p) => answers[p.id])
          .sort((a, b) => answers[a.id].ms - answers[b.id].ms)
          .map((p, i) => (
            <span key={p.id} className="btn btn--deco btn--xs btn--daily">
              {i + 1}.º {p.name}
            </span>
          ))}
      </div>
    </div>
  );
}

function DesordenPhone({ round, mine, meId, send }: PhoneProps<DesordenRound>) {
  const { t } = useTranslation();
  const { gone } = usePhaseClock(250);
  if (mine !== null) return <Answered />;
  return (
    <>
      <div className="fiesta-desorden__phone">
        <Tiles letters={round.letters} size="sm" className="fiesta-tiles--alone" />
        <HintWord word={round.word} shown={desordenHint(gone, round.word.length)} />
      </div>
      <WordEntry meId={meId} send={send} placeholder={t("fiesta.games.desorden.ask", { n: round.letters.length })} />
    </>
  );
}

// ── RELLENA ───────────────────────────────────────────────────────────────

function RellenaTv({ round }: { round: RellenaRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const answers = useFiestaStore((s) => s.play.answers);
  return (
    <div className="fiesta-play fiesta-play--center">
      <Tiles letters={round.pattern.split("").map((c) => (c === "_" ? "" : c))} size="lg" />
      <h2 className="fiesta-question">{t("fiesta.games.rellena.question")}</h2>
      <div className="fiesta-picks">
        {players.map((p) => (
          <div key={p.id} className={`fiesta-pick ${answers[p.id] ? "is-in" : ""}`}>
            <PlayerTile player={p} />
            <span>{answers[p.id] ? t("fiesta.tv.ready") : "…"}</span>
          </div>
        ))}
      </div>
      <p className="fiesta-hint">{t("fiesta.games.rellena.firstTakes")}</p>
    </div>
  );
}

function RellenaPhone({ round, mine, send }: PhoneProps<RellenaRound>) {
  const { t } = useTranslation();
  const taken = new Set(
    Object.values(useFiestaStore((s) => s.play.answers)).map((a) => a.value as string),
  );
  if (mine !== null) return <Answered />;
  return (
    <>
      <Tiles letters={round.pattern.split("").map((c) => (c === "_" ? "" : c))} size="sm" />
      <p className="fiesta-phone__ask">{t("fiesta.games.rellena.ask")}</p>
      <div className="fiesta-phone__grid">
        {round.options.map((c) => (
          <button
            key={c}
            type="button"
            className={`btn ${taken.has(c) ? "btn--ghost fiesta-taken" : ""}`}
            disabled={taken.has(c)}
            onClick={() => send(c)}
          >
            {c}
          </button>
        ))}
      </div>
    </>
  );
}

// ── LA PALABRA CORRECTA ───────────────────────────────────────────────────

function CorrectaTv({ round }: { round: CorrectaRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const answers = useFiestaStore((s) => s.play.answers);
  return (
    <div className="fiesta-play fiesta-correcta">
      <div className="fiesta-correcta__board">
        <Tiles letters={round.letters} />
        <div className="fiesta-board">
          <div
            className="wordlist"
            style={
              {
                "--wordlist-rows": Math.ceil(round.board.length / 2),
                "--wordlist-columns": 2,
                "--letters": 7,
              } as React.CSSProperties
            }
          >
            {round.board.map((b) => (
              <BoardWord
                key={b.word}
                word={b.word}
                shown={b.shown}
                className={b.target ? "fiesta-target" : ""}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="fiesta-correcta__vote">
        <h2 className="fiesta-question">{t("fiesta.games.correcta.question")}</h2>
        {round.options.map((w, i) => (
          <div key={w} className="fiesta-option fiesta-option--vote">
            <span className="btn btn--deco btn--xs">{"ABCD"[i]}</span>
            <span className="fiesta-option__word">{w}</span>
            <span className="fiesta-voters">
              {players
                .filter((p) => answers[p.id]?.value === i)
                .map((p) => (
                  <PlayerTile key={p.id} player={p} />
                ))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CorrectaPhone({ round, mine, send }: PhoneProps<CorrectaRound>) {
  const { t } = useTranslation();
  return (
    <>
      <Tiles letters={round.letters} size="sm" />
      <p className="fiesta-phone__ask">{t("fiesta.games.correcta.ask")}</p>
      <div className="fiesta-phone__answers">
        {round.options.map((w, i) => (
          <button
            key={w}
            type="button"
            className={`btn ${mine === i ? "btn--daily" : ""}`}
            aria-pressed={mine === i}
            onClick={() => send(i)}
          >
            {w}
          </button>
        ))}
      </div>
      <p className="fiesta-phone__hint">{t("fiesta.games.correcta.change")}</p>
    </>
  );
}

// ── Registry ──────────────────────────────────────────────────────────────

/* eslint-disable @typescript-eslint/no-explicit-any */
export const GAME_VIEWS: Record<
  FiestaGameId,
  { Tv: React.ComponentType<{ round: any }>; Phone: React.ComponentType<PhoneProps<any>> }
> = {
  existe: { Tv: ExisteTv, Phone: ExistePhone },
  intrusa: { Tv: IntrusaTv, Phone: IntrusaPhone },
  desorden: { Tv: DesordenTv, Phone: DesordenPhone },
  rellena: { Tv: RellenaTv, Phone: RellenaPhone },
  correcta: { Tv: CorrectaTv, Phone: CorrectaPhone },
  ...GAME_VIEWS_2,
  ...GAME_VIEWS_3,
  ...GAME_VIEWS_4,
  ...GAME_VIEWS_5,
  ...GAME_VIEWS_6,
  ...GAME_VIEWS_7,
  ...GAME_VIEWS_8,
  ...GAME_VIEWS_9,
  ...GAME_VIEWS_10,
  ...GAME_VIEWS_11,
};
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Each game's rules: three steps (keys under fiesta.games.<id>.explain
 *  and .role) */
export const EXPLAIN_STEPS: Record<FiestaGameId, number> = Object.fromEntries(
  (Object.keys(GAME_VIEWS) as FiestaGameId[]).map((id) => [id, 3]),
) as Record<FiestaGameId, number>;
export const explainSteps = (game: FiestaGameId) => EXPLAIN_STEPS[game] ?? 3;
