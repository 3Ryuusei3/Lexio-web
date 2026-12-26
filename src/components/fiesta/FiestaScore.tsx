/**
 * After each game, its points. Each for themselves: the players' table
 * (this game and the total). Together: how the team did and the bonus all
 * get, plus who helped most, who was quickest and who missed most. A party
 * of only team games (juntos) has one score, the group's, shown BABEL style
 * line by line.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import useFiestaStore from "../../store/useFiestaStore";
import type { FiestaPlayer, PlayedGame } from "../../modes/fiesta/types";
import { PlayerTile, PodiumBlocks, placeOf, playerColor, useMe } from "./parts";
import FitText from "../../atoms/FitText";

/** A number counting up to its value */
export function CountUp({ to, from = 0, ms = 900 }: { to: number; from?: number; ms?: number }) {
  const [v, setV] = useState(from);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      setV(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, from, ms]);
  return <>{v.toLocaleString("es-ES")}</>;
}

const sum = (r: Record<number, number>) => Object.values(r).reduce((a, b) => a + b, 0);
const seconds = (ms: number) => `${(ms / 1000).toFixed(1).replace(".", ",")} S`;

/** Who helped most, was quickest, missed most in a team game (only if
 *  someone did) */
export function highlightsOf(h: PlayedGame, players: FiestaPlayer[]) {
  const by = (pick: (id: number) => number | undefined, better: (a: number, b: number) => boolean) => {
    let best: { p: FiestaPlayer; v: number } | null = null;
    for (const p of players) {
      const v = pick(p.id);
      if (v === undefined) continue;
      if (!best || better(v, best.v)) best = { p, v };
    }
    return best;
  };
  const helped = by((id) => (h.hits[id] ? h.hits[id] : undefined), (a, b) => a > b);
  const quickest = by((id) => h.fastMs[id], (a, b) => a < b);
  const missed = by((id) => (h.misses[id] ? h.misses[id] : undefined), (a, b) => a > b);
  return { helped, quickest, missed };
}

function Highlights({ h }: { h: PlayedGame }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const { helped, quickest, missed } = highlightsOf(h, players);
  const card = (key: string, x: { p: FiestaPlayer; v: number } | null, value: string) =>
    x && (
      <section key={key} className={`babel-panel babel-panel--pink fiesta-score__hl fiesta-score__hl--${key}`}>
        <h3 className="babel-panel__label">{t(`fiesta.score.${key}`)}</h3>
        <span className="fiesta-score__hl-who">
          <PlayerTile player={x.p} />
          <FitText className="fiesta-name">{x.p.name}</FitText>
        </span>
        <small>{value}</small>
      </section>
    );
  if (!helped && !quickest && !missed) return null;
  return (
    <div className="fiesta-score__hls">
      {card("helped", helped, t("fiesta.score.hits", { count: helped?.v ?? 0 }))}
      {card("quickest", quickest, quickest ? seconds(quickest.v) : "")}
      {card("missed", missed, t("fiesta.score.misses", { count: missed?.v ?? 0 }))}
    </div>
  );
}

/** How the team did, and the bonus it gave */
function TeamLine({ h, group }: { h: PlayedGame; group: boolean }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players.length);
  const level = h.level ?? "none";
  const tone = level === "full" ? "screen-ribbon--green" : level === "half" ? "" : "screen-ribbon--pink";
  return (
    <div className="fiesta-score__team">
      <h2 className={`screen-ribbon fiesta-big-ribbon fiesta-score__level ${tone}`}>{t(`fiesta.score.level.${level}`)}</h2>
      <span className="fiesta-tag fiesta-tag--hot">
        {h.bonus
          ? group
            ? t("fiesta.score.bonusGroup", { n: h.bonus * players })
            : t("fiesta.score.bonusEach", { n: h.bonus })
          : t("fiesta.score.noBonus")}
      </span>
    </div>
  );
}

/** Each for themselves: everyone's points in this game and overall */
function Table({ h }: { h: PlayedGame }) {
  const { t } = useTranslation();
  const players = useFiestaStore((s) => s.players);
  const scores = useFiestaStore((s) => s.scores);
  const ranking = [...players].sort((a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0));
  return (
    <ol className="fiesta-score__table">
      <li className="fiesta-score__row fiesta-score__row--head" aria-hidden="true">
        <span />
        <span />
        <span>{t("fiesta.score.thisGame")}</span>
        <span>{t("fiesta.score.total")}</span>
      </li>
      {ranking.map((p, i) => {
        const won = h.points[p.id] ?? 0;
        const total = scores[p.id] ?? 0;
        const place = placeOf(ranking, scores, p.id);
        return (
          <li
            key={p.id}
            className={`fiesta-score__row fiesta-score__row--p${Math.min(place, 4)} ${h.best?.id === p.id ? "is-best" : ""}`}
            style={{ "--pc": playerColor(players, p.id), animationDelay: `${i * 90}ms` } as React.CSSProperties}
          >
            <span className="fiesta-score__place">{place}.º</span>
            <span className="fiesta-score__who">
              <PlayerTile player={p} />
              <FitText className="fiesta-name">{p.name}</FitText>
            </span>
            <span className={`fiesta-score__won ${won ? "" : "is-zero"}`}>{won ? `+${won}` : "0"}</span>
            <b className="fiesta-score__total">
              <CountUp from={total - won} to={total} />
            </b>
          </li>
        );
      })}
    </ol>
  );
}

