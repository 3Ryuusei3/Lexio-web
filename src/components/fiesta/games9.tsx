/** SOPA GIGANTE as drawn on the main screen and the phones */
import { memo } from "react";
import { useTranslation } from "react-i18next";

import FitText from "../../atoms/FitText";
import useFiestaStore from "../../store/useFiestaStore";
import { sopaCount, type SopaRound, type SopaX } from "../../modes/fiesta/games9";
import type { PhoneProps } from "./games";
import { useX } from "./games2";
import { playerColor } from "./parts";
import WordEntry from "./WordEntry";

/** A cell's side in the drawing's units */
const CELL = 10;
/** Your last words on the phone */
const MINE = 9;

const center = (i: number, cols: number) => ({ x: (i % cols) * CELL + CELL / 2, y: Math.floor(i / cols) * CELL + CELL / 2 });

/** The letters, a group each row (they come in one after the other) */
const Letters = memo(function Letters({ letters, cols, taken }: { letters: string[]; cols: number; taken: string }) {
  const on = new Set(taken.split(",").map(Number));
  return (
    <>
      {Array.from({ length: letters.length / cols }, (_, r) => (
        <g key={r} className="fiesta-sopa__row" style={{ animationDelay: `${r * 50}ms` }}>
          {letters.slice(r * cols, (r + 1) * cols).map((c, k) => {
            const i = r * cols + k;
            const { x, y } = center(i, cols);
            return (
              <text key={i} x={x} y={y} dy="0.35em" className={taken && on.has(i) ? "is-taken" : undefined}>
                {c}
              </text>
            );
          })}
        </g>
      ))}
    </>
  );
});

function Soup({ round, x }: { round: SopaRound; x: SopaX | undefined }) {
  const players = useFiestaStore((s) => s.players);
  const rows = round.letters.length / round.cols;
  const found = Object.entries(x?.words ?? {}).filter(([w]) => round.spots[w]);
  const line = (w: string) => {
    const cells = round.spots[w];
    const a = center(cells[0], round.cols);
    const b = center(cells[cells.length - 1], round.cols);
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  };
  return (
    <div className="fiesta-sopa__soup">
      <svg viewBox={`-2 -2 ${round.cols * CELL + 4} ${rows * CELL + 4}`} aria-hidden="true">
        {/* Each word found, a band in the colour of who got it */}
        {found.map(([w, by]) => (
          <g key={w} className="fiesta-sopa__band">
            <line {...line(w)} stroke="var(--clr-ink)" strokeWidth="9.4" />
            <line {...line(w)} stroke={playerColor(players, by)} strokeWidth="8" />
          </g>
        ))}
        {(x?.hints ?? []).map((w) => {
          const c = center(round.spots[w][0], round.cols);
          return <circle key={w} className="fiesta-sopa__hint" cx={c.x} cy={c.y} r="4.4" />;
        })}
        <Letters letters={round.letters} cols={round.cols} taken={found.flatMap(([w]) => round.spots[w]).join(",")} />
      </svg>
    </div>
  );
}

/** A hidden word on the list: its first letter and a hole for each of the
 *  rest (whole, it would only have to be copied); found, crossed out on the
 *  colour of who got it */
function ListWord({ word, by, lit }: { word: string; by: number | undefined; lit: boolean }) {
  const players = useFiestaStore((s) => s.players);
  if (by !== undefined)
    return (
      <li className="is-found" style={{ background: playerColor(players, by) }}>
        <FitText>{word}</FitText>
      </li>
    );
  return (
    <li className={lit ? "is-lit" : undefined}>
      <b>{word[0]}</b>
      {Array.from({ length: word.length - 1 }, (_, i) => (
        <i key={i} />
      ))}
    </li>
  );
}

function SopaTv({ round }: { round: SopaRound }) {
  const { t } = useTranslation();
  const x = useX<SopaX>();
  const team = useFiestaStore((s) => s.team);
  const n = sopaCount(round, x, team);
  const words = x?.words ?? {};
  // (words nobody hid, read there by chance: they count too)
  const extra = Object.keys(words).filter((w) => !round.board.includes(w)).length;
  return (
    <div className="fiesta-play fiesta-sopa">
      <Soup round={round} x={x} />
      <div className="fiesta-sopa__side">
        <span className="btn btn--deco btn--xs fiesta-count">
          {team === "juntos"
            ? t("fiesta.games.sopa.goal", { n, total: round.goal })
            : `${n} / ${round.board.length}`}
        </span>
        <ul className="fiesta-sopa__list">
          {round.board.map((w) => (
            <ListWord key={w} word={w} by={words[w]} lit={!!x?.hints.includes(w)} />
          ))}
        </ul>
        {extra > 0 && <small className="fiesta-sopa__extra">{t("fiesta.games.sopa.extra", { count: extra })}</small>}
      </div>
    </div>
  );
}

/** The soup is on the TV: here, your words and the input */
function SopaPhone({ meId, send }: PhoneProps<SopaRound>) {
  const { t } = useTranslation();
  const x = useX<SopaX>();
  const mine = x?.found[meId] ?? [];
  return (
    <>
      <section className="babel-panel babel-panel--pink fiesta-phone__card fiesta-phone__middle fiesta-sopa__mine">
        <h2 className="babel-panel__label">{t("fiesta.games.sopa.mine", { n: mine.length })}</h2>
        {mine.length ? (
          <div className="fiesta-chips">
            {mine.slice(-MINE).map((w) => (
              <span key={w} className="btn btn--deco btn--xs btn--daily">
                {w}
              </span>
            ))}
          </div>
        ) : (
          <p className="fiesta-phone__ask">{t("fiesta.games.sopa.ways")}</p>
        )}
      </section>
      <WordEntry meId={meId} send={send} />
    </>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const GAME_VIEWS_9: Record<
  "sopa",
  { Tv: React.ComponentType<{ round: any }>; Phone: React.ComponentType<PhoneProps<any>> }
> = {
  sopa: { Tv: SopaTv, Phone: SopaPhone },
};
/* eslint-enable @typescript-eslint/no-explicit-any */
