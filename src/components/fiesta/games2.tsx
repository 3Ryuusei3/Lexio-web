/** The typing games (and PESCA) as drawn on the main screen and the phones */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import useFiestaStore from "../../store/useFiestaStore";
import {
  MENTIRA_MS,
  MENTIRA_REVEALS_LEFT,
  POTATO_MISS_MS,
  GOLD_TIMES,
  MAS_LARGA_EXTRA,
  PESCA_BLOCK_MS,
  pescaStreak,
  isSwimming,
  nextInRing,
  swimOf,
  TICTAC_COOLDOWN_MS,
  type BailanRound,
  type BoardX,
  type CompartirRound,
  type CompartirX,
  type MasLargaRound,
  type MasLargaX,
  type MentiraRound,
  type MentiraX,
  type PatataRound,
  type PatataX,
  type PescaRound,
  type PescaX,
  type SinLaERound,
  type TictacRound,
  type TictacX,
} from "../../modes/fiesta/games2";
import { seededRng, shuffle } from "../../modes/fiesta/words";
import type { PhoneProps } from "./games";
import { FiestaBoard, Flash, PlayerTile, Tiles, useDropIn, useNow, usePhaseClock } from "./parts";
import WordEntry from "./WordEntry";
import FitText from "../../atoms/FitText";
import { SHUFFLE_INTERVAL } from "../../constant";

/** ms since the game (or round) started */
export function useElapsed(ms = 200) {
  const { left } = usePhaseClock(ms);
  const phaseMs = useFiestaStore((s) => s.phaseMs);
  return phaseMs - left;
}

export function useX<X>() {
  return useFiestaStore((s) => s.play.x as X | undefined);
}

export function WordsOf({ list }: { list: string[] }) {
  return (
    <div className="fiesta-chips">
      {list.map((w) => (
        <span key={w} className="btn btn--deco btn--xs btn--daily">
          {w}
        </span>
      ))}
    </div>
  );
}

// ── SIN LA E ──────────────────────────────────────────────────────────────

function BannedTiles({ letters, banned, size }: { letters: string[]; banned: string; size?: "sm" | "lg" }) {
  const ref = useDropIn<HTMLDivElement>();
  return (
    <div ref={ref} className={`selectedWord fiesta-tiles ${size ? `fiesta-tiles--${size}` : ""}`}>
      {letters.map((c, i) => (
        <span key={i} className={`selectedLetter ${c === banned ? "fiesta-banned" : ""}`}>
          {c}
        </span>
      ))}
    </div>
  );
}

function SinLaETv({ round }: { round: SinLaERound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const answers = useFiestaStore((s) => s.play.answers);
  return (
    <div className="fiesta-play fiesta-play--center">
      <div className="fiesta-banned-head">
        <span className="fiesta-no-sign" aria-label={t("fiesta.games.sinLaE.banned", { letter: round.banned })}>
          {round.banned}
        </span>
        <h2 className="fiesta-question">{t("fiesta.games.sinLaE.question", { letter: round.banned })}</h2>
      </div>
      <BannedTiles letters={round.letters} banned={round.banned} />
      <div className="fiesta-chips">
        {players
          .filter((p) => answers[p.id])
          .map((p) => (
            <span key={p.id} className="btn btn--deco btn--xs btn--daily">
              {String(answers[p.id].value)} · {p.name}
            </span>
          ))}
      </div>
    </div>
  );
}

function SinLaEPhone({ round, mine, meId, send }: PhoneProps<SinLaERound>) {
  const { t } = useTranslation();
  if (mine !== null) return <Done />;
  return (
    <>
      <BannedTiles letters={round.letters} banned={round.banned} size="sm" />
      <p className="fiesta-phone__ask">{t("fiesta.games.sinLaE.question", { letter: round.banned })}</p>
      <WordEntry meId={meId} send={send} banned={round.banned} />
    </>
  );
}

// ── LETRAS QUE BAILAN ─────────────────────────────────────────────────────

/** Letters that change places every `every` ms (same order on every
 *  screen: the slot of time is the seed) */
export function DancingTiles({ letters, every, size }: { letters: string[]; every: number; size?: "sm" | "lg" }) {
  // A render when the slot changes, not four a second (and none until they
  // have all dropped in)
  const [startsAt] = useState(() => {
    const s = useFiestaStore.getState();
    return s.phase === "play" ? s.deadline - s.phaseMs : 0;
  });
  const [slot, setSlot] = useState(() => Math.floor(Math.max(Date.now(), startsAt) / every));
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const next = () => {
      const now = Date.now();
      const at = Math.max(now, startsAt);
      setSlot(Math.floor(at / every));
      id = setTimeout(next, at - now + every - (at % every) + 5);
    };
    next();
    return () => clearTimeout(id);
  }, [every, startsAt]);
  const order = useMemo(() => shuffle(letters, seededRng(slot)), [letters, slot]);
  const ref = useDropIn<HTMLDivElement>();
  return (
    <div ref={ref} className={`selectedWord fiesta-tiles ${size ? `fiesta-tiles--${size}` : ""}`}>
      {order.map((c, i) => (
        <span key={`${slot}-${i}`} className="selectedLetter fiesta-dance" style={{ animationDelay: `${-i * 0.37}s` }}>
          {c}
        </span>
      ))}
    </div>
  );
}

