/** End of the party: podium and joke awards (TV), your place (phones) */
import { useEffect, useRef, useState } from "react";

import SegmentedTabs from "../../atoms/SegmentedTabs";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import useFiestaStore from "../../store/useFiestaStore";
import useGameStore from "../../store/useGameStore";
import BackHomeButton from "../../atoms/BackHomeButton";
import { showToast } from "../../atoms/Toast";
import useRoomManager from "../../hooks/useRoomManager";
import { resetProgress } from "../../hooks/useRoomSync";
import { saveRoomSession } from "../../realtime/roomSession";
import { resetFiesta } from "../../modes/fiesta/controller";
import { Burst, PlayerTile, PodiumBlocks, placeOf, useMe } from "./parts";
import { CountUp } from "./FiestaScore";
import TvFrame from "./TvFrame";
import FitText from "../../atoms/FitText";
import { leaveToHome } from "../../utils/leaveToHome";

/** Host: a new FIESTA room for the same group (the phones follow it, as in
 *  the other modes' rematch) */
function useAnotherParty() {
  const { t } = useTranslation();
  const navigate = useNavigate();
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
      undefined,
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
  return { start, creating };
}

function useRanking() {
  const players = useFiestaStore((s) => s.players);
  const scores = useFiestaStore((s) => s.scores);
  return [...players].sort((a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0));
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
                    <span>{st?.fastMs != null ? `${(st.fastMs / 1000).toFixed(1).replace(".", ",")} S` : "–"}</span>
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
  const team = list === "juntos";
  const again = useAnotherParty();
  const navigate = useNavigate();

  // Together: one score, the group's (everyone's added up)
  const group = Object.values(scores).reduce((a, b) => a + b, 0);
  const teamLine = t("fiesta.podium.groupTotal", { n: group.toLocaleString("es-ES") });

  if (!tv) {
    const place = me && ranking.some((p) => p.id === me.id) ? placeOf(ranking, scores, me.id) : 0;
    const st = me ? stats[me.id] : undefined;
    return (
      <div className="game__container game__container--player fiesta-phone fiesta-phone--podium">
        <BackHomeButton className="back-control--corner" />
        <h1 className="screen-ribbon screen-ribbon--pink">{t("fiesta.podium.title")}</h1>
        <main className="fiesta-phone__body">
          {team && <h2 className="screen-ribbon screen-ribbon--green fiesta-phone__won">{t("fiesta.podium.youWon")}</h2>}
          {team ? <p className="fiesta-phone__word">{teamLine}</p> : null}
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
                <h3>{st.fastMs === null ? "–" : `${(st.fastMs / 1000).toFixed(1).replace(".", ",")} S`}</h3>
              </div>
            </div>
          )}
          <Summary compact />
          <p className="fiesta-phone__hint">{t("fiesta.podium.waitHost")}</p>
        </main>
        {/* The party is over: out of the room (no need to ask) */}
        <div className="fiesta-phone__bottom fiesta-phone__exit">
          <button type="button" className="btn btn--ghost" onClick={() => leaveToHome(navigate)}>
            {t("fiesta.podium.leave")}
          </button>
        </div>
      </div>
    );
  }

  // Joke awards: everyone has a chance to be on the TV
  const fastest = [...ranking]
    .filter((p) => stats[p.id]?.fastMs != null)
    .sort((a, b) => (stats[a.id]!.fastMs ?? 0) - (stats[b.id]!.fastMs ?? 0))[0];
  const mostRight = [...ranking]
    .filter((p) => (stats[p.id]?.right ?? 0) > 0)
    .sort((a, b) => (stats[b.id]?.right ?? 0) - (stats[a.id]?.right ?? 0))[0];
  // Who left the most games unanswered (only if someone did)
  const answered = (id: number) => stats[id]?.answered ?? 0;
  const mostAnswered = Math.max(0, ...ranking.map((p) => answered(p.id)));
  const sleepy = [...ranking].sort((a, b) => answered(a.id) - answered(b.id))[0];
  const showSleepy = !!sleepy && ranking.length > 1 && answered(sleepy.id) < mostAnswered;

  const award = (label: string, p: { id: number; name: string } | undefined, value?: string) => {
    const who = p ? ranking.find((r) => r.id === p.id) : undefined;
    return (
      who && (
        <section className="babel-panel babel-panel--pink fiesta-award">
          <h2 className="babel-panel__label">{label}</h2>
          <span className="fiesta-award__who">
            <PlayerTile player={who} />
            <FitText className="fiesta-name">{who.name}</FitText>
          </span>
          {value && <small>{value}</small>}
        </section>
      )
    );
  };
  const awards = (
    <div className="fiesta-podium__awards">
      {award(
        t("fiesta.podium.awardFastest"),
        fastest,
        fastest ? `${((stats[fastest.id]?.fastMs ?? 0) / 1000).toFixed(1).replace(".", ",")} S` : undefined,
      )}
      {award(t("fiesta.podium.awardRight"), mostRight, mostRight ? String(stats[mostRight.id]?.right ?? 0) : undefined)}
      {showSleepy && award(t("fiesta.podium.awardSleepy"), sleepy)}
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
        <div className="fiesta-podium__actions">
          <button
            type="button"
            className="btn btn--lose btn--start"
            disabled={again.creating}
            onClick={() => void again.start()}
          >
            {t("fiesta.podium.again")}
          </button>
        </div>
      </TvFrame>
    );
  }

  return (
    <TvFrame className="fiesta-tv--podium" ribbon={t("fiesta.podium.title")} confetti={130} party>
      <div className="fiesta-podium">
        <PodiumBlocks ranking={ranking} scores={scores} />
        <PodiumTabs awards={awards} />
      </div>
      <div className="fiesta-podium__actions">
        <button
          type="button"
          className="btn btn--lose btn--start"
          disabled={again.creating}
          onClick={() => void again.start()}
        >
          {t("fiesta.podium.again")}
        </button>
      </div>
    </TvFrame>
  );
}
