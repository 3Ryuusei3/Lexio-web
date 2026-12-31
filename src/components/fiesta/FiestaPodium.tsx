/** End of the party: podium and joke awards (TV), your place (phones) */
import { useEffect, useRef, useState } from "react";

import SegmentedTabs from "../../atoms/SegmentedTabs";
import { useTranslation } from "react-i18next";

import useFiestaStore from "../../store/useFiestaStore";
import { useLeaderPress, useLeaderStep } from "../../realtime/roomLeader";
import useGameStore from "../../store/useGameStore";
import { showToast } from "../../atoms/Toast";
import useRoomManager from "../../hooks/useRoomManager";
import { resetProgress } from "../../hooks/useRoomSync";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { saveRoomSession } from "../../realtime/roomSession";
import { resetFiesta } from "../../modes/fiesta/controller";
import { Burst, PlayerTile, PodiumBlocks, ReactBar, ReactionsLayer, placeOf, useMe } from "./parts";
import CountUp from "../../atoms/CountUp";
import TvFrame from "./TvFrame";
import FitText from "../../atoms/FitText";
import { leaveToHome } from "../../utils/leaveToHome";
import { navigate } from "../../utils/navigation";

/** Host: a new FIESTA room for the same group (the phones follow it, as in
 *  the other modes' rematch) */
function useAnotherParty() {
  const { t } = useTranslation();
  const roomManager = useRoomManager();
  const [creating, setCreating] = useState(false);
  const start = async () => {
    const g = useGameStore.getState();
    if (!g.roomCode || creating) return;
    setCreating(true);
    const newCode = roomManager.generateRoomCode();
    const result = await roomManager.createNewRoomForRematch(
      g.roomCode,
      newCode,
      g.playerName,
      // (FIESTA has no difficulty)
      "easy",
      // (the group keeps its name)
      useRoomRealtimeStore.getState().room?.name ?? undefined,
      "fiesta",
    );
    if (result.error || !result.data) {
      showToast(t("fiesta.podium.againError"), "error");
      setCreating(false);
      return;
    }
    g.setRoomCode(result.data.roomCode);
    g.setRoomId(result.data.roomId);
    g.setPlayerId(result.data.playerId);
    saveRoomSession({
      code: result.data.roomCode,
      roomId: result.data.roomId,
      playerId: result.data.playerId,
      name: g.playerName,
      role: "host",
    });
    resetProgress();
    resetFiesta();
    navigate(`/game?id=${newCode}`);
    g.setMode("room");
  };
  // Whoever was given the remote can ask for it too, from their phone
  useLeaderStep("again", creating ? null : () => void start());
  const lead = useLeaderPress("again");
  return { start: lead.leads ? lead.press : () => void start(), creating: creating || lead.busy, leads: lead.leads };
}

function useRanking() {
  const players = useFiestaStore((s) => s.players);
  const scores = useFiestaStore((s) => s.scores);
  return [...players].sort((a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0));
}

interface Award {
  key: string;
  label: string;
  id: number;
  value?: string;
}

const secs = (ms: number) => `${(ms / 1000).toFixed(1).replace(".", ",")} s`;

/**
 * The night's awards (jokes too): everyone has a chance to be on the TV.
 * Only the ones somebody actually earned.
 */
