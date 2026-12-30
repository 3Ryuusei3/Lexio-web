/** DIEZ LETRAS as drawn on the main screen and the phones */
import { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { SHUFFLE_INTERVAL } from "../../constant";
import FitText from "../../atoms/FitText";
import useFiestaStore from "../../store/useFiestaStore";
import {
  DIEZ_LETTERS,
  DIEZ_VOWELS,
  diezGain,
  diezHand,
  diezPhaseMs,
  diezTop,
  diezTotal,
  type DiezRound,
  type DiezX,
} from "../../modes/fiesta/games11";
import { primeMobileKeyboard } from "../../utils/mobileKeyboard";
import type { PhoneProps } from "./games";
import { DancingTiles, useElapsed, useX } from "./games2";
import { BoardWord, FuseBar, PlayerTile, roundStartsAt, usePhones } from "./parts";
import Whose from "./Whose";
import WordEntry, { TypingContext } from "./WordEntry";

/** What a vote means: ten tiles, that many of them vowels */
function Mix({ vowels }: { vowels: number }) {
  return (
    <span className="fiesta-diez__mix" aria-hidden="true">
      {Array.from({ length: DIEZ_LETTERS }, (_, i) => (
        <i key={i} className={i < vowels ? "is-vowel" : ""} />
      ))}
    </span>
  );
}

/** The turn's letters, dropping when they come out */
const Letters = ({ letters, at, size }: { letters: string; at: number; size: "sm" | "lg" }) => (
  <DancingTiles letters={letters.split("")} every={SHUFFLE_INTERVAL} size={size} from={roundStartsAt() + at} />
);

function DiezTv({ round }: { round: DiezRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const team = useFiestaStore((s) => s.team);
  const x = useX<DiezX>();
  const elapsed = useElapsed(100);
  if (!x) return null;
  const hand = diezHand(round, x);
  const showing = x.phase === "show" || x.phase === "end";
  const mine = x.best[x.t] ?? {};
  const top = diezTop(x);
  const ranked = [...players].sort((a, b) => (mine[b.id]?.length ?? 0) - (mine[a.id]?.length ?? 0));
  return (
    <div className={`fiesta-play fiesta-play--center fiesta-diez ${players.length > 6 ? "is-many" : ""}`}>
      <div className="fiesta-counts">
        <span className="btn btn--deco btn--xs fiesta-count">
          {t("fiesta.tv.roundOf", { n: x.t + 1, total: round.turns.length })}
        </span>
        {hand && <span className="btn btn--deco btn--xs btn--ghost fiesta-count">{t("fiesta.games.diez.vowels", { count: x.vowels[x.t] })}</span>}
        {/* (while they write, only what the turns before added up to) */}
        {team === "juntos" && (
          <span className="btn btn--deco btn--xs btn--daily fiesta-count">
            {t("fiesta.games.diez.team", { n: diezTotal(x) - (x.phase === "write" ? top : 0), total: round.goal })}
          </span>
        )}
      </div>
      {x.phase === "vote" ? (
        <>
          <h2 className="fiesta-question">{t("fiesta.games.diez.vote")}</h2>
          <div className="fiesta-diez__options">
            {DIEZ_VOWELS.map((v) => (
              <div key={v} className="fiesta-diez__option">
                <b>{v}</b>
                <Mix vowels={v} />
                <span className="fiesta-voters">
                  {players
                    .filter((p) => x.votes[p.id] === v)
                    .map((p) => (
                      <PlayerTile key={p.id} player={p} />
                    ))}
                </span>
              </div>
            ))}
          </div>
        </>
      ) : (
        hand && (
          <>
            <Letters key={x.t} letters={hand.letters} at={x.at} size="lg" />
            {showing ? (
              <>
                <div className="fiesta-diez__words">
                  {ranked.map((p) => (
                    <div key={p.id} className={`fiesta-diez__word ${mine[p.id]?.length === top ? "is-top" : ""}`}>
                      <PlayerTile player={p} />
                      {mine[p.id] ? <BoardWord word={mine[p.id]} shown /> : <span className="fiesta-diez__none">{t("fiesta.games.diez.none")}</span>}
                      {mine[p.id] && <b>+{diezGain(x, p.id)}</b>}
                    </div>
                  ))}
                </div>
                <p className="fiesta-hint fiesta-diez__best">{t("fiesta.games.diez.best", { word: hand.best, n: hand.best.length })}</p>
              </>
            ) : (
              <>
                {/* Who has one: how long it is, at the end */}
                <div className="fiesta-picks">
                  {players.map((p) => (
                    <div key={p.id} className={`fiesta-pick ${mine[p.id] ? "is-in" : ""}`}>
                      <PlayerTile player={p} />
                      <span>{mine[p.id] ? t("fiesta.games.diez.has") : "…"}</span>
                    </div>
                  ))}
                </div>
                <p className="fiesta-hint">{t("fiesta.games.diez.secret")}</p>
              </>
            )}
          </>
        )
      )}
      {!showing && <FuseBar gone={Math.max(0, Math.min(1, (elapsed - x.at) / diezPhaseMs(x.phase)))} />}
    </div>
  );
}

function DiezPhone({ round, meId, send }: PhoneProps<DiezRound>) {
  const { t } = useTranslation();
  const x = useX<DiezX>();
  const players = useFiestaStore((s) => s.players);
  const phones = usePhones();
  const juntos = useFiestaStore((s) => s.team === "juntos");
  const setTyping = useContext(TypingContext);
  // Yours, at once (the main screen's answer takes a moment)
  const [tapped, setTapped] = useState<{ t: number; v: number } | null>(null);
  useEffect(() => () => setTyping(false), [setTyping]);
  if (!x) return null;
  const hand = diezHand(round, x);
  const mine = x.best[x.t]?.[meId];

  if (x.phase === "vote" || !hand) {
    const voted = x.votes[meId] ?? (tapped?.t === x.t ? tapped.v : undefined);
    if (voted !== undefined)
      return (
        <div className="fiesta-phone__center">
          <p className="fiesta-phone__word">{t("fiesta.games.diez.vowels", { count: voted })}</p>
          <p className="fiesta-phone__done">{t("fiesta.phone.answered")}</p>
        </div>
      );
    return (
      <>
        <p className="fiesta-phone__ask">{t("fiesta.games.diez.vote")}</p>
        <div className="fiesta-diez__votes">
          {DIEZ_VOWELS.map((v) => (
            <button
              key={v}
              type="button"
              className="btn fiesta-diez__vote"
              aria-label={t("fiesta.games.diez.vowels", { count: v })}
              onClick={() => {
                setTapped({ t: x.t, v });
                // (this tap opens the keyboard for the word: iOS only does
                // it with one)
                setTyping(true);
                primeMobileKeyboard();
                send({ v, t: x.t });
              }}
            >
              <b>{v}</b>
              <Mix vowels={v} />
            </button>
          ))}
        </div>
      </>
    );
  }

  if (x.phase === "write")
    return (
      <>
        <Letters key={x.t} letters={hand.letters} at={x.at} size="sm" />
        <section className="babel-panel babel-panel--pink fiesta-phone__card fiesta-longest-mine">
          <h2 className="babel-panel__label">{t("fiesta.games.diez.yours")}</h2>
          <p className="fiesta-phone__word">{mine ? `${mine} · ${mine.length}` : "–"}</p>
        </section>
        <WordEntry key={`w${x.t}`} meId={meId} send={(w) => send({ w, t: x.t })} />
      </>
    );

  // How the turn went for you (the rest is on the TV, if there is one)
  const top = diezTop(x);
  const longest = !!mine && mine.length === top;
  return (
    <div className="fiesta-phone__center fiesta-diez__mine">
      <div className={`fiesta-phone__verdict ${longest ? "is-good" : "is-none"}`}>
        <span>{longest ? t("fiesta.games.diez.longest") : mine ? <FitText>{mine}</FitText> : t("fiesta.games.diez.none")}</span>
        {mine && <strong>+{diezGain(x, meId)}</strong>}
      </div>
      {phones && juntos && (
        <span className="fiesta-tag fiesta-tag--team">{t("fiesta.games.diez.team", { n: diezTotal(x), total: round.goal })}</span>
      )}
      {phones && (
        <Whose
          list={[...players]
            .sort((a, b) => (x.best[x.t][b.id]?.length ?? 0) - (x.best[x.t][a.id]?.length ?? 0))
            .map((p) => {
              const w = x.best[x.t][p.id];
              return { key: String(p.id), word: w ?? "–", player: p, tone: w && w.length === top ? "good" : p.id === meId ? "mine" : "" };
            })}
        />
      )}
      <p className="fiesta-phone__ask">{t("fiesta.games.diez.best", { word: hand.best, n: hand.best.length })}</p>
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const GAME_VIEWS_11: Record<
  "diez",
  { Tv: React.ComponentType<{ round: any }>; Phone: React.ComponentType<PhoneProps<any>> }
> = {
  diez: { Tv: DiezTv, Phone: DiezPhone },
};
/* eslint-enable @typescript-eslint/no-explicit-any */