function BailanTv({ round }: { round: BailanRound }) {
  const { t } = useTranslation();
  const team = useFiestaStore((s) => s.team);
  const x = useX<BoardX>();
  const distinct = new Set(Object.values(x?.found ?? {}).flat()).size;
  return (
    <div className="fiesta-play fiesta-play--board">
      <span className="btn btn--deco btn--xs fiesta-count">
        {team === "juntos" ? t("fiesta.games.bailan.goal", { n: distinct, total: round.goal }) : t("fiesta.games.bailan.every")}
      </span>
      <FiestaBoard board={round.board} found={x?.words ?? {}} tiles={<DancingTiles letters={round.letters} every={round.shuffleMs} />} size="lg" />
    </div>
  );
}

function BailanPhone({ round, meId, send }: PhoneProps<BailanRound>) {
  const x = useX<BoardX>();
  return (
    <>
      <DancingTiles letters={round.letters} every={round.shuffleMs} size="sm" />
      <FiestaBoard board={round.board} found={x?.words ?? {}} className="fiesta-lexio--phone" />
      <WordsOf list={(x?.found[meId] ?? []).filter((w) => !round.board.includes(w))} />
      <WordEntry meId={meId} send={send} />
    </>
  );
}

// ── PATATA CALIENTE ───────────────────────────────────────────────────────