function useAwards(): Award[] {
  const { t } = useTranslation();
  const ranking = useRanking();
  const stats = useFiestaStore((s) => s.stats);
  const history = useFiestaStore((s) => s.history);
  const list = useFiestaStore((s) => s.list);
  const out: Award[] = [];
  const top = <T,>(items: T[], score: (x: T) => number) =>
    items.reduce<T | undefined>((best, x) => (best === undefined || score(x) > score(best) ? x : best), undefined);

  const fastest = top(
    ranking.filter((p) => stats[p.id]?.fastMs != null),
    (p) => -(stats[p.id]!.fastMs ?? 0),
  );
  if (fastest) out.push({ key: "fastest", label: t("fiesta.podium.awardFastest"), id: fastest.id, value: secs(stats[fastest.id]!.fastMs ?? 0) });
  const mostRight = top(ranking.filter((p) => (stats[p.id]?.right ?? 0) > 0), (p) => stats[p.id]?.right ?? 0);
  if (mostRight) out.push({ key: "right", label: t("fiesta.podium.awardRight"), id: mostRight.id, value: String(stats[mostRight.id]?.right ?? 0) });
  const streak = top(ranking.filter((p) => (stats[p.id]?.bestStreak ?? 0) >= 3), (p) => stats[p.id]?.bestStreak ?? 0);
  if (streak) out.push({ key: "streak", label: t("fiesta.podium.awardStreak"), id: streak.id, value: t("fiesta.podium.streakValue", { n: stats[streak.id]?.bestStreak }) });
  const longest = top(ranking.filter((p) => (stats[p.id]?.longest?.length ?? 0) >= 5), (p) => stats[p.id]?.longest?.length ?? 0);
  if (longest) out.push({ key: "longest", label: t("fiesta.podium.awardLongest"), id: longest.id, value: stats[longest.id]?.longest ?? undefined });

  // Who missed most (only if someone did, and not everyone the same)
  const missesOf = (id: number) => history.reduce((n, h) => n + (h.misses[id] ?? 0), 0);
  const bold = top(ranking.filter((p) => missesOf(p.id) > 0), (p) => missesOf(p.id));
  if (bold && ranking.length > 1 && ranking.some((p) => missesOf(p.id) < missesOf(bold.id))) {
    out.push({ key: "misses", label: t("fiesta.podium.awardMisses"), id: bold.id, value: t("fiesta.podium.missesValue", { n: missesOf(bold.id) }) });
  }

  // Each for themselves: who climbed most, from their worst place to the end
  if (list !== "juntos" && ranking.length > 2 && history.length > 1) {
    const ids = ranking.map((p) => p.id);
    const sum: Record<number, number> = {};
    const worst: Record<number, number> = {};
    for (const h of history) {
      for (const id of ids) sum[id] = (sum[id] ?? 0) + (h.points[id] ?? 0);
      for (const id of ids) {
        const place = 1 + ids.filter((o) => sum[o] > sum[id]).length;
        worst[id] = Math.max(worst[id] ?? 0, place);
      }
    }
    const finalPlace = (id: number) => 1 + ids.filter((o) => sum[o] > sum[id]).length;
    const climber = top(ids, (id) => worst[id] - finalPlace(id));
    if (climber !== undefined && worst[climber] - finalPlace(climber) >= (ranking.length >= 4 ? 2 : 1)) {
      out.push({
        key: "climb",
        label: t("fiesta.podium.awardClimb"),
        id: climber,
        value: t("fiesta.podium.climbValue", { from: worst[climber], to: finalPlace(climber) }),
      });
    }
  }

  // Who left the most games unanswered (only if someone did)
  const answered = (id: number) => stats[id]?.answered ?? 0;
  const mostAnswered = Math.max(0, ...ranking.map((p) => answered(p.id)));
  const sleepy = top(ranking, (p) => -answered(p.id));
  if (sleepy && ranking.length > 1 && answered(sleepy.id) < mostAnswered) {
    out.push({ key: "sleepy", label: t("fiesta.podium.awardSleepy"), id: sleepy.id });
  }
  return out;
}

