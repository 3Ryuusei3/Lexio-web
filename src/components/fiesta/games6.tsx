/** ÚNICA, TELEPATÍA and FAROL as drawn on the main screen and the phones */
import { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import FitText from "../../atoms/FitText";
import useFiestaStore from "../../store/useFiestaStore";
import {
  FAROL_BITE,
  FAROL_RIGHT,
  farolPhaseMs,
  type FarolRound,
  type FarolX,
  type TelepatiaRound,
  type UnicaRound,
} from "../../modes/fiesta/games6";
import { primeMobileKeyboard } from "../../utils/mobileKeyboard";
import type { PhoneProps } from "./games";
import { useElapsed, useX } from "./games2";
import { FuseBar, PlayerTile, Tiles, usePhones } from "./parts";
import Whose from "./Whose";
import WordEntry, { TypingContext } from "./WordEntry";

function Answered() {
  const { t } = useTranslation();
  return (
    <div className="fiesta-phone__center">
      <p className="fiesta-phone__done">{t("fiesta.phone.answered")}</p>
    </div>
  );
}

/** Who has done it already (never what) */
function Picks({ done }: { done: (id: number) => boolean }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  return (
    <div className="fiesta-picks">
      {players.map((p) => (
        <div key={p.id} className={`fiesta-pick ${done(p.id) ? "is-in" : ""}`}>
          <PlayerTile player={p} />
          <span>{done(p.id) ? t("fiesta.tv.ready") : "…"}</span>
        </div>
      ))}
    </div>
  );
}

/** How a word starts: its letters, and the rest to come */
function Start({ letters, size, className = "" }: { letters: string; size: "sm" | "lg"; className?: string }) {
  return (
    <div className={`fiesta-start fiesta-start--${size} ${className}`}>
      <Tiles letters={letters.split("")} size={size} />
      <span className="fiesta-start__rest" aria-hidden="true">
        …
      </span>
    </div>
  );
}

// ── ÚNICA ─────────────────────────────────────────────────────────────────

function UnicaTv({ round }: { round: UnicaRound }) {
  const { t } = useTranslation();
  const answers = useFiestaStore((s) => s.play.answers);
  return (
    <div className="fiesta-play fiesta-play--center">
      <h2 className="fiesta-question">{t("fiesta.games.unica.question")}</h2>
      <Tiles letters={round.letters} size="lg" />
      <Picks done={(id) => !!answers[id]} />
      <p className="fiesta-hint">{t("fiesta.games.unica.longer")}</p>
    </div>
  );
}

function UnicaPhone({ round, mine, meId, send }: PhoneProps<UnicaRound>) {
  if (mine !== null) return <Answered />;
  return (
    <>
      <Tiles letters={round.letters} size="sm" className="fiesta-tiles--alone" />
      <WordEntry meId={meId} send={send} />
    </>
  );
}

// ── TELEPATÍA ─────────────────────────────────────────────────────────────

function TelepatiaTv({ round }: { round: TelepatiaRound }) {
  const { t } = useTranslation();
  const answers = useFiestaStore((s) => s.play.answers);
  return (
    <div className="fiesta-play fiesta-play--center">
      <h2 className="fiesta-question">{t("fiesta.games.telepatia.question")}</h2>
      <Start letters={round.start} size="lg" />
      <Picks done={(id) => !!answers[id]} />
      <p className="fiesta-hint">{t("fiesta.games.telepatia.same")}</p>
    </div>
  );
}

function TelepatiaPhone({ round, mine, meId, send }: PhoneProps<TelepatiaRound>) {
  if (mine !== null) return <Answered />;
  return (
    <>
      <Start letters={round.start} size="sm" className="fiesta-phone__middle" />
      <WordEntry meId={meId} send={send} />
    </>
  );
}

// ── FAROL ─────────────────────────────────────────────────────────────────

/** Tiles of the ones who voted a word; the rest, as a number */
const VOTERS_SHOWN = 5;

function FarolTv({ round }: { round: FarolRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const x = useX<FarolX>();
  const elapsed = useElapsed(100);
  if (!x) return null;
  const turn = round.turns[x.t];
  const total = farolPhaseMs(x.phase);
  const showing = x.phase === "show" || x.phase === "end";
  return (
    <div className="fiesta-play fiesta-play--center fiesta-farol">
      <div className="fiesta-counts">
        <span className="btn btn--deco btn--xs fiesta-count">
          {t("fiesta.games.farol.word", { n: x.t + 1, total: round.turns.length })}
        </span>
        {/* (with 12 players there is no room for a tile each) */}
        {x.phase === "vote" && (
          <span className="btn btn--deco btn--xs btn--ghost fiesta-count">
            {t("fiesta.tv.voted", { n: Object.keys(x.votes).length, total: players.length })}
          </span>
        )}
      </div>
      {x.phase === "write" ? (
        <>
          <h2 className="fiesta-question">{t("fiesta.games.farol.write")}</h2>
          <Start key={x.t} letters={turn.start} size="lg" />
          <Picks done={(id) => !!x.fakes[id]} />
        </>
      ) : (
        <>
          <h2 className="fiesta-question">
            {showing ? t("fiesta.reveal.exists", { word: turn.word }) : t("fiesta.games.farol.vote")}
          </h2>
          <div
            className={`fiesta-farol__options ${x.options.length > 9 ? "is-many" : ""}`}
            style={{ "--cols": x.options.length > 9 ? 5 : x.options.length > 4 ? 3 : 2 } as React.CSSProperties}
          >
            {x.options.map((o, i) => {
              const by = players.find((p) => p.id === o.by);
              const voters = showing ? players.filter((p) => x.votes[p.id] === i) : [];
              return (
                <div key={o.word} className={`fiesta-farol__option ${showing ? (o.real ? "is-real" : "is-fake") : ""}`}>
                  <b>{o.word}</b>
                  {showing && (
                    <span className="fiesta-farol__foot">
                      <small>
                        {o.real ? (
                          t("fiesta.games.farol.real")
                        ) : (
                          <FitText>{t("fiesta.games.farol.by", { name: by?.name ?? t("fiesta.games.farol.tv") })}</FitText>
                        )}
                      </small>
                      <span className="fiesta-voters">
                        {voters.slice(0, voters.length > VOTERS_SHOWN ? VOTERS_SHOWN - 1 : VOTERS_SHOWN).map((p) => (
                          <PlayerTile key={p.id} player={p} />
                        ))}
                        {voters.length > VOTERS_SHOWN && <b>+{voters.length - VOTERS_SHOWN + 1}</b>}
                      </span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
      {!showing && <FuseBar gone={Math.max(0, Math.min(1, (elapsed - x.at) / total))} />}
    </div>
  );
}

function FarolPhone({ round, meId, send }: PhoneProps<FarolRound>) {
  const { t } = useTranslation();
  const x = useX<FarolX>();
  const players = useFiestaStore((s) => s.players);
  const phones = usePhones();
  const setTyping = useContext(TypingContext);
  // Yours, at once (the main screen's answer takes a moment)
  const [tapped, setTapped] = useState<{ t: number; v: number } | null>(null);
  useEffect(() => () => setTyping(false), [setTyping]);
  if (!x) return null;
  const turn = round.turns[x.t];
  if (x.phase === "write") {
    if (x.fakes[meId])
      return (
        <div className="fiesta-phone__center">
          <p className="fiesta-phone__word">{x.fakes[meId]}</p>
          <p className="fiesta-phone__done">{t("fiesta.phone.answered")}</p>
        </div>
      );
    return (
      <>
        <Start key={x.t} letters={turn.start} size="sm" className="fiesta-phone__middle" />
        <WordEntry key={`w${x.t}`} meId={meId} send={send} placeholder={t("fiesta.games.farol.placeholder")} />
      </>
    );
  }
  if (x.phase === "vote") {
    const voted = x.votes[meId] ?? (tapped?.t === x.t ? tapped.v : undefined);
    if (voted !== undefined)
      return (
        <div className="fiesta-phone__center">
          <p className="fiesta-phone__word">{x.options[voted].word}</p>
          <p className="fiesta-phone__done">{t("fiesta.phone.answered")}</p>
        </div>
      );
    return (
      <>
        <p className="fiesta-phone__ask">{t("fiesta.games.farol.vote")}</p>
        <div className={`fiesta-farol__votes ${x.options.length > 5 ? "is-many" : ""}`}>
          {x.options.map((o, i) => (
            <button
              key={o.word}
              type="button"
              className="btn fiesta-farol__vote"
              disabled={o.by === meId}
              onClick={() => {
                setTapped({ t: x.t, v: i });
                // (this tap opens the keyboard for the next word: iOS only
                // does it with one)
                if (x.t + 1 < round.turns.length) {
                  setTyping(true);
                  primeMobileKeyboard();
                }
                send({ v: i, t: x.t });
              }}
            >
              {o.word}
              {o.by === meId && <small>{t("fiesta.games.farol.yours")}</small>}
            </button>
          ))}
        </div>
      </>
    );
  }
  // How it went for you: the rest is on the TV
  const vote = x.votes[meId];
  const chosen = vote === undefined ? undefined : x.options[vote];
  const mine = x.options.findIndex((o) => o.by === meId);
  const fooled = mine < 0 ? 0 : Object.values(x.votes).filter((v) => v === mine).length;
  const nobody = phones ? "fiesta.games.farol.tv_phones" : "fiesta.games.farol.tv";
  const fooler = chosen && !chosen.real ? (players.find((p) => p.id === chosen.by)?.name ?? t(nobody)) : "";
  const pts = (chosen?.real ? FAROL_RIGHT : 0) + fooled * FAROL_BITE;
  return (
    <div className="fiesta-phone__center fiesta-farol__mine">
      <div className={`fiesta-phone__verdict ${chosen?.real ? "is-good" : chosen ? "is-bad" : "is-none"}`}>
        <span>
          {chosen?.real
            ? t("fiesta.result.youRight")
            : chosen
              ? t("fiesta.games.farol.fooledBy", { name: fooler })
              : t("fiesta.result.youNone")}
        </span>
        {pts > 0 && <strong>+{pts}</strong>}
      </div>
      {fooled > 0 && <span className="fiesta-tag fiesta-tag--hot">{t("fiesta.games.farol.fooled", { count: fooled })}</span>}
      {/* No main screen: which one was real, and who made up the rest */}
      {phones && (
        <Whose
          list={x.options.map((o) => ({
            key: o.word,
            word: o.word,
            player: players.find((p) => p.id === o.by),
            note: o.real ? t("fiesta.games.farol.real") : o.by === null ? t("fiesta.games.farol.by", { name: t(nobody) }) : undefined,
            tone: o.real ? "good" : o.by === meId ? "mine" : "",
          }))}
        />
      )}
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const GAME_VIEWS_6: Record<
  "unica" | "telepatia" | "farol",
  { Tv: React.ComponentType<{ round: any }>; Phone: React.ComponentType<PhoneProps<any>> }
> = {
  unica: { Tv: UnicaTv, Phone: UnicaPhone },
  telepatia: { Tv: TelepatiaTv, Phone: TelepatiaPhone },
  farol: { Tv: FarolTv, Phone: FarolPhone },
};
/* eslint-enable @typescript-eslint/no-explicit-any */