function Potato({ heat }: { heat: number }) {
  return (
    <svg viewBox="0 0 200 170" className="fiesta-potato" style={{ "--heat": heat } as React.CSSProperties} aria-hidden="true">
      <path
        d="M40 22c16 6 18-8 40-6s30 10 40 0 26-8 32 6 18 22 22 34-6 20-2 34 10 30-8 42-30 4-46 10-36 14-56 6-30-2-42-14-24-20-18-38-8-28 0-40 18-40 38-34z"
        fill="var(--clr-babel)"
        stroke="var(--clr-ink)"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <circle cx="82" cy="88" r="7" fill="var(--clr-ink)" />
      <circle cx="118" cy="88" r="7" fill="var(--clr-ink)" />
      <path d="M86 112q14 10 28 0" fill="none" stroke="var(--clr-ink)" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

function PatataTv({ round }: { round: PatataRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const x = useX<PatataX>();
  const { gone } = usePhaseClock(250);
  const holder = players.find((p) => p.id === x?.holder);
  return (
    <div className="fiesta-play fiesta-patata">
      <div className="fiesta-patata__potato">
        <div className="fiesta-patata__hot">
          <Potato heat={Math.min(1, gone)} />
          {holder && <PlayerTile player={holder} size="lg" className="fiesta-patata__holder" />}
        </div>
        <h2 className="fiesta-question">
          {holder ? t("fiesta.games.patata.has", { name: holder.name }) : t("fiesta.games.patata.passing")}
        </h2>
        <span className="btn btn--deco btn--xs fiesta-count">
          {t("fiesta.games.patata.goal", { n: x?.sent.length ?? 0, total: round.goal })}
        </span>
        {!!x?.misses && (
          <span className="btn btn--deco btn--xs btn--ghost">
            {t("fiesta.games.patata.burnt", { n: (x.misses * POTATO_MISS_MS) / 1000 })}
          </span>
        )}
        <Flash trigger={x?.misses ?? 0} tone="bad" ms={1400}>
          {t("fiesta.games.patata.missed", { name: holder?.name ?? "", n: POTATO_MISS_MS / 1000 })}
        </Flash>
      </div>
      <div className="fiesta-patata__board">
        <FiestaBoard board={round.board} found={x?.words ?? {}} letters={round.letters} />
      </div>
    </div>
  );
}

function PatataPhone({ round, meId, send }: PhoneProps<PatataRound>) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const x = useX<PatataX>();
  const mine = x?.holder === meId;
  const holder = players.find((p) => p.id === x?.holder);
  const next = !!x && nextInRing(x.order ?? [], players, x.holder) === meId;
  return (
    <>
      {/* Who has it: always the same two lines (it used to be a big card
          that didn't fit and moved everything) */}
      <div className={`fiesta-patata-turn ${mine ? "is-mine" : ""}`}>
        <strong>
          {mine
            ? t("fiesta.games.patata.yours")
            : holder
              ? t("fiesta.games.patata.has", { name: holder.name })
              : t("fiesta.games.patata.passing")}
        </strong>
        <small>
          {mine
            ? t("fiesta.games.patata.missCost", { n: POTATO_MISS_MS / 1000 })
            : next
              ? t("fiesta.games.patata.youNext")
              : t("fiesta.games.patata.goal", { n: x?.sent.length ?? 0, total: round.goal })}
        </small>
      </div>
      <Tiles letters={round.letters} size="sm" />
      <FiestaBoard board={round.board} found={x?.words ?? {}} className="fiesta-lexio--phone" />
      <WordEntry meId={meId} send={send} disabled={!mine} placeholder={mine ? undefined : t("fiesta.games.patata.off")} />
      {/* A miss burns time: everyone sees it */}
      <Flash trigger={x?.misses ?? 0} tone="bad">
        {mine
          ? t("fiesta.games.patata.missedYou", { n: POTATO_MISS_MS / 1000 })
          : t("fiesta.games.patata.missed", { name: holder?.name ?? "", n: POTATO_MISS_MS / 1000 })}
      </Flash>
    </>
  );
}

// ── PALABRA MÁS LARGA ─────────────────────────────────────────────────────

/** Blank tiles: how long a word is, without showing it */
function BlankTiles({ n }: { n: number }) {
  return (
    <div className="selectedWord fiesta-tiles fiesta-tiles--sm">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="selectedLetter hidden" aria-hidden="true">
          ?
        </span>
      ))}
    </div>
  );
}

