/** AHORCADO as drawn on the main screen and the phones */
import { useState } from "react";
import { useTranslation } from "react-i18next";

import useFiestaStore from "../../store/useFiestaStore";
import {
  AHORCADO_LIVES,
  AHORCADO_TURN_MS,
  shownWord,
  type AhorcadoRound,
  type AhorcadoX,
} from "../../modes/fiesta/games4";
import { alphabetFor } from "../../modes/fiesta/words";
import type { PhoneProps } from "./games";
import { useElapsed, useX } from "./games2";
import { Flash, PlayerTile, Tiles } from "./parts";
import WordEntry from "./WordEntry";
import { usePlayLanguage } from "../../i18n/playLanguage";

/** The hangman, drawn from the ground up: one more piece for each wrong
 *  letter (ground, post, beam, rope, head, body, arms, legs: 10) */
export function Gallows({ misses, className = "" }: { misses: number; className?: string }) {
  const pieces = [
    <line key="ground" className="fiesta-gallows__wood" x1="8" y1="104" x2="62" y2="104" />,
    <line key="post" className="fiesta-gallows__wood" x1="25" y1="104" x2="25" y2="8" />,
    <path key="beam" className="fiesta-gallows__wood" d="M25 8H70M25 26 42 8" />,
    <line key="rope" x1="70" y1="8" x2="70" y2="26" />,
    <circle key="head" cx="70" cy="36" r="10" />,
    <line key="body" x1="70" y1="46" x2="70" y2="74" />,
    <line key="armL" x1="70" y1="54" x2="57" y2="66" />,
    <line key="armR" x1="70" y1="54" x2="83" y2="66" />,
    <line key="legL" x1="70" y1="74" x2="59" y2="92" />,
    <line key="legR" x1="70" y1="74" x2="81" y2="92" />,
  ];
  return (
    <svg
      className={`fiesta-gallows ${misses >= AHORCADO_LIVES ? "is-hanged" : ""} ${className}`}
      viewBox="0 0 100 110"
      aria-hidden="true"
    >
      <g className="fiesta-gallows__man">{pieces.slice(0, misses)}</g>
    </svg>
  );
}

function useAhorcado(round: AhorcadoRound) {
  const x = useX<AhorcadoX>();
  const players = useFiestaStore((s) => s.players);
  const asked = x?.asked ?? [];
  const wrong = asked.filter((c) => !round.word.includes(c));
  const turn = players.find((p) => p.id === x?.turn) ?? null;
  return { x, players, asked, wrong, turn, misses: x?.misses ?? 0 };
}

function AhorcadoTv({ round }: { round: AhorcadoRound }) {
  const { t } = useTranslation();
  const { x, players, wrong, turn, misses, asked } = useAhorcado(round);
  const elapsed = useElapsed(250);
  const ev = x?.event ?? null;
  const by = players.find((p) => p.id === ev?.by)?.name ?? "";
  const left = Math.max(0, Math.ceil((AHORCADO_TURN_MS - (elapsed - (x?.turnAt ?? 0))) / 1000));
  return (
    <div className="fiesta-play fiesta-ahorcado">
      <div className="fiesta-ahorcado__stage">
        <Gallows misses={misses} />
        <div className="fiesta-ahorcado__side">
          <Tiles letters={shownWord(round.word, asked)} size="lg" className="fiesta-ahorcado__word" />
          <div className="fiesta-ahorcado__wrong">
            <span className="btn btn--deco btn--xs fiesta-count">
              {t("fiesta.games.ahorcado.misses", { n: misses, total: AHORCADO_LIVES })}
            </span>
            {wrong.map((c) => (
              <s key={c} className="fiesta-ahorcado__miss">
                {c}
              </s>
            ))}
          </div>
          <div className="fiesta-ahorcado__turn">
            {turn ? (
              <>
                <PlayerTile player={turn} size="lg" />
                <span>{t("fiesta.games.ahorcado.turn", { name: turn.name })}</span>
                <small>{t("fiesta.games.ahorcado.secs", { n: left })}</small>
              </>
            ) : (
              <span>{t("fiesta.games.ahorcado.passing")}</span>
            )}
          </div>
          <p className="fiesta-hint">{t("fiesta.games.ahorcado.solveHint")}</p>
        </div>
      </div>
      {ev && (
        <Flash trigger={ev.at} tone={ev.kind === "hit" || ev.kind === "solved" ? "good" : "bad"}>
          {t(`fiesta.games.ahorcado.ev.${ev.kind}`, { name: by, letter: ev.letter ?? "", n: ev.n ?? 0 })}
        </Flash>
      )}
    </div>
  );
}

function AhorcadoPhone({ round, meId, send }: PhoneProps<AhorcadoRound>) {
  const { t } = useTranslation();
  const playLanguage = usePlayLanguage();
  const { x, asked, turn, misses } = useAhorcado(round);
  const mine = x?.turn === meId;
  const lostTurn = !!x?.skip.includes(meId);
  // Guessing the word: the keyboard instead of the letters
  const [solving, setSolving] = useState(false);
  if (solving) {
    return (
      <>
        <Tiles letters={shownWord(round.word, asked)} size="sm" className="fiesta-ahorcado__word" />
        <p className="fiesta-phone__ask">{t("fiesta.games.ahorcado.solveAsk")}</p>
        <button type="button" className="btn btn--ghost btn--sm mx-auto" onClick={() => setSolving(false)}>
          {t("fiesta.games.ahorcado.backToLetters")}
        </button>
        <WordEntry meId={meId} send={send} placeholder={t("fiesta.games.ahorcado.solvePlaceholder")} />
      </>
    );
  }
  return (
    <>
      <Tiles letters={shownWord(round.word, asked)} size="sm" className="fiesta-ahorcado__word" />
      <p className="fiesta-phone__hint">{t("fiesta.games.ahorcado.misses", { n: misses, total: AHORCADO_LIVES })}</p>
      <div className={`fiesta-patata-turn ${mine ? "is-mine" : ""}`}>
        <strong>
          {mine
            ? t("fiesta.games.ahorcado.yours")
            : turn
              ? t("fiesta.games.ahorcado.turn", { name: turn.name })
              : t("fiesta.games.ahorcado.passing")}
        </strong>
        {lostTurn && !mine && <small>{t("fiesta.games.ahorcado.lostTurn")}</small>}
      </div>
      {/* The letters: only on your turn (the ones asked, crossed out) */}
      <div className="fiesta-ahorcado__keys">
        {alphabetFor(playLanguage).toUpperCase()
          .split("")
          .map((c) => (
            <button
              key={c}
              type="button"
              className={`fiesta-ahorcado__key ${asked.includes(c) ? (round.word.includes(c) ? "is-hit" : "is-miss") : ""}`}
              disabled={!mine || asked.includes(c)}
              onClick={() => send(c)}
            >
              {c}
            </button>
          ))}
      </div>
      {/* Solving it: anyone, any time */}
      <button type="button" className="btn btn--lose fiesta-ahorcado__solve" onClick={() => setSolving(true)}>
        {t("fiesta.games.ahorcado.solve")}
      </button>
    </>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const GAME_VIEWS_4: Record<
  "ahorcado",
  { Tv: React.ComponentType<{ round: any }>; Phone: React.ComponentType<PhoneProps<any>> }
> = {
  ahorcado: { Tv: AhorcadoTv, Phone: AhorcadoPhone },
};
/* eslint-enable @typescript-eslint/no-explicit-any */
