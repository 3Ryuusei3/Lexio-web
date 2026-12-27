/** SE DESTAPA, ESCALERA, LEXIDLE and PAREJAS as drawn on the main screen
 *  and the phones */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import useFiestaStore from "../../store/useFiestaStore";
import {
  DESTAPA_HIDDEN_POINTS,
  ESCALERA_TURN_MS,
  LEXIDLE_GUESS_MS,
  LEXIDLE_LEN,
  LEXIDLE_TRIES,
  PAREJAS_PREVIEW_MS,
  destapaShown,
  destapaTiles,
  isAnagramPair,
  parejasCards,
  type DestapaRound,
  type EscaleraRound,
  type EscaleraX,
  type LexidleRound,
  type LexidleX,
  type Mark,
  type ParejasRound,
  type ParejasX,
} from "../../modes/fiesta/games5";
import { alphabetFor } from "../../modes/fiesta/words";
import type { PhoneProps } from "./games";
import { useElapsed, useX } from "./games2";
import { Flash, PlayerTile, Tiles, playerColor, usePhones } from "./parts";
import WordEntry from "./WordEntry";
import FitText from "../../atoms/FitText";
import { usePlayLanguage } from "../../i18n/playLanguage";

const secsLeft = (ms: number) => Math.max(0, Math.ceil(ms / 1000));

function Answered() {
  const { t } = useTranslation();
  return (
    <div className="fiesta-phone__center">
      <p className="fiesta-phone__done">{t("fiesta.phone.answered")}</p>
    </div>
  );
}

// ── SE DESTAPA ────────────────────────────────────────────────────────────

function DestapaTv({ round }: { round: DestapaRound }) {
  const { t } = useTranslation();
  const elapsed = useElapsed(120);
  const hidden = round.word.length - destapaShown(round, elapsed);
  return (
    <div className="fiesta-play fiesta-play--center fiesta-destapa">
      <Tiles letters={destapaTiles(round, elapsed)} size="lg" className="fiesta-destapa__word" />
      <span className="btn btn--deco btn--xs fiesta-count">
        {t("fiesta.games.destapa.hidden", { n: hidden, points: DESTAPA_HIDDEN_POINTS })}
      </span>
    </div>
  );
}

function DestapaPhone({ round, mine, meId, send }: PhoneProps<DestapaRound>) {
  const elapsed = useElapsed(150);
  return (
    <>
      <Tiles letters={destapaTiles(round, elapsed)} size="sm" className={`fiesta-destapa__word ${mine === null ? "fiesta-tiles--alone" : ""}`} />
      {mine !== null ? <Answered /> : <WordEntry meId={meId} send={send} />}
    </>
  );
}

// ── ESCALERA ──────────────────────────────────────────────────────────────

/** A ladder's word: the letter that changed from the one before, marked */
function Rung({
  word,
  prev,
  tone = "",
  size,
  hint,
}: {
  word: string;
  prev?: string;
  tone?: string;
  size?: "sm" | "lg";
  /** The letter to change (and the one to put), marked */
  hint?: EscaleraX["hint"];
}) {
  return (
    <div className={`selectedWord fiesta-tiles fiesta-rung ${size ? `fiesta-tiles--${size}` : ""} ${tone}`}>
      {word.split("").map((c, i) => (
        <span key={i} className={`selectedLetter ${prev && prev[i] !== c ? "is-changed" : ""} ${hint?.index === i ? "is-hint" : ""}`}>
          {c}
          {hint?.index === i && hint.letter && <b className="fiesta-rung__put">{hint.letter}</b>}
        </span>
      ))}
    </div>
  );
}