function MasLargaTv({ round }: { round: MasLargaRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const x = useX<MasLargaX>();
  const best = x?.best ?? {};
  const done = x?.done ?? {};
  const ranked = [...players].sort(
    (a, b) =>
      (best[b.id]?.word.length ?? 0) - (best[a.id]?.word.length ?? 0) || (best[a.id]?.ms ?? 1e9) - (best[b.id]?.ms ?? 1e9),
  );
  return (
    <div className="fiesta-play fiesta-play--center">
      <DancingTiles letters={round.letters} every={2000} size="lg" />
      <span className="btn btn--deco btn--xs fiesta-count">{t("fiesta.games.masLarga.target", { n: round.longest })}</span>
      <div className="fiesta-longest">
        {ranked.map((p, i) => (
          <div key={p.id} className={`player-row ${["player-row--p1", "player-row--p2", "player-row--p3"][i] ?? ""}`}>
            <PlayerTile player={p} />
            <h5 className="fiesta-longest__name"><FitText>{p.name}</FitText></h5>
            {/* Only its tiles: the word is a secret until the end */}
            <div className="fiesta-longest__word">{best[p.id] ? <BlankTiles n={best[p.id].word.length} /> : null}</div>
            {done[p.id] !== undefined ? (
              <span className="btn btn--deco btn--xs btn--daily">
                {t("fiesta.games.masLarga.done")}
                {(x?.extra?.[p.id]?.length ?? 0) > 0 && ` ${t("fiesta.games.masLarga.extra", { n: x!.extra![p.id].length })}`}
              </span>
            ) : (
              <h5 className="fiesta-longest__n">{best[p.id]?.word.length ?? "–"}</h5>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function MasLargaPhone({ round, meId, send }: PhoneProps<MasLargaRound>) {
  const { t } = useTranslation();
  const x = useX<MasLargaX>();
  const best = x?.best[meId];
  const done = x?.done[meId] !== undefined;
  return (
    <>
      <DancingTiles letters={round.letters} every={2000} size="sm" />
      <section className="babel-panel babel-panel--pink fiesta-phone__card">
        <h2 className="babel-panel__label">{t("fiesta.games.masLarga.best")}</h2>
        <p className="fiesta-phone__word">{best ? `${best.word} · ${best.word.length}` : "–"}</p>
        <small>{t("fiesta.games.masLarga.target", { n: round.longest })}</small>
      </section>
      {/* Found it: keep going, other words just as long add a bonus */}
      {done && (
        <p className="fiesta-phone__done">
          {t("fiesta.games.masLarga.doneYou", { n: round.longest, points: MAS_LARGA_EXTRA })}
          {(x?.extra?.[meId]?.length ?? 0) > 0 && ` · ${t("fiesta.games.masLarga.extra", { n: x!.extra![meId].length })}`}
        </p>
      )}
      <WordEntry meId={meId} send={send} />
    </>
  );
}

// ── TIC TAC ───────────────────────────────────────────────────────────────

function TictacTv({ round }: { round: TictacRound }) {
  const { t } = useTranslation();
  const x = useX<TictacX>();
  return (
    <div className="fiesta-play fiesta-play--board">
      <span className="btn btn--deco btn--xs fiesta-count">{t("fiesta.games.tictac.every", { n: String((round.cooldownMs ?? TICTAC_COOLDOWN_MS) / 1000).replace(".", ",") })}</span>
      <FiestaBoard board={round.board} found={x?.words ?? {}} letters={round.letters} size="lg" />
    </div>
  );
}

function TictacPhone({ round, meId, send }: PhoneProps<TictacRound>) {
  const { t } = useTranslation();
  const x = useX<TictacX>();
  const elapsed = useElapsed(200);
  const wait = Math.max(0, (x?.readyAt[meId] ?? 0) - elapsed);
  const last = x?.last[meId];
  return (
    <>
      <Tiles letters={round.letters} size="sm" />
      {/* The board under the letters (as in every board game), then typing */}
      <FiestaBoard board={round.board} found={x?.words ?? {}} className="fiesta-lexio--phone" />
      {wait > 0 ? (
        <div className="fiesta-phone__center">
          {last && (
            <p className={`fiesta-entry__msg ${last.ok ? "is-ok" : "is-bad"}`}>
              {last.ok ? t("fiesta.refuse.ok", { word: last.word }) : t(`fiesta.refuse.${last.reason ?? "notWord"}`, { word: last.word })}
            </p>
          )}
          <div className="fiesta-cooldown" style={{ "--p": `${(1 - wait / (round.cooldownMs ?? TICTAC_COOLDOWN_MS)) * 100}%` } as React.CSSProperties}>
            <span>{Math.ceil(wait / 1000)} S</span>
          </div>
          <p className="fiesta-phone__ask">{t("fiesta.games.tictac.recharging")}</p>
        </div>
      ) : (
        <WordEntry meId={meId} send={send} />
      )}
    </>
  );
}

// ── TRIPLE MENTIRA ────────────────────────────────────────────────────────

function MentiraTiles({ round, size }: { round: MentiraRound; size?: "sm" | "lg" }) {
  const x = useX<MentiraX>();
  const revealed = x?.revealed ?? [];
  return (
    <div className={`selectedWord fiesta-tiles ${size ? `fiesta-tiles--${size}` : ""}`}>
      {round.letters.map((c, i) => (
        <span key={i} className={`selectedLetter ${revealed.includes(i) ? "fake" : ""}`}>
          {c}
        </span>
      ))}
    </div>
  );
}

/** The sign when a fake letter is uncovered (who did it, or the clock) */
function MentiraSign() {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const x = useX<MentiraX>();
  const elapsed = useElapsed(200);
  if (!x || x.lastRevealAt === null || elapsed - x.lastRevealAt > 3000) return null;
  const by = x.revealedBy[x.revealedBy.length - 1];
  const who = players.find((p) => p.id === by);
  return (
    <span className="round-burst__ribbon fiesta-end-sign">
      {who ? t("fiesta.games.mentira.uncoveredBy", { name: who.name }) : t("fiesta.games.mentira.uncoveredClock")}
    </span>
  );
}

function MentiraTv({ round }: { round: MentiraRound }) {
  const { t } = useTranslation();
  const x = useX<MentiraX>();
  const elapsed = useElapsed(500);
  const left = round.fakes.length - (x?.revealed.length ?? 0);
  const next = MENTIRA_REVEALS_LEFT.find((l) => MENTIRA_MS - elapsed > l);
  return (
    <div className="fiesta-play fiesta-play--board">
      <MentiraSign />
      <div className="fiesta-row">
        <span className="btn btn--deco btn--xs fiesta-count">{t("fiesta.games.mentira.left", { n: left })}</span>
        {left > 0 && next !== undefined && (
          <span className="btn btn--deco btn--xs btn--ghost">{t("fiesta.games.mentira.nextReveal", { n: next / 1000 })}</span>
        )}
      </div>
      <FiestaBoard board={round.board} found={x?.words ?? {}} tiles={<MentiraTiles round={round} />} size="lg" />
    </div>
  );
}

function MentiraPhone({ round, meId, send }: PhoneProps<MentiraRound>) {
  const { t } = useTranslation();
  const x = useX<MentiraX>();
  return (
    <>
      <MentiraTiles round={round} size="sm" />
      <p className="fiesta-phone__hint">{t("fiesta.games.mentira.careful")}</p>
      {/* The board, as in the other board games (yours look like yours) */}
      <FiestaBoard board={round.board} found={x?.words ?? {}} className="fiesta-lexio--phone" />
      <WordsOf list={(x?.found[meId] ?? []).filter((w) => !round.board.includes(w))} />
      <WordEntry meId={meId} send={send} />
    </>
  );
}

// ── COMPARTIR ES VIVIR ────────────────────────────────────────────────────

function CompartirTv({ round }: { round: CompartirRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const x = useX<CompartirX>();
  const name = (id: number) => players.find((p) => p.id === id);
  const roles: { key: string; ids: number[] }[] = [
    { key: "board", ids: Object.keys(round.boardBy).map(Number) },
    { key: "letters", ids: Object.keys(round.lettersBy).map(Number) },
    { key: "typist", ids: [round.typist] },
  ];
  return (
    <div className="fiesta-play fiesta-play--center">
      <h1 className="screen-ribbon screen-ribbon--pink fiesta-big-ribbon">{t("fiesta.games.compartir.talk")}</h1>
      <p className="fiesta-hint">{t("fiesta.games.compartir.nothing")}</p>
      <div className="fiesta-roles">
        {roles.map((r) => (
          <section key={r.key} className="babel-panel babel-panel--pink">
            <h2 className="babel-panel__label">{t(`fiesta.games.compartir.role.${r.key}`)}</h2>
            <div className="fiesta-roles__who">
              {r.ids.map((id) => {
                const p = name(id);
                return p ? (
                  <span key={id} className="fiesta-roles__p">
                    <PlayerTile player={p} /> {p.name}
                  </span>
                ) : null;
              })}
            </div>
          </section>
        ))}
      </div>
      <span className="btn btn--deco btn--xs fiesta-count">
        {t("fiesta.tv.found", { n: x?.words.length ?? 0, total: round.board.length })}
      </span>
    </div>
  );
}

function CompartirPhone({ round, meId, send }: PhoneProps<CompartirRound>) {
  const { t } = useTranslation();
  const x = useX<CompartirX>();
  const myBoard = round.boardBy[meId];
  const myLetters = round.lettersBy[meId];
  const found = new Set(x?.words ?? []);
  // Shuffled like a normal board (every 10 s), not every moment
  const now = useNow(SHUFFLE_INTERVAL);
  return (
    <>
      {/* Who types sees nothing but what they type (and how the last one went) */}
      {round.typist === meId && (
        <>
          <p className="fiesta-phone__ask">{t("fiesta.games.compartir.typistHint")}</p>
          <WordEntry meId={meId} send={send} />
        </>
      )}
      {/* Their part of the board: a normal LEXIO board */}
      {myBoard && (
        <>
          <h2 className="fiesta-phone__ask">{t("fiesta.games.compartir.role.board")}</h2>
          <FiestaBoard board={myBoard.map((i) => round.board[i])} found={[...found]} className="fiesta-lexio--phone" />
        </>
      )}
      {myLetters && (
        <section className="babel-panel babel-panel--pink fiesta-phone__card">
          <h2 className="babel-panel__label">{t("fiesta.games.compartir.role.letters")}</h2>
          <Tiles letters={shuffle(myLetters.map((i) => round.letters[i]), seededRng(Math.floor(now / SHUFFLE_INTERVAL)))} />
          <small>{t("fiesta.games.compartir.shuffle")}</small>
        </section>
      )}
    </>
  );
}

// ── PESCA ─────────────────────────────────────────────────────────────────

function PescaTv({ round }: { round: PescaRound }) {
  const { t } = useTranslation();
  const x = useX<PescaX>();
  // The good fish caught fill the board, with who caught them
  const words: Record<string, number> = {};
  for (const [i, who] of Object.entries(x?.caught ?? {})) {
    const f = round.fish[Number(i)];
    if (f.good) words[f.word] = who;
  }
  return (
    <div className="fiesta-play fiesta-play--board">
      <div className="fiesta-counts">
        <span className="btn btn--deco btn--xs fiesta-count">{t("fiesta.games.pesca.badCost", { n: PESCA_BLOCK_MS / 1000 })}</span>
        <span className="btn btn--deco btn--xs btn--daily fiesta-count">{t("fiesta.games.pesca.gold", { n: GOLD_TIMES })}</span>
      </div>
      <FiestaBoard board={round.board} found={words} letters={round.letters} size="lg" />
    </div>
  );
}

/** Your catch so far: good and bad fish (and the last one) */
function mineOf(round: PescaRound, x: PescaX | undefined, meId: number) {
  const mine = Object.entries(x?.caught ?? {})
    .filter(([, who]) => who === meId)
    .map(([i]) => round.fish[Number(i)]);
  const good = mine.filter((f) => f.good);
  return {
    good: good.length,
    bad: mine.length - good.length,
    gold: good.filter((f) => f.gold).length,
    points: x?.pts?.[meId] ?? 0,
    streak: x?.streak?.[meId] ?? 0,
  };
}

function PescaPhone({ round, meId, send }: PhoneProps<PescaRound>) {
  const { t } = useTranslation();
  const x = useX<PescaX>();
  const elapsed = useElapsed(150);
  // Each swim's place, fixed when it shows up (a delay that changed on
  // every render made the fish jump)
  const delays = useRef<Record<string, number>>({});
  const swimming = round.fish
    .map((f, i) => ({ f, i, swim: swimOf(round, x, i) }))
    .filter(({ i }) => isSwimming(round, x, i, elapsed));
  for (const { i, swim } of swimming) delays.current[`${i}-${swim.at}`] ??= -(elapsed - swim.at);
  const mine = mineOf(round, x, meId);
  const blockedLeft = Math.max(0, (x?.blocked?.[meId] ?? 0) - elapsed);
  return (
    <>
      <Tiles letters={round.letters} size="sm" />
      <p className="fiesta-phone__ask">{t("fiesta.games.pesca.ask")}</p>
      <div className={`fiesta-pond ${blockedLeft ? "is-blocked" : ""}`}>
        {swimming.map(({ f, i, swim }) => (
          <button
            key={`${i}-${swim.at}`}
            type="button"
            className={`fiesta-fish ${swim.ltr ? "is-ltr" : "is-rtl"} ${f.gold ? "is-gold" : ""}`}
            style={
              {
                top: `${3 + swim.lane * 13}%`,
                animationDuration: `${round.lifeMs}ms`,
                animationDelay: `${delays.current[`${i}-${swim.at}`]}ms`,
              } as React.CSSProperties
            }
            disabled={blockedLeft > 0}
            onClick={() => send(i)}
          >
            {f.word}
          </button>
        ))}
        {blockedLeft > 0 && (
          <div className="fiesta-pond__blocked">
            <strong>{t("fiesta.games.pesca.blocked")}</strong>
            <span>{Math.ceil(blockedLeft / 1000)} S</span>
          </div>
        )}
        {/* What you just caught: good (its points) or bad */}
        <Flash trigger={mine.good - mine.gold} tone="good">
          {mine.streak >= 2 ? t("fiesta.games.pesca.streak", { n: String(pescaStreak(mine.streak)).replace(".", ",") }) : t("fiesta.games.pesca.gotGood")}
        </Flash>
        <Flash trigger={mine.gold} tone="good">
          {t("fiesta.games.pesca.gotGold", { n: GOLD_TIMES })}
        </Flash>
        <Flash trigger={mine.bad} tone="bad">
          {t("fiesta.games.pesca.gotBad")}
        </Flash>
      </div>
      <p className="fiesta-phone__hint">
        {t("fiesta.games.pesca.mine", mine)}
        {mine.streak >= 2 && (
          <span className="fiesta-streak fiesta-pesca-streak">
            {t("fiesta.games.pesca.streak", { n: String(pescaStreak(mine.streak)).replace(".", ",") })}
          </span>
        )}
      </p>
    </>
  );
}

// ── Small shared bits ─────────────────────────────────────────────────────

export function Done() {
  const { t } = useTranslation();
  return (
    <div className="fiesta-phone__center">
      <p className="fiesta-phone__done">{t("fiesta.phone.answered")}</p>
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const GAME_VIEWS_2: Record<
  "sinLaE" | "bailan" | "patata" | "masLarga" | "tictac" | "mentira" | "compartir" | "pesca",
  { Tv: React.ComponentType<{ round: any }>; Phone: React.ComponentType<PhoneProps<any>> }
> = {
  sinLaE: { Tv: SinLaETv, Phone: SinLaEPhone },
  bailan: { Tv: BailanTv, Phone: BailanPhone },
  patata: { Tv: PatataTv, Phone: PatataPhone },
  masLarga: { Tv: MasLargaTv, Phone: MasLargaPhone },
  tictac: { Tv: TictacTv, Phone: TictacPhone },
  mentira: { Tv: MentiraTv, Phone: MentiraPhone },
  compartir: { Tv: CompartirTv, Phone: CompartirPhone },
  pesca: { Tv: PescaTv, Phone: PescaPhone },
};
/* eslint-enable @typescript-eslint/no-explicit-any */
