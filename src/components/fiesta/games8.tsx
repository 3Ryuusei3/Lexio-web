/** TABLERO FALSO as drawn on the main screen and the phones */
import { useTranslation } from "react-i18next";

import useFiestaStore from "../../store/useFiestaStore";
import {
  FALSO_LOOK_MS,
  falsoFound,
  falsoGain,
  type FalsoRound,
  type FalsoX,
} from "../../modes/fiesta/games8";
import type { PhoneProps } from "./games";
import { useElapsed, useX } from "./games2";
import { BoardWord, FuseBar, PlayerTile } from "./parts";

/** Tiles of the ones who found it; the rest, as a number */
const FINDERS_SHOWN = 3;

/** One mark for each made-up word: the ones found, filled in */
function Marks({ n, total }: { n: number; total: number }) {
  return (
    <span className="fiesta-falso__marks" aria-label={`${n} / ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < n ? "is-on" : ""} />
      ))}
    </span>
  );
}

function FalsoTv({ round }: { round: FalsoRound }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const x = useX<FalsoX>();
  const elapsed = useElapsed(100);
  if (!x) return null;
  const board = round.boards[x.t];
  const showing = x.phase !== "look";
  return (
    <div className={`fiesta-play fiesta-play--center fiesta-falso ${players.length > 6 ? "is-many" : ""}`}>
      <div className="fiesta-counts">
        <span className="btn btn--deco btn--xs fiesta-count">
          {t("fiesta.games.falso.board", { n: x.t + 1, total: round.boards.length })}
        </span>
      </div>
      <h2 className="fiesta-question">{t(showing ? "fiesta.games.falso.were" : "fiesta.games.falso.ask")}</h2>
      <div className="fiesta-falso__board">
        {board.words.map((w, i) => {
          const fake = showing && board.fakes.includes(i);
          const ids = fake ? (x.finders[x.t]?.[i] ?? []) : [];
          const shown = ids.slice(0, ids.length > FINDERS_SHOWN ? FINDERS_SHOWN - 1 : FINDERS_SHOWN);
          return (
            <div key={`${x.t}-${i}`} className={`fiesta-falso__word ${fake ? "is-fake" : showing ? "is-real" : ""}`}>
              <BoardWord word={w} shown />
              {/* Who found it, the first one first */}
              {fake && (
                <span className="fiesta-voters">
                  {shown.map((id) => {
                    const p = players.find((k) => k.id === id);
                    return p && <PlayerTile key={id} player={p} />;
                  })}
                  {ids.length > FINDERS_SHOWN && <b>+{ids.length - FINDERS_SHOWN + 1}</b>}
                  {!ids.length && <small>{t("fiesta.games.falso.nobody")}</small>}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="fiesta-tictac__line">
        {!showing && <FuseBar gone={Math.max(0, Math.min(1, (elapsed - x.at) / FALSO_LOOK_MS))} />}
      </div>
      {/* How many each one has: never which */}
      <div className={`fiesta-picks ${players.length > 6 ? "is-many" : ""}`}>
        {players.map((p) => {
          const n = falsoFound(x, p.id).length;
          return (
            <div key={p.id} className={`fiesta-pick ${n >= board.fakes.length ? "is-in" : ""}`}>
              <PlayerTile player={p} />
              {showing ? <span>+{falsoGain(x, p.id)}</span> : <Marks n={n} total={board.fakes.length} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FalsoPhone({ round, meId, send }: PhoneProps<FalsoRound>) {
  const { t } = useTranslation();
  const x = useX<FalsoX>();
  const elapsed = useElapsed(200);
  if (!x) return null;
  const board = round.boards[x.t];
  const showing = x.phase !== "look";
  const found = falsoFound(x, meId);
  const touched = x.touched[meId] ?? [];
  const frozen = showing ? 0 : Math.max(0, (x.frozenUntil[meId] ?? 0) - elapsed);
  const left = board.fakes.length - found.length;
  const wrong = touched[touched.length - 1];
  return (
    <>
      <p className={`fiesta-falso__say ${frozen ? "is-frozen" : left ? "" : "is-done"}`}>
        {showing
          ? `+${falsoGain(x, meId)}`
          : frozen
            ? t("fiesta.games.falso.frozen", { word: board.words[wrong], n: Math.ceil(frozen / 1000) })
            : left
              ? t("fiesta.games.falso.left", { count: left })
              : t("fiesta.games.falso.all")}
      </p>
      <div className={`fiesta-falso__touch ${frozen ? "is-frozen" : ""}`}>
        {board.words.map((w, i) => {
          const hit = found.includes(i);
          const real = touched.includes(i);
          const missed = showing && !hit && board.fakes.includes(i);
          return (
            <button
              key={`${x.t}-${i}`}
              type="button"
              className={`btn fiesta-falso__btn ${hit ? "is-hit" : real ? "is-real" : missed ? "is-missed" : showing ? "is-off" : ""}`}
              disabled={showing || !!frozen || hit || real || !left}
              onClick={() => send({ i, t: x.t })}
            >
              {w}
            </button>
          );
        })}
      </div>
    </>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const GAME_VIEWS_8: Record<
  "falso",
  { Tv: React.ComponentType<{ round: any }>; Phone: React.ComponentType<PhoneProps<any>> }
> = {
  falso: { Tv: FalsoTv, Phone: FalsoPhone },
};
/* eslint-enable @typescript-eslint/no-explicit-any */