/** The rungs that fit: the start, the last ones (with "…" between) */
const LADDER_SHOWN = 6;
function Ladder({ round, x, size }: { round: EscaleraRound; x: EscaleraX | undefined; size?: "sm" | "lg" }) {
  const chain = x?.chain ?? [round.start];
  const from = Math.max(1, chain.length - (LADDER_SHOWN - 1));
  const players = useFiestaStore((s) => s.players);
  return (
    <div className="fiesta-ladder">
      <Rung word={chain[0]} size={size} tone="is-start" hint={chain.length === 1 ? x?.hint : null} />
      {from > 1 && <span className="fiesta-ladder__more">⋮</span>}
      {chain.slice(from).map((w, k) => {
        const i = from + k;
        const who = players.find((p) => p.id === x?.by[i - 1]);
        return (
          <div key={i} className="fiesta-ladder__row">
            <Rung word={w} prev={chain[i - 1]} size={size} hint={i === chain.length - 1 ? x?.hint : null} />
            {who && size === "lg" && <PlayerTile player={who} />}
          </div>
        );
      })}
      {x?.reachedBy == null && (
        <>
          {/* The steps still needed at least, as empty rungs */}
          {Array.from({ length: Math.min(4, Math.max(0, (x?.dist ?? round.min) - 1)) }, (_, k) => (
            <Rung key={`gap${k}`} word={" ".repeat(round.target.length)} size={size} tone="is-gap" />
          ))}
          {(x?.dist ?? round.min) - 1 > 4 && <span className="fiesta-ladder__more">⋮</span>}
          <Rung word={round.target} size={size} tone="is-target" />
        </>
      )}
    </div>
  );
}

function useTurn(x: EscaleraX | undefined) {
  const players = useFiestaStore((s) => s.players);
  const elapsed = useElapsed(250);
  return {
    turn: players.find((p) => p.id === x?.turn) ?? null,
    left: secsLeft(ESCALERA_TURN_MS - (elapsed - (x?.turnAt ?? 0))),
    players,
  };
}

function EscaleraTv({ round }: { round: EscaleraRound }) {
  const { t } = useTranslation();
  const x = useX<EscaleraX>();
  const { turn, left, players } = useTurn(x);
  const ev = x?.event ?? null;
  const by = players.find((p) => p.id === ev?.by)?.name ?? "";
  const dist = x?.dist ?? round.min;
  return (
    <div className="fiesta-play fiesta-escalera">
      <Ladder round={round} x={x} size="lg" />
      <div className="fiesta-escalera__side">
        <span className="fiesta-tag fiesta-tag--hot fiesta-escalera__left">
          {dist === 1 ? t("fiesta.games.escalera.leftOne") : t("fiesta.games.escalera.left", { n: dist })}
        </span>
        {x?.hint && (
          <span className="btn btn--deco btn--xs fiesta-count">
            {x.hint.letter ? t("fiesta.games.escalera.hintPut", { letter: x.hint.letter }) : t("fiesta.games.escalera.hintChange")}
          </span>
        )}
        <div className="fiesta-ahorcado__turn">
          {turn ? (
            <>
              <PlayerTile player={turn} size="lg" />
              <span>{t("fiesta.games.escalera.turn", { name: turn.name })}</span>
              <small>{t("fiesta.games.escalera.secs", { n: left })}</small>
            </>
          ) : (
            <span>{t("fiesta.games.escalera.passing")}</span>
          )}
        </div>
      </div>
      {ev && (
        <Flash trigger={ev.at} tone={ev.kind === "closer" || ev.kind === "done" ? "good" : "bad"}>
          {t(`fiesta.games.escalera.ev.${ev.kind}`, { name: by, word: ev.word ?? "" })}
        </Flash>
      )}
    </div>
  );
}

function EscaleraPhone({ round, meId, send }: PhoneProps<EscaleraRound>) {
  const { t } = useTranslation();
  const x = useX<EscaleraX>();
  const { turn } = useTurn(x);
  const mine = x?.turn === meId;
  const current = x?.chain[x.chain.length - 1] ?? round.start;
  return (
    <>
      <div className="fiesta-escalera__phone">
        <Rung word={current} size="sm" hint={x?.hint} />
        <small>{t("fiesta.games.escalera.left", { n: x?.dist ?? round.min })}</small>
        <Rung word={round.target} size="sm" tone="is-target" />
      </div>
      <div className={`fiesta-patata-turn ${mine ? "is-mine" : ""}`}>
        <strong>
          {mine
            ? t("fiesta.games.escalera.yours")
            : turn
              ? t("fiesta.games.escalera.turn", { name: turn.name })
              : t("fiesta.games.escalera.passing")}
        </strong>
      </div>
      {/* (not your turn yet: the word can be ready) */}
      <WordEntry meId={meId} send={send} hold={!mine} />
    </>
  );
}