/** What was played, game by game */
function Summary({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const history = useFiestaStore((s) => s.history);
  const players = useFiestaStore((s) => s.players);
  if (!history.length) return null;
  return (
    <section className={`babel-panel babel-panel--pink fiesta-summary ${compact ? "fiesta-summary--compact" : ""}`}>
      <h2 className="babel-panel__label">{t("fiesta.podium.summary")}</h2>
      <ol className="fiesta-summary__list">
        {history.map((h, i) => {
          const best = h.best ? players.find((p) => p.id === h.best!.id) : undefined;
          return (
            <li key={i} className="fiesta-summary__row">
              <span className="fiesta-summary__n">{i + 1}</span>
              <span className="fiesta-summary__game">{t(`fiesta.games.${h.game}.name`)}</span>
              <span className="fiesta-summary__res">
                {h.team === "juntos"
                  ? `${t(`fiesta.score.level.${h.level ?? "none"}`)}${h.bonus ? ` · +${h.bonus}` : ""}`
                  : h.rounds > 1
                    ? t("fiesta.podium.roundsOk", { n: h.roundsOk, total: h.rounds })
                    : ""}
              </span>
              {!compact && (
                <span className="fiesta-summary__best">
                  {best && (
                    <>
                      <PlayerTile player={best} /> {best.name} · {h.best!.points}
                    </>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

type PodiumTab = "ranking" | "stats" | "played";
/** The tabs take turns by themselves (nobody may be at the keyboard) */
const TAB_MS = 9000;

/**
 * The end screen's right side (each for themselves / mixed): the whole
 * ranking, the stats and what was played, as tabs that go round on their
 * own; a click picks one (and the round waits a while)
 */
function PodiumTabs({ awards }: { awards: React.ReactNode }) {
  const { t } = useTranslation();
  const ranking = useRanking();
  const scores = useFiestaStore((s) => s.scores);
  const stats = useFiestaStore((s) => s.stats);
  const [tab, setTab] = useState<PodiumTab>("ranking");
  const pausedUntil = useRef(0);
  useEffect(() => {
    const order: PodiumTab[] = ["ranking", "stats", "played"];
    const id = setInterval(() => {
      if (Date.now() < pausedUntil.current) return;
      setTab((cur) => order[(order.indexOf(cur) + 1) % order.length]);
    }, TAB_MS);
    return () => clearInterval(id);
  }, []);
  const pick = (k: PodiumTab) => {
    pausedUntil.current = Date.now() + TAB_MS * 3;
    setTab(k);
  };
  return (
    <div className="fiesta-podium__side fiesta-podium__tabs">
      <SegmentedTabs
        tabs={[
          { key: "ranking", label: t("fiesta.podium.tabRanking") },
          { key: "stats", label: t("fiesta.podium.tabStats") },
          { key: "played", label: t("fiesta.podium.tabPlayed") },
        ]}
        active={tab}
        onChange={pick}
        className="fiesta-podium__tabbar"
      />
      <div key={tab} className="fiesta-podium__pane">
        {tab === "ranking" && (
          <div className="fiesta-podium__rest fiesta-podium__ranking">
            {ranking.map((p) => {
              const place = placeOf(ranking, scores, p.id);
              return (
                <div key={p.id} className={`player-row ${place <= 3 ? `player-row--p${place}` : ""}`}>
                  <h5>{place}.º</h5>
                  <PlayerTile player={p} />
                  <h5 className="fiesta-podium__name"><FitText>{p.name}</FitText></h5>
                  <h5>{scores[p.id] ?? 0}</h5>
                </div>
              );
            })}
          </div>
        )}
        {tab === "stats" && (
          <>
            {awards}
            <div className="fiesta-stats">
              <div className="fiesta-stats__row fiesta-stats__row--head" aria-hidden="true">
                <span />
                <span>{t("fiesta.podium.right")}</span>
                <span>{t("fiesta.podium.fastest")}</span>
              </div>
              {ranking.map((p) => {
                const st = stats[p.id];
                return (
                  <div key={p.id} className="fiesta-stats__row">
                    <span className="fiesta-stats__who">
                      <PlayerTile player={p} />
                      <FitText className="fiesta-name">{p.name}</FitText>
                    </span>
                    <span>{st ? `${st.right} / ${st.answered}` : "–"}</span>
                    <span>{st?.fastMs != null ? `${(st.fastMs / 1000).toFixed(1).replace(".", ",")} s` : "–"}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}
        {tab === "played" && <Summary />}
      </div>
    </div>
  );
}

export default function FiestaPodium({ tv = false }: { tv?: boolean }) {
  const { t } = useTranslation();
  const list = useFiestaStore((s) => s.list);
  const scores = useFiestaStore((s) => s.scores);
  const stats = useFiestaStore((s) => s.stats);
  const history = useFiestaStore((s) => s.history);
  const ranking = useRanking();
  const me = useMe();
  const phones = useFiestaStore((s) => s.phones);
  const isHost = useGameStore((s) => s.role === "host");
  const team = list === "juntos";
  const allAwards = useAwards();
  const again = useAnotherParty();
  // (ended before its last game, and not to be kept)
  const unsaved = useFiestaStore((s) => s.ended === "unsaved");
  const unsavedTag = unsaved && <span className="fiesta-tag fiesta-tag--ink fiesta-podium__unsaved">{t("fiesta.podium.unsaved")}</span>;

  // Together: one score, the group's (everyone's added up)
  const group = Object.values(scores).reduce((a, b) => a + b, 0);
  const teamLine = t("fiesta.podium.groupTotal", { n: group.toLocaleString("es-ES") });

  if (!tv) {
    const place = me && ranking.some((p) => p.id === me.id) ? placeOf(ranking, scores, me.id) : 0;
    const st = me ? stats[me.id] : undefined;
    return (
      <div className="game__container game__container--player fiesta-phone fiesta-phone--podium">
        <h1 className="screen-ribbon screen-ribbon--pink">{t("fiesta.podium.title")}</h1>
        <main className="fiesta-phone__body">
          {unsavedTag}
          {team && <h2 className="screen-ribbon screen-ribbon--green fiesta-phone__won">{t("fiesta.podium.youWon")}</h2>}
          {team ? <p className="fiesta-phone__word">{teamLine}</p> : null}
          {/* (no main screen: everyone's podium, here) */}
          {phones && !team && <PodiumBlocks ranking={ranking} scores={scores} className="fiesta-phone__podium" />}
          {!team && (
            <section className="babel-panel babel-panel--pink fiesta-phone__card">
              <h2 className="babel-panel__label">{t("fiesta.podium.youPlaced")}</h2>
              <p className="fiesta-phone__place">{place ? `${place}.º` : "–"}</p>
              <p>{t("fiesta.podium.points", { n: me ? (scores[me.id] ?? 0) : 0 })}</p>
            </section>
          )}
          {st && (
            <div className="stat-grid fiesta-phone__stats">
              <div className="score__container--box score__container--box-sm stat-box stat-box--green">
                <p>{t("fiesta.podium.right")}</p>
                <h3>
                  {st.right} / {st.answered}
                </h3>
              </div>
              <div className="score__container--box score__container--box-sm stat-box stat-box--cyan">
                <p>{t("fiesta.podium.fastest")}</p>
                <h3>{st.fastMs === null ? "–" : `${(st.fastMs / 1000).toFixed(1).replace(".", ",")} s`}</h3>
              </div>
            </div>
          )}
          {me && allAwards.some((a) => a.id === me.id) && (
            <section className="babel-panel babel-panel--pink fiesta-phone__card fiesta-phone__awards">
              <h2 className="babel-panel__label">{t("fiesta.podium.yourAwards")}</h2>
              <div className="fiesta-phone__award-list">
                {allAwards
                  .filter((a) => a.id === me.id)
                  .map((a) => (
                    <span key={a.key} className="fiesta-tag fiesta-tag--hot">
                      {a.label}
                      {a.value ? ` · ${a.value}` : ""}
                    </span>
                  ))}
              </div>
            </section>
          )}
          <Summary compact />
          {!isHost && !again.leads && <p className="fiesta-phone__hint">{t("fiesta.podium.waitHost")}</p>}
        </main>
        {/* Still in the room: cheer the podium on the TV */}
        <ReactBar />
        {phones && <ReactionsLayer />}
        {/* The party is over: out of the room (no need to ask), or another
            one (whoever created it, without a main screen) */}
        <div className="fiesta-phone__bottom fiesta-phone__exit">
          {(isHost || again.leads) && (
            <button type="button" className="btn btn--lose" disabled={again.creating} onClick={again.start}>
              {t("fiesta.podium.again")}
            </button>
          )}
          <button type="button" className="btn btn--ghost" onClick={() => leaveToHome()}>
            {t("fiesta.podium.leave")}
          </button>
        </div>
      </div>
    );
  }

  // The night's awards: everyone has a chance to be on the TV
  const awards = (
    <div className={`fiesta-podium__awards ${allAwards.length > 4 ? "is-many" : ""}`}>
      {allAwards.map((a) => {
        const who = ranking.find((r) => r.id === a.id);
        if (!who) return null;
        return (
          <section key={a.key} className="babel-panel babel-panel--pink fiesta-award">
            <h2 className="babel-panel__label">{a.label}</h2>
            <span className="fiesta-award__who">
              <PlayerTile player={who} />
              <FitText className="fiesta-name">{who.name}</FitText>
            </span>
            {a.value && <small>{a.value}</small>}
          </section>
        );
      })}
    </div>
  );

  const actions = (
    <div className="fiesta-podium__actions">
      {unsavedTag}
      {/* The party is over: out of the room (no need to ask) */}
      <button type="button" className="btn btn--ghost" onClick={() => leaveToHome()}>
        {t("fiesta.podium.leave")}
      </button>
      <button type="button" className="btn btn--lose btn--start" disabled={again.creating} onClick={again.start}>
        {t("fiesta.podium.again")}
      </button>
    </div>
  );

  // Together: you won (a party can't be lost), how well, and the group's points
  if (team) {
    const teamGames = history.filter((h) => h.team === "juntos");
    const full = teamGames.filter((h) => h.level === "full").length;
    const half = teamGames.filter((h) => h.level === "half").length;
    const share = teamGames.length ? (full + half / 2) / teamGames.length : 1;
    const rank = share >= 0.7 ? "top" : share >= 0.4 ? "mid" : "low";
    return (
      <TvFrame className="fiesta-tv--podium fiesta-tv--win" ribbon={t("fiesta.podium.title")} confetti={160} party>
        <div className="fiesta-podium fiesta-podium--team">
          <div className="fiesta-win">
            <div className="fiesta-win__rays" aria-hidden="true" />
            <h2 className="screen-ribbon screen-ribbon--green fiesta-win__title">{t("fiesta.podium.youWon")}</h2>
            <span className="fiesta-tag fiesta-tag--hot fiesta-win__rank">{t(`fiesta.podium.groupTitle.${rank}`)}</span>
            <div className="fiesta-win__score">
              <Burst className="fiesta-win__burst" fill="var(--clr-accent-primary)" />
              <span>{t("fiesta.score.groupRun")}</span>
              <b>
                <CountUp to={group} ms={2200} />
              </b>
            </div>
            <p className="fiesta-win__sub">{t("fiesta.podium.challenges", { full, half, total: teamGames.length })}</p>
            {awards}
          </div>
          <div className="fiesta-podium__side">
            <Summary />
          </div>
        </div>
        {actions}
        <ReactionsLayer />
      </TvFrame>
    );
  }

  return (
    <TvFrame className="fiesta-tv--podium" ribbon={t("fiesta.podium.title")} confetti={130} party>
      <div className="fiesta-podium">
        <PodiumBlocks ranking={ranking} scores={scores} />
        <PodiumTabs awards={awards} />
      </div>
      {actions}
      <ReactionsLayer />
    </TvFrame>
  );
}
