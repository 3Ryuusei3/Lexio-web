/** MEMORIZA and EN ORDEN as drawn on the main screen and the phones */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import useFiestaStore from "../../store/useFiestaStore";
import {
  MEMORIZA_WARN_MS,
  memorizaNext,
  memorizaShowing,
  ownersNow,
  type EnOrdenMove,
  type EnOrdenRound,
  type EnOrdenX,
  type MemorizaRound,
} from "../../modes/fiesta/games3";
import type { BoardX } from "../../modes/fiesta/games2";
import type { PhoneProps } from "./games";
import { OneScreen, useElapsed, useX } from "./games2";
import { FiestaBoard, Tiles, usePhones } from "./parts";
import WordEntry from "./WordEntry";

// ── MEMORIZA ──────────────────────────────────────────────────────────────

function MemorizaTv({ round }: { round: MemorizaRound }) {
  const { t } = useTranslation();
  const x = useX<BoardX>();
  // (often: they show for a second)
  const elapsed = useElapsed(100);
  const showing = memorizaShowing(elapsed);
  const nextFlash = memorizaNext(elapsed);
  // (the same array between redraws: the board only redraws when it changes)
  const covered = useMemo(() => round.letters.map(() => ""), [round.letters]);
  return (
    <div className="fiesta-play fiesta-play--board">
      <div className="fiesta-row">
        <span className={`btn btn--deco btn--xs fiesta-count ${showing ? "btn--daily" : ""}`}>
          {showing
            ? t("fiesta.games.memoriza.look")
            : nextFlash !== undefined
              ? t("fiesta.games.memoriza.again", { n: Math.ceil((nextFlash - elapsed) / 1000) })
              : t("fiesta.games.memoriza.noMore")}
        </span>
      </div>
      <FiestaBoard
        board={round.board}
        found={x?.words ?? {}}
        letters={showing ? round.letters : covered}
        size="lg"
        className={showing ? "is-flash" : ""}
      />
    </div>
  );
}

function MemorizaPhone({ round, meId, send }: PhoneProps<MemorizaRound>) {
  const { t } = useTranslation();
  const x = useX<BoardX>();
  const elapsed = useElapsed(100);
  const showing = memorizaShowing(elapsed);
  // About to show: looking up takes as long as they last
  const wait = (memorizaNext(elapsed) ?? Infinity) - elapsed;
  const soon = !showing && wait <= MEMORIZA_WARN_MS;
  const phones = usePhones();
  return (
    <>
      {/* The letters are (or are about to be) up on the TV: a sign over the board (the input stays:
          without it the keyboard would close) */}
      <div className={`fiesta-memoriza ${showing || soon ? "is-look" : ""}`}>
        <FiestaBoard board={round.board} found={x?.words ?? {}} className="fiesta-lexio--phone" />
        {(showing || soon) && (
          <section className="babel-panel babel-panel--pink fiesta-phone__look">
            {phones && showing ? (
              <Tiles letters={round.letters} size="sm" />
            ) : (
              <p>
                {soon
                  ? t("fiesta.games.memoriza.soon", { n: Math.ceil(wait / 1000), ...(phones ? { context: "phones" } : {}) })
                  : t("fiesta.games.memoriza.lookNow")}
              </p>
            )}
          </section>
        )}
      </div>
      <WordEntry meId={meId} send={send} hold={showing} />
    </>
  );
}

// ── EN ORDEN ──────────────────────────────────────────────────────────────

/** The word being built (whose each tile is, nobody says: asked for by the
 *  user, finding it out is part of the game) */
function Building({ round, seq }: { round: EnOrdenRound; seq: number[] }) {
  return (
    <div className="selectedWord fiesta-tiles fiesta-building">
      {seq.length ? (
        seq.map((i, k) => (
          <span key={k} className="selectedLetter">
            {round.letters[i]}
          </span>
        ))
      ) : (
        <span className="selectedLetter hidden" aria-hidden="true">
          ?
        </span>
      )}
    </div>
  );
}

function SentLine() {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const x = useX<EnOrdenX>();
  if (!x?.sent) return <p className="fiesta-entry__msg"> </p>;
  const who = players.find((p) => p.id === x.sent!.by);
  return (
    <p className={`fiesta-entry__msg ${x.sent.ok ? "is-ok" : "is-bad"}`}>
      {who ? `${who.name}: ` : ""}
      {x.sent.ok
        ? t("fiesta.refuse.ok", { word: x.sent.word })
        : t(`fiesta.refuse.${x.sent.reason ?? "notWord"}`, { word: x.sent.word })}
    </p>
  );
}