// ── LEXIDLE ───────────────────────────────────────────────────────────────

/** A try's letters with their colours ("" letters: not known yet) */
function LexRow({ letters, marks, size }: { letters: string[]; marks?: (Mark | "")[]; size?: "sm" | "lg" }) {
  return (
    <div className={`selectedWord fiesta-tiles fiesta-lex__row ${size ? `fiesta-tiles--${size}` : ""}`}>
      {Array.from({ length: LEXIDLE_LEN }, (_, i) => (
        <span
          key={i}
          className={`selectedLetter fiesta-lex__t ${marks?.[i] ? `is-${marks[i]}` : ""} ${letters[i] ? "" : "hidden"}`}
        >
          {letters[i] || "?"}
        </span>
      ))}
    </div>
  );
}

/** What the group knows of the word: its green letters in place */
const groupRow = (x: LexidleX | undefined) => ({
  letters: x?.greens ?? [],
  marks: (x?.greens ?? []).map((g): Mark | "" => (g ? "g" : "")),
});

/** The letters as a keyboard: green, yellow, out, or not tried */
function LexKeys({ x }: { x: LexidleX | undefined }) {
  const playLanguage = usePlayLanguage();
  const greens = new Set(x?.greens.filter(Boolean));
  const yellows = new Set(x?.yellows);
  const greys = new Set(x?.greys);
  return (
    <div className="fiesta-lex__keys">
      {alphabetFor(playLanguage).toUpperCase()
        .split("")
        .map((c) => (
          <span
            key={c}
            className={`fiesta-lex__key ${greens.has(c) ? "is-g" : yellows.has(c) ? "is-y" : greys.has(c) ? "is-x" : ""}`}
          >
            {c}
          </span>
        ))}
    </div>
  );
}

function useLexClock(x: LexidleX | undefined) {
  const elapsed = useElapsed(250);
  const at = x?.at ?? 0;
  return { showing: elapsed < at, left: secsLeft(at + LEXIDLE_GUESS_MS - elapsed) };
}

