/** CUENTA EXACTA, ABECEDARIO and A GRITOS as drawn on the main screen and the
 *  phones */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import FitText from "../../atoms/FitText";
import useFiestaStore from "../../store/useFiestaStore";
import {
  GRITOS_MISS_MS,
  cuentaTotal,
  gritosHint,
  gritosLetters,
  wordsLeft,
  ABECEDARIO_MISS_MS,
  type CuentaRound,
  type CuentaX,
  type GritosRound,
  type GritosX,
  type AbecedarioRound,
  type AbecedarioX,
} from "../../modes/fiesta/games10";
import type { PhoneProps } from "./games";
import { useElapsed, useX } from "./games2";
import { Flash, PlayerTile, Tiles, usePhones } from "./parts";
import WordEntry from "./WordEntry";

// ── CUENTA EXACTA ─────────────────────────────────────────────────────────

/** The sum so far, and what it takes: too few, too many, or exact */
function Total({ round }: { round: CuentaRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const answers = useFiestaStore((s) => s.play.answers);
  const total = cuentaTotal(
    { answers },
    players.map((p) => p.id),
  );
  const diff = round.target - total;
  const missing = players.filter((p) => !answers[p.id]).length;
  return (
    <div className={`fiesta-cuenta__total ${diff < 0 ? "is-over" : diff === 0 ? "is-exact" : ""}`} role="status">
      <strong>
        {total}
        <small> / {round.target}</small>
      </strong>
      <span>
        {diff > 0
          ? t("fiesta.games.cuenta.missing", { count: diff })
          : diff < 0
            ? t("fiesta.games.cuenta.over", { count: -diff })
            : missing
              ? t("fiesta.games.cuenta.waiting", { count: missing })
              : t("fiesta.games.cuenta.exact")}
      </span>
    </div>
  );
}

/** Each one's word: how many letters it puts in (and, with room, which) */
function Shares({ words = false }: { words?: boolean }) {
  const players = useFiestaStore((s) => s.players);
  const answers = useFiestaStore((s) => s.play.answers);
  return (
    <div className={`fiesta-picks fiesta-cuenta__shares ${players.length > 6 ? "is-many" : ""}`}>
      {players.map((p) => {
        const w = answers[p.id]?.value as string | undefined;
        return (
          <div key={p.id} className={`fiesta-pick ${w ? "is-in" : ""}`}>
            <PlayerTile player={p} />
            {words && w && <span>{w}</span>}
            <b>{w ? w.length : "…"}</b>
          </div>
        );
      })}
    </div>
  );
}

function CuentaTv({ round }: { round: CuentaRound }) {
  const { t } = useTranslation();
  const many = useFiestaStore((s) => s.players.length > 6);
  return (
    <div className="fiesta-play fiesta-play--center fiesta-cuenta">
      <h2 className="fiesta-question">{t("fiesta.games.cuenta.question", { n: round.target })}</h2>
      <Total round={round} />
      <Tiles letters={round.letters} size="lg" />
      <Shares words={!many} />
    </div>
  );
}

function CuentaPhone({ round, mine, meId, send }: PhoneProps<CuentaRound>) {
  const { t } = useTranslation();
  const phones = usePhones();
  const over = useX<CuentaX>()?.hit !== undefined;
  return (
    <>
      <Total round={round} />
      <Tiles letters={round.letters} size="sm" className="fiesta-tiles--alone" />
      {phones && <Shares />}
      {/* (it never goes: the word can be changed until the end) */}
      <WordEntry
        meId={meId}
        send={send}
        hold={over}
        placeholder={typeof mine === "string" ? t("fiesta.games.cuenta.change", { word: mine }) : undefined}
      />
    </>
  );
}

// ── ABECEDARIO ────────────────────────────────────────────────────────────

/** The words laid down, in order, each on its player's colour; the ones
 *  still missing, as holes (how many there are is all anybody knows) */
function Line({ round, x }: { round: AbecedarioRound; x: AbecedarioX }) {
  const players = useFiestaStore((s) => s.players);
  const total = round.words.length - x.gone.length;
  return (
    <ol className={`fiesta-line ${total > 8 ? "is-many" : ""}`}>
      {Array.from({ length: total }, (_, k) => {
        const i = x.laid[k];
        const who = i === undefined ? undefined : players.find((p) => p.id === round.owners[i]);
        return (
          <li key={k} className={i === undefined ? "" : "is-down"}>
            {i !== undefined && (
              <>
                {who && <PlayerTile player={who} />}
                <b>
                  <FitText>{round.words[i]}</FitText>
                </b>
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** One laid too soon: which, and what it costs */
function TooSoon({ round, x }: { round: AbecedarioRound; x: AbecedarioX }) {
  const { t } = useTranslation();
  return (
    <Flash trigger={x.misses} tone="bad">
      {x.miss && t("fiesta.games.abecedario.soon", { word: round.words[x.miss.i], n: ABECEDARIO_MISS_MS / 1000 })}
    </Flash>
  );
}

function AbecedarioTv({ round }: { round: AbecedarioRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const x = useX<AbecedarioX>();
  if (!x) return null;
  return (
    <div className="fiesta-play fiesta-play--center fiesta-abecedario">
      <h2 className="fiesta-question">{t("fiesta.games.abecedario.question")}</h2>
      <Line round={round} x={x} />
      <TooSoon round={round} x={x} />
      {/* How many each one has left */}
      <div className={`fiesta-picks ${players.length > 6 ? "is-many" : ""}`}>
        {players.map((p) => {
          const left = wordsLeft(round, x, p.id).length;
          return (
            <div key={p.id} className={`fiesta-pick ${left ? "" : "is-in"}`}>
              <PlayerTile player={p} />
              <span>{left || "✓"}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AbecedarioPhone({ round, meId, send }: PhoneProps<AbecedarioRound>) {
  const { t } = useTranslation();
  const phones = usePhones();
  const x = useX<AbecedarioX>();
  // Pressed: off at once, before the main screen answers
  // (too soon: it's back in the hand)
  const [sent, setSent] = useState<{ i: number; misses: number } | null>(null);
  if (!x) return null;
  const left = wordsLeft(round, x, meId).filter((i) => x.pending[i] === undefined && !(sent?.i === i && sent.misses === x.misses));
  const last = x.laid[x.laid.length - 1];
  const none = !round.owners.includes(meId);
  return (
    <>
      <TooSoon round={round} x={x} />
      {/* What went last: yours goes after it */}
      {phones ? (
        <Line round={round} x={x} />
      ) : (
        <p className="fiesta-abecedario__last">
          {last === undefined ? t("fiesta.games.abecedario.start") : t("fiesta.games.abecedario.last", { word: round.words[last] })}
        </p>
      )}
      {left.length ? (
        <div className="fiesta-abecedario__hand">
          <button
            key={`${left[0]}-${x.misses}`}
            type="button"
            className="btn btn--lose fiesta-abecedario__drop"
            onClick={() => {
              setSent({ i: left[0], misses: x.misses });
              send(round.words[left[0]]);
            }}
          >
            <b>
              <FitText>{round.words[left[0]]}</FitText>
            </b>
            <small>{t("fiesta.games.abecedario.drop")}</small>
          </button>
          {left.length > 1 && (
            <p className="fiesta-abecedario__then">
              {t("fiesta.games.abecedario.then")}
              {left.slice(1).map((i) => (
                <b key={i}>{round.words[i]}</b>
              ))}
            </p>
          )}
        </div>
      ) : (
        <div className="fiesta-phone__center">
          <p className="fiesta-phone__done">{t(none ? "fiesta.games.abecedario.none" : "fiesta.games.abecedario.all")}</p>
        </div>
      )}
    </>
  );
}

// ── A GRITOS ──────────────────────────────────────────────────────────────

/** A new word doesn't take the tap that was for the last one */
const GUARD_MS = 450;

function WordButton({ word, onPress }: { word: string; onPress: () => void }) {
  const since = useRef(Date.now());
  return (
    <button type="button" className="btn fiesta-gritos__btn" onClick={() => Date.now() - since.current > GUARD_MS && onPress()}>
      <FitText>{word}</FitText>
    </button>
  );
}

function GritosTv({ round }: { round: GritosRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const x = useX<GritosX>();
  if (!x) return null;
  const tile = (id: number) => {
    const p = players.find((k) => k.id === id);
    return p && <PlayerTile player={p} />;
  };
  return (
    <div className="fiesta-play fiesta-play--center fiesta-gritos">
      <h2 className="fiesta-question">{t("fiesta.games.gritos.question")}</h2>
      <div className={`fiesta-cuenta__total ${x.n >= round.goal ? "is-exact" : ""}`}>
        <strong>
          {x.n}
          <small> / {round.goal}</small>
        </strong>
        <span>{t(x.n >= round.goal ? "fiesta.games.gritos.made" : "fiesta.games.gritos.words")}</span>
      </div>
      {/* The last ones: who shouted → who pressed */}
      <ul className="fiesta-gritos__feed">
        {x.feed.slice(0, 4).map((f, i) => (
          <li key={x.n - i}>
            {tile(f.from)}
            <b>
              <FitText>{f.word}</FitText>
            </b>
            {tile(f.by)}
          </li>
        ))}
      </ul>
      <div className={`fiesta-picks ${players.length > 6 ? "is-many" : ""}`}>
        {players.map((p) => (
          <div key={p.id} className={`fiesta-pick ${x.hits[p.id] ? "is-in" : ""}`}>
            <PlayerTile player={p} />
            <span>{x.hits[p.id] ?? 0}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function GritosPhone({ round, meId, send }: PhoneProps<GritosRound>) {
  const { t } = useTranslation();
  const x = useX<GritosX>();
  const elapsed = useElapsed(250);
  const last = x?.last[meId];
  // (what was there when it opened isn't news)
  const [first] = useState(last?.at);
  const [flash, setFlash] = useState<{ at: number; ok: boolean } | null>(null);
  useEffect(() => {
    if (last?.at !== undefined && last.at !== first) setFlash({ at: last.at, ok: last.ok });
  }, [last, first]);
  if (!x) return null;
  const order = x.orders[meId];
  const gone = order ? Math.max(0, Math.min(1, (elapsed - order.at) / order.ms)) : 0;
  const given = gritosHint(gone);
  return (
    <>
      {order && (
        <section key={`${order.at}-${order.word}`} className="fiesta-gritos__order">
          <p>
            {t("fiesta.games.gritos.shout")}
            <b className={x.n >= round.goal ? "is-made" : ""}>
              {x.n} / {round.goal}
            </b>
          </p>
          <div className="selectedWord fiesta-tiles fiesta-tiles--sm">
            {gritosLetters(order, given).map((c, i) => (
              <span key={i} className={`selectedLetter ${i < given ? "is-given" : ""}`}>
                {c}
              </span>
            ))}
          </div>
          {/* How long this order lasts */}
          <span className={`fiesta-gritos__bar ${gone > 0.7 ? "is-late" : ""}`} aria-hidden="true">
            <i style={{ transform: `scaleX(${1 - gone})` }} />
          </span>
        </section>
      )}
      <div className="fiesta-gritos__buttons">
        {(x.buttons[meId] ?? []).map((w) => (
          <WordButton key={w} word={w} onPress={() => send(w)} />
        ))}
      </div>
      <Flash trigger={flash?.at ?? 0} tone={flash?.ok ? "good" : "bad"} ms={600}>
        {flash?.ok ? t("fiesta.games.gritos.right") : t("fiesta.games.gritos.wrong", { n: GRITOS_MISS_MS / 1000 })}
      </Flash>
    </>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const GAME_VIEWS_10: Record<
  "cuenta" | "abecedario" | "gritos",
  { Tv: React.ComponentType<{ round: any }>; Phone: React.ComponentType<PhoneProps<any>> }
> = {
  cuenta: { Tv: CuentaTv, Phone: CuentaPhone },
  abecedario: { Tv: AbecedarioTv, Phone: AbecedarioPhone },
  gritos: { Tv: GritosTv, Phone: GritosPhone },
};
/* eslint-enable @typescript-eslint/no-explicit-any */