function EnOrdenTv({ round }: { round: EnOrdenRound }) {
  const { t } = useTranslation();
  const x = useX<EnOrdenX>();
  const n = Object.keys(x?.words ?? {}).length;
  return (
    <div className="fiesta-play fiesta-enorden">
      <div className="fiesta-enorden__left">
        <span className="btn btn--deco btn--xs fiesta-count">
          {t("fiesta.games.enOrden.goal", { n, total: round.goal })}
        </span>
        <p className="fiesta-enorden__label">{t("fiesta.games.enOrden.building")}</p>
        <Building round={round} seq={x?.seq ?? []} />
        <SentLine />
        {/* All of them; the ones in the word, put out */}
        <div className="selectedWord fiesta-tiles fiesta-tiles--sm fiesta-enorden__letters">
          {round.letters.map((c, i) => (
            <span key={i} className={`selectedLetter ${x?.seq.includes(i) ? "is-used" : ""}`}>
              {c}
            </span>
          ))}
        </div>
      </div>
      <FiestaBoard board={round.board} found={x?.words ?? {}} size="lg" />
    </div>
  );
}

/** Every letter of the board in a row, to think of the word with all of them:
 *  yours like tiles, the rest dark (whose they are, nobody says). Without a
 *  main screen yours are tapped here (the board needs the room of the big
 *  ones) */
function EveryLetter({ round, meId, x, add }: { round: EnOrdenRound; meId: number; x: EnOrdenX | undefined; add?: (i: number) => void }) {
  const owners = ownersNow(round, x);
  return (
    <div className={`fiesta-enorden__all ${add ? "is-tap" : ""}`}>
      {round.letters.map((c, i) => {
        const mine = owners[i] === meId;
        const used = !!x?.seq.includes(i);
        const cls = `fiesta-enorden__letter ${mine ? "is-mine" : ""} ${used ? "is-used" : ""}`;
        return add && mine ? (
          <button key={i} type="button" className={cls} disabled={used} onClick={() => add(i)}>
            {c}
          </button>
        ) : (
          <span key={i} className={cls}>
            {c}
          </span>
        );
      })}
    </div>
  );
}

function EnOrdenPhone({ round, meId, send }: PhoneProps<EnOrdenRound>) {
  const { t } = useTranslation();
  const x = useX<EnOrdenX>();
  const seq = x?.seq ?? [];
  const mine = ownersNow(round, x)
    .map((o, i) => (o === meId ? i : -1))
    .filter((i) => i >= 0);
  const move = (m: EnOrdenMove) => send(m);
  const phones = usePhones();
  return (
    <>
      <Building round={round} seq={seq} />
      <SentLine />
      {phones ? (
        <>
          <OneScreen />
          <EveryLetter round={round} meId={meId} x={x} add={(i) => move({ k: "add", i })} />
          <FiestaBoard board={round.board} found={x?.words ?? {}} className="fiesta-lexio--phone" />
        </>
      ) : (
        <>
          <EveryLetter round={round} meId={meId} x={x} />
          <p className="fiesta-phone__ask">
            {mine.length ? t("fiesta.games.enOrden.phoneHint") : t("fiesta.games.enOrden.waitLetters")}
          </p>
          <div className="fiesta-enorden__mine">
            {mine.map((i) => (
              <button
                key={i}
                type="button"
                className="fiesta-enorden__key"
                disabled={seq.includes(i)}
                onClick={() => move({ k: "add", i })}
              >
                {round.letters[i]}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="fiesta-phone__answers fiesta-enorden__actions is-board">
        <button type="button" className="btn btn--ghost" disabled={!seq.length} onClick={() => move({ k: "undo" })}>
          {t("fiesta.games.enOrden.undo")}
        </button>
        <button type="button" className="btn btn--lose" disabled={!seq.length} onClick={() => move({ k: "send" })}>
          {t("fiesta.games.enOrden.send")}
        </button>
      </div>
    </>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const GAME_VIEWS_3: Record<
  "memoriza" | "enOrden",
  { Tv: React.ComponentType<{ round: any }>; Phone: React.ComponentType<PhoneProps<any>> }
> = {
  memoriza: { Tv: MemorizaTv, Phone: MemorizaPhone },
  enOrden: { Tv: EnOrdenTv, Phone: EnOrdenPhone },
};
/* eslint-enable @typescript-eslint/no-explicit-any */