/** (the word itself only comes out in the result) */
function LexidleTv() {
  const { t } = useTranslation();
  const x = useX<LexidleX>();
  const players = useFiestaStore((s) => s.players);
  const { showing, left } = useLexClock(x);
  const sent = Object.keys(x?.pending ?? {}).length;
  const tryNo = Math.min(LEXIDLE_TRIES, (x?.r ?? 0) + (showing ? 0 : 1));
  return (
    <div className="fiesta-play fiesta-lex">
      <div className="fiesta-counts">
        <span className="btn btn--deco btn--xs fiesta-count">{t("fiesta.games.lexidle.try", { n: tryNo, total: LEXIDLE_TRIES })}</span>
        {showing ? (
          <span className="btn btn--deco btn--xs btn--daily fiesta-count">{t("fiesta.games.lexidle.reveal")}</span>
        ) : (
          <>
            <span className="btn btn--deco btn--xs fiesta-count">{t("fiesta.games.lexidle.sent", { n: sent, total: players.length })}</span>
            <span className="btn btn--deco btn--xs fiesta-count">{t("fiesta.games.lexidle.secs", { n: left })}</span>
          </>
        )}
      </div>
      <div className="fiesta-lex__stage">
        <section className="babel-panel babel-panel--pink fiesta-lex__group">
          <h2 className="babel-panel__label">{t("fiesta.games.lexidle.group")}</h2>
          <LexRow {...groupRow(x)} size="lg" />
          <LexKeys x={x} />
        </section>
        <section className="babel-panel babel-panel--pink fiesta-lex__best">
          <h2 className="babel-panel__label">{t("fiesta.games.lexidle.closest")}</h2>
          {(x?.best ?? []).length === 0 && <p className="fiesta-hint">{t("fiesta.games.lexidle.firstTry")}</p>}
          {(x?.best ?? []).map((b) => {
            const who = players.find((p) => p.id === b.id);
            return (
              <div key={b.id} className="fiesta-lex__best-row">
                {who && <PlayerTile player={who} />}
                <FitText className="fiesta-name">{who?.name ?? ""}</FitText>
                <LexRow letters={b.word.split("")} marks={b.m} />
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}

/** Your tries on the phone when it shows what the group knows too */
const LEX_LAST = 2;

function LexidlePhone({ meId, send }: PhoneProps<LexidleRound>) {
  const { t } = useTranslation();
  const x = useX<LexidleX>();
  const { showing } = useLexClock(x);
  const mine = x?.tries[meId] ?? [];
  const pending = x?.pending[meId];
  const over = (x?.r ?? 0) >= LEXIDLE_TRIES || (x?.solvedBy.length ?? 0) > 0;
  // Yours so far, the one sent (no colours yet), or what the group knows
  const rows = mine.map((k) => ({ letters: k.word.split(""), marks: k.m as (Mark | "")[] | undefined }));
  if (pending && !showing && !over) rows.push({ letters: pending.split(""), marks: undefined });
  const phones = usePhones();
  if (!rows.length && !phones) rows.push(groupRow(x));
  // No main screen: what the group knows goes over your last tries
  if (phones) rows.splice(0, rows.length - LEX_LAST);
  return (
    <>
      {phones && (
        <div className="fiesta-lex__know">
          <small>{t("fiesta.games.lexidle.group")}</small>
          <LexRow {...groupRow(x)} size="sm" />
          <LexKeys x={x} />
        </div>
      )}
      <div className="fiesta-lex__mine" style={{ "--rows": rows.length } as React.CSSProperties}>
        {rows.map((k, i) => (
          <LexRow key={i} {...k} size="sm" />
        ))}
      </div>
      {/* The input stays all along (the keyboard with it); between tries it
          only holds the next word */}
      <WordEntry
        meId={meId}
        send={send}
        locked={over}
        hold={showing || !!pending}
        placeholder={t(
          over
            ? phones
              ? "fiesta.phone.waitingOthers"
              : "fiesta.phone.lookTv"
            : showing
              ? "fiesta.games.lexidle.reveal"
              : pending
                ? "fiesta.phone.waitingOthers"
                : "fiesta.games.lexidle.placeholder",
        )}
      />
    </>
  );
}

// ── PAREJAS ───────────────────────────────────────────────────────────────

/** Every word in play, in no order: remember them */
function ParejasWords({ round }: { round: ParejasRound }) {
  return (
    <div className="fiesta-parejas__words">
      {parejasCards(round, 0).map((c) => (
        <span key={c.word} className="fiesta-parejas__word">
          {c.word}
        </span>
      ))}
    </div>
  );
}

function ParejasTv({ round }: { round: ParejasRound }) {
  const { t } = useTranslation();
  const elapsed = useElapsed(250);
  if (elapsed < PAREJAS_PREVIEW_MS) {
    return (
      <div className="fiesta-play fiesta-play--center fiesta-parejas-preview">
        <h2 className="screen-ribbon screen-ribbon--pink">{t("fiesta.games.parejas.memorize")}</h2>
        <ParejasWords round={round} />
        <span className="btn btn--deco btn--xs fiesta-count">
          {t("fiesta.games.parejas.startsIn", { n: secsLeft(PAREJAS_PREVIEW_MS - elapsed) })}
        </span>
      </div>
    );
  }
  return <ParejasRace round={round} />;
}

/** How far each one is, the first ones on top */
function ParejasRace({ round }: { round: ParejasRound }) {
  const { t } = useTranslation();
  const x = useX<ParejasX>();
  const players = useFiestaStore((s) => s.players);
  const total = round.pairs.length;
  const ranked = [...players].sort(
    (a, b) =>
      (x?.matched[b.id]?.length ?? 0) - (x?.matched[a.id]?.length ?? 0) ||
      (x?.finish[a.id] ?? 1e9) - (x?.finish[b.id] ?? 1e9),
  );
  return (
    <div className="fiesta-play fiesta-parejas-race">
      {ranked.map((p) => {
        const n = x?.matched[p.id]?.length ?? 0;
        const place = x?.podium.indexOf(p.id) ?? -1;
        return (
          <div key={p.id} className={`player-row fiesta-parejas__row ${place >= 0 ? `player-row--p${place + 1}` : ""}`}>
            <PlayerTile player={p} />
            <h5 className="fiesta-parejas__name">
              <FitText>{p.name}</FitText>
            </h5>
            <div className="fiesta-parejas__bar" style={{ "--pc": playerColor(players, p.id) } as React.CSSProperties}>
              <i style={{ width: `${(n / total) * 100}%` }} />
            </div>
            <h5 className="fiesta-parejas__n">
              {place >= 0 ? t("fiesta.games.parejas.place", { n: place + 1 }) : t("fiesta.games.parejas.pairs", { n, total })}
            </h5>
          </div>
        );
      })}
    </div>
  );
}

function ParejasPhone({ round, meId, send }: PhoneProps<ParejasRound>) {
  const { t } = useTranslation();
  const x = useX<ParejasX>();
  const elapsed = useElapsed(250);
  const cards = parejasCards(round, meId);
  const [open, setOpen] = useState<number[]>([]);
  const [made, setMade] = useState<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const done = new Set([...(x?.matched[meId] ?? []), ...made]);
  const place = x?.podium.indexOf(meId) ?? -1;
  const phones = usePhones();
  if (elapsed < PAREJAS_PREVIEW_MS) {
    // No main screen: the words, here
    if (phones)
      return (
        <div className="fiesta-phone__center">
          <p className="fiesta-phone__ask">{t("fiesta.games.parejas.memorize")}</p>
          <ParejasWords round={round} />
          <p className="fiesta-phone__place">{secsLeft(PAREJAS_PREVIEW_MS - elapsed)}</p>
        </div>
      );
    return (
      <div className="fiesta-phone__center">
        <p className="fiesta-phone__ask">{t("fiesta.games.parejas.lookTv")}</p>
        <p className="fiesta-phone__place">{secsLeft(PAREJAS_PREVIEW_MS - elapsed)}</p>
      </div>
    );
  }
  if (place >= 0) {
    return (
      <div className="fiesta-phone__center">
        <p className="fiesta-phone__done">{t("fiesta.games.parejas.doneYou", { n: place + 1 })}</p>
        {phones && <ParejasRace round={round} />}
      </div>
    );
  }
  const tap = (i: number) => {
    if (open.length >= 2 || open.includes(i) || done.has(cards[i].pair)) return;
    const next = [...open, i];
    setOpen(next);
    if (next.length < 2) return;
    const [a, b] = next.map((k) => cards[k]);
    if (isAnagramPair(a.word, b.word)) {
      setMade((m) => [...m, a.pair]);
      send({ pair: a.pair });
      timer.current = setTimeout(() => setOpen([]), 250);
    } else {
      send({ miss: true });
      timer.current = setTimeout(() => setOpen([]), 850);
    }
  };
  return (
    <>
      <p className="fiesta-phone__hint">{t("fiesta.games.parejas.pairs", { n: done.size, total: round.pairs.length })}</p>
      <div className="fiesta-cards">
        {cards.map((c, i) => {
          const shown = open.includes(i) || done.has(c.pair);
          return (
            <button
              key={i}
              type="button"
              className={`fiesta-card ${shown ? "is-open" : ""} ${done.has(c.pair) ? "is-done" : ""}`}
              onClick={() => tap(i)}
            >
              <span className="fiesta-card__face">{shown ? c.word : "?"}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const GAME_VIEWS_5: Record<
  "destapa" | "escalera" | "lexidle" | "parejas",
  { Tv: React.ComponentType<{ round: any }>; Phone: React.ComponentType<PhoneProps<any>> }
> = {
  destapa: { Tv: DestapaTv, Phone: DestapaPhone },
  escalera: { Tv: EscaleraTv, Phone: EscaleraPhone },
  lexidle: { Tv: LexidleTv, Phone: LexidlePhone },
  parejas: { Tv: ParejasTv, Phone: ParejasPhone },
};
/* eslint-enable @typescript-eslint/no-explicit-any */