/** Together (all team games): the group's points, piece by piece */
function GroupLines({ h }: { h: PlayedGame }) {
  const { t } = useTranslation();
  const scores = useFiestaStore((s) => s.scores);
  const players = useFiestaStore((s) => s.players.length);
  const bonus = h.bonus * players;
  const game = sum(h.points);
  const now = sum(scores);
  const lines = [
    { key: "base", n: h.parts.base },
    { key: "speed", n: h.parts.speed },
    { key: "extra", n: h.parts.extra },
    { key: "bonus", n: bonus },
  ].filter((l) => l.n > 0);
  return (
    <div className="fiesta-score__group">
      <section className="babel-panel babel-panel--pink fiesta-score__lines">
        <h3 className="babel-panel__label">{t("fiesta.score.groupGame")}</h3>
        <ul>
          {lines.map((l, i) => (
            <li key={l.key} className="fiesta-score__line" style={{ animationDelay: `${i * 260}ms` }}>
              <span>{t(`fiesta.score.line.${l.key}`)}</span>
              <b>+{l.n.toLocaleString("es-ES")}</b>
            </li>
          ))}
          <li className="fiesta-score__line fiesta-score__line--total" style={{ animationDelay: `${lines.length * 260}ms` }}>
            <span>{t("fiesta.score.line.total")}</span>
            <b>{game.toLocaleString("es-ES")}</b>
          </li>
        </ul>
      </section>
      <div className="fiesta-score__run">
        <span>{t("fiesta.score.groupRun")}</span>
        <b>
          <CountUp from={now - game} to={now} ms={1400} />
        </b>
      </div>
    </div>
  );
}

export function ScoreTv() {
  const list = useFiestaStore((s) => s.list);
  const players = useFiestaStore((s) => s.players);
  const scores = useFiestaStore((s) => s.scores);
  const h = useFiestaStore((s) => s.history[s.history.length - 1]);
  if (!h) return null;
  const team = h.team === "juntos";
  const group = list === "juntos";
  if (group) {
    // Only team games: one score, the group's
    return (
      <div className="fiesta-score fiesta-score--group">
        <TeamLine h={h} group />
        <div className="fiesta-score__body">
          <GroupLines h={h} />
          <Highlights h={h} />
        </div>
      </div>
    );
  }
  const ranking = [...players].sort((a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0));
  // How the party goes after it: the podium on the left (and how a team
  // game went), everyone's points on the right
  return (
    <div className="fiesta-score fiesta-score--split">
      <div className="fiesta-score__left">
        {team && <TeamLine h={h} group={false} />}
        <PodiumBlocks ranking={ranking} scores={scores} className="fiesta-podium__blocks--score" />
        {team && <Highlights h={h} />}
      </div>
      <Table h={h} />
    </div>
  );
}

/** The phone: what you won in it, and where you are */
export function ScorePhone() {
  const { t } = useTranslation();
  const me = useMe();
  const list = useFiestaStore((s) => s.list);
  const scores = useFiestaStore((s) => s.scores);
  const players = useFiestaStore((s) => s.players);
  const h = useFiestaStore((s) => s.history[s.history.length - 1]);
  const phones = useFiestaStore((s) => s.phones);
  if (!h || !me) return null;
  const won = h.points[me.id] ?? 0;
  const total = scores[me.id] ?? 0;
  const place = 1 + players.filter((p) => (scores[p.id] ?? 0) > total).length;
  const { helped, quickest, missed } = h.team === "juntos" ? highlightsOf(h, players) : { helped: null, quickest: null, missed: null };
  const mine = [
    helped?.p.id === me.id && "helped",
    quickest?.p.id === me.id && "quickest",
    missed?.p.id === me.id && "missed",
  ].filter(Boolean) as string[];
  return (
    <div className="fiesta-phone__center">
      {h.team === "juntos" && (
        <p className="fiesta-phone__ask">{t(`fiesta.score.level.${h.level ?? "none"}`)}</p>
      )}
      <div className={`fiesta-phone__verdict ${won ? "is-good" : "is-bad"}`}>
        <span>{t("fiesta.score.thisGame")}</span>
        <strong>+{won}</strong>
      </div>
      {mine.map((k) => (
        <span key={k} className="fiesta-tag fiesta-tag--hot">
          {t(`fiesta.score.you.${k}`)}
        </span>
      ))}
      <p className="fiesta-phone__ask">
        {list === "juntos"
          ? t("fiesta.score.groupChip", { n: sum(scores) })
          : t("fiesta.score.youAre", { place, n: total })}
      </p>
      {phones ? (
        // (no main screen: the first ones here)
        <PodiumBlocks
          ranking={[...players].sort((a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0))}
          scores={scores}
          className="fiesta-phone__podium"
        />
      ) : (
        <p className="fiesta-phone__hint">{t("fiesta.phone.lookTv")}</p>
      )}
    </div>
  );
}
