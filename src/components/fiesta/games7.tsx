/** DERRUMBE and TIC TAC as drawn on the main screen and the phones */
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import FitText from "../../atoms/FitText";
import useFiestaStore from "../../store/useFiestaStore";
import {
  DERRUMBE_ROWS,
  TICTAC_ORDER_MS,
  TICTAC_TOP,
  orderExamples,
  tictacGain,
  tictacRun,
  type Block,
  type DerrumbeRound,
  type DerrumbeX,
  type Order,
  type TictacRound,
  type TictacX,
} from "../../modes/fiesta/games7";
import { dropTiles } from "../../utils/dropTiles";
import type { PhoneProps } from "./games";
import { useElapsed, useX } from "./games2";
import { FuseBar, PlayerTile, Tiles, playerColor, roundStartsAt, usePhones } from "./parts";
import WordEntry from "./WordEntry";

// ── DERRUMBE ──────────────────────────────────────────────────────────────

/** How long the broken blocks take to go (see `fiesta-block-break`) */
const BREAK_MS = 450;
/** Biggest block (px) */
const BLOCK_MAX = 150;

/**
 * The wall: each block at its own place, so when the ones under it go it
 * falls. As big as the room for it (measured: old phones have no container
 * units)
 */
function Wall({ round, x }: { round: DerrumbeRound; x: DerrumbeX }) {
  const { cols } = round;
  const players = useFiestaStore((s) => s.players);
  const room = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0);
  useLayoutEffect(() => {
    const el = room.current;
    if (!el) return;
    const measure = () =>
      setSize(Math.floor(Math.min(el.clientWidth / cols, (el.clientHeight - 6) / DERRUMBE_ROWS, BLOCK_MAX)));
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, [cols]);

  // The first wall drops in, as every round's letters
  useLayoutEffect(() => {
    if (room.current) dropTiles(room.current.querySelectorAll<HTMLElement>(".selectedLetter"), roundStartsAt());
  }, []);

  // The ones that have just gone break where they were, in the colour of
  // whoever took them
  const prev = useRef(x.wall);
  const [broken, setBroken] = useState<{ b: Block; i: number }[]>([]);
  const ids = x.wall.map((b) => b.id).join();
  useLayoutEffect(() => {
    const before = prev.current;
    prev.current = x.wall;
    const here = new Set(x.wall.map((b) => b.id));
    const gone = before.map((b, i) => ({ b, i })).filter(({ b }) => !here.has(b.id));
    if (!gone.length) return;
    setBroken(gone);
    const id = setTimeout(() => setBroken([]), BREAK_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  const by = x.feed[0]?.by;

  const at = (i: number) => ({
    width: size,
    height: size,
    fontSize: size * 0.62,
    transform: `translate(${(i % cols) * size}px, ${Math.floor(i / cols) * size}px)`,
  });
  return (
    <div ref={room} className="fiesta-wall">
      <div className="fiesta-wall__blocks" style={{ width: size * cols, height: size * DERRUMBE_ROWS }}>
        {/* (always in the same order: a moved element would start its
            transition over) */}
        {x.wall
          .map((b, i) => ({ b, i }))
          .sort((p, q) => p.b.id - q.b.id)
          .map(({ b, i }) => (
            <div key={b.id} className="fiesta-block" style={at(i)}>
              <span className={`selectedLetter ${b.id >= round.letters.length ? "is-new" : ""}`}>{b.c}</span>
            </div>
          ))}
        {broken.map(({ b, i }) => (
          <div key={`x${b.id}`} className="fiesta-block is-broken" style={at(i)} aria-hidden="true">
            <span
              className="selectedLetter"
              style={by != null ? { background: playerColor(players, by) } : undefined}
            >
              {b.c}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function DerrumbeTv({ round }: { round: DerrumbeRound }) {
  const { t } = useTranslation();
  const team = useFiestaStore((s) => s.team);
  const players = useFiestaStore((s) => s.players);
  const x = useX<DerrumbeX>();
  if (!x) return null;
  return (
    <div className="fiesta-play fiesta-derrumbe">
      <div className="fiesta-counts">
        <span className="btn btn--deco btn--xs fiesta-count">
          {team === "juntos"
            ? t("fiesta.games.derrumbe.goal", { n: x.down, total: round.goal })
            : t("fiesta.games.derrumbe.down", { n: x.down })}
        </span>
        <span className="btn btn--deco btn--xs btn--ghost fiesta-count">
          {t("fiesta.games.derrumbe.longest", { n: x.longest })}
        </span>
      </div>
      <Wall round={round} x={x} />
      {/* The last words, newest on top */}
      <ul className="fiesta-derrumbe__feed">
        {x.feed.map((f) => {
          const who = players.find((p) => p.id === f.by);
          return (
            <li key={f.word}>
              {who && <PlayerTile player={who} />}
              <b>
                <FitText>{f.word}</FitText>
              </b>
              <span>+{f.points}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function DerrumbePhone({ round, meId, send }: PhoneProps<DerrumbeRound>) {
  const { t } = useTranslation();
  const x = useX<DerrumbeX>();
  const phones = usePhones();
  const juntos = useFiestaStore((s) => s.team === "juntos");
  return (
    <>
      {x && phones && juntos && (
        <span className="fiesta-tag fiesta-tag--hot fiesta-phone__chip">
          {t("fiesta.games.derrumbe.goal", { n: x.down, total: round.goal })}
        </span>
      )}
      {x && <Wall round={round} x={x} />}
      <WordEntry meId={meId} send={send} />
    </>
  );
}

// ── TIC TAC ───────────────────────────────────────────────────────────────

function OrderText({ order }: { order: Order }) {
  const { t } = useTranslation();
  return <>{t(`fiesta.games.tictac.order.${order.k}`, { v: order.v ?? "" })}</>;
}

function TictacTv({ round }: { round: TictacRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const x = useX<TictacX>();
  const elapsed = useElapsed(100);
  const order = x && round.orders?.[x.t];
  if (!order) return null;
  const tic = x.phase === "tic";
  return (
    <div className="fiesta-play fiesta-play--center fiesta-tictac">
      <div className="fiesta-counts">
        <span className="btn btn--deco btn--xs fiesta-count">
          {t("fiesta.games.tictac.orderN", { n: x.t + 1, total: round.orders.length })}
        </span>
      </div>
      <h2 key={x.t} className={`fiesta-tictac__order ${tic ? "" : "is-over"}`}>
        <OrderText order={order} />
      </h2>
      <Tiles letters={round.letters} size="lg" />
      {/* The clock, or what would have done (the same room for both) */}
      <div className="fiesta-tictac__line">
        {tic ? (
          <FuseBar gone={Math.max(0, Math.min(1, (elapsed - x.at) / TICTAC_ORDER_MS))} />
        ) : (
          <p className="fiesta-hint">{t("fiesta.games.tictac.examples", { words: orderExamples(round, x.t).join(" · ") })}</p>
        )}
      </div>
      <div className={`fiesta-picks ${players.length > 6 ? "is-many" : ""}`}>
        {players.map((p) => {
          const done = !!x.obeyed[p.id]?.[x.t];
          // (while it's on: what they come with, until they make it)
          const run = done || !tic ? tictacRun(x, p.id, x.t) : tictacRun(x, p.id, x.t - 1);
          return (
            <div key={p.id} className={`fiesta-pick ${done ? "is-in" : ""} ${!tic && !done ? "is-out" : ""}`}>
              <PlayerTile player={p} />
              <span>{tic ? (run ? `×${Math.min(TICTAC_TOP, run)}` : "…") : done ? `+${tictacGain(x, p.id, x.t)}` : "✗"}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TictacPhone({ round, meId, send }: PhoneProps<TictacRound>) {
  const { t } = useTranslation();
  const x = useX<TictacX>();
  const order = x && round.orders?.[x.t];
  const done = !!x?.obeyed?.[meId]?.[x.t];
  const tic = x?.phase === "tic";
  return (
    <>
      {order && (
        <p key={x.t} className={`fiesta-tictac__order ${done ? "is-done" : tic ? "" : "is-over"}`}>
          <OrderText order={order} />
        </p>
      )}
      <Tiles letters={round.letters} size="sm" className="fiesta-tiles--alone" />
      {/* Done: the next one can't be sent yet (the input never goes: the
          keyboard would close) */}
      <WordEntry
        meId={meId}
        send={send}
        hold={done || (!!order && !tic)}
        placeholder={
          done
            ? t("fiesta.games.tictac.done", { n: tictacGain(x!, meId, x!.t) })
            : order && !tic
              ? t("fiesta.games.tictac.tac")
              : undefined
        }
      />
    </>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const GAME_VIEWS_7: Record<
  "derrumbe" | "tictac",
  { Tv: React.ComponentType<{ round: any }>; Phone: React.ComponentType<PhoneProps<any>> }
> = {
  derrumbe: { Tv: DerrumbeTv, Phone: DerrumbePhone },
  tictac: { Tv: TictacTv, Phone: TictacPhone },
};
/* eslint-enable @typescript-eslint/no-explicit-any */
