import { useTranslation } from "react-i18next";

import BabelTower from "../../atoms/BabelTower";
import BabelPanelActions from "./BabelPanelActions";
import {
  BabelCardsPanel,
  BabelNextPanel,
  BabelForkPanel,
  BabelRunStats,
} from "./BabelPanels";
import useBabelStore from "../../store/useBabelStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useSettled from "../../modes/babel/useSettled";
import { roomVoters, setElitePath, startNextFloor } from "../../modes/babel/controller";
import { tryClimb, useClimbArmed } from "../../modes/babel/climbConfirm";
import useGameStore from "../../store/useGameStore";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import useCaptainName from "../../modes/babel/useCaptainName";
import { computeEffects } from "../../modes/babel/cards";
import { BOSS_FLOOR, ELITE_FLOORS } from "../../modes/babel/floors";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import { BabelNavArrows } from "../../atoms/BabelReview";
import BabelPlayersButton from "../../atoms/BabelPlayersButton";

import { primeMobileKeyboard } from "../../utils/mobileKeyboard";
import FitText from "../../atoms/FitText";

/**
 * The antesala: right before a floor (after the card, the shop or the
 * event). What the floor brings, what you carry and your cards, the new
 * ones marked; then the floor starts.
 */
export default function BabelNextFloor() {
  const { t } = useTranslation();
  const settled = useSettled();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const cards = useBabelStore((s) => s.cards);
  const multi = useBabelStore((s) => s.multi);
  const captainName = useCaptainName();
  const mine = !multi || canSteer();
  const effects = computeEffects(cards);
  const next = floor + 1;
  const isBoss = next >= BOSS_FLOOR;
  // Crossroads: the normal floor or its elite version (captain / host)
  const skipNext = useBabelStore((s) => s.skipNext);
  const fork = ELITE_FLOORS.includes(next) && !skipNext;
  const eliteNext = useBabelStore((s) => s.eliteNext);
  // (the floor doesn't start until a path is chosen)
  const mustPick = fork && eliteNext === null;
  const pickPath = (elite: boolean) => {
    if (!mine) return;
    if (multi) sendBabelAction({ type: "path", elite });
    else setElitePath(elite);
  };
  // Room: everyone else votes a path; the captain sees the votes and picks
  const pathVotes = useBabelStore((s) => s.pathVotes);
  const votedPaths = Object.values(pathVotes);
  const forkVotes = multi
    ? {
        normal: votedPaths.filter((v) => !v).length,
        elite: votedPaths.filter((v) => v).length,
      }
    : undefined;
  // New since the last floor: picked after it, or bought / won at this stop
  const newIds = cards.filter((c) => (c.since ?? -1) >= floor).map((c) => c.id);

  // Room, before the boss: everyone says they're ready; the captain (or
  // the host) starts once all are, or forces it with a second tap
  const ready = useBabelStore((s) => s.ready);
  const myId = useGameStore((s) => s.playerId);
  useRoomRealtimeStore((s) => s.players);
  useRoomRealtimeStore((s) => s.online);
  const readyCheck = multi && isBoss;
  const voters = readyCheck ? roomVoters() : [];
  const readyCount = voters.filter((p) => ready[String(p.id)] || (mine && p.id === myId)).length;
  const everyoneReady = readyCount >= voters.length;
  const imReady = myId !== null && !!ready[String(myId)];
  const forceArmed = useClimbArmed();

  const start = (force = false) => {
    if (!settled || mustPick) return;
    // This tap opens the keyboard for the floor (phones)
    primeMobileKeyboard();
    if (multi) sendBabelAction({ type: "continue", force });
    else startNextFloor();
  };

  const action = mine && mustPick ? (
    <button type="button" className="btn btn--babel babel-climb-btn" disabled>
      {t("babel.path.pickFirst")}
    </button>
  ) : mine ? (
    <button
      type="button"
      className={`btn btn--babel babel-climb-btn ${readyCheck && !everyoneReady && forceArmed ? "is-armed" : ""}`}
      onClick={() => {
        if (readyCheck && !everyoneReady) tryClimb(() => start(true));
        else start();
      }}
      autoFocus
    >
      {readyCheck && !everyoneReady
        ? forceArmed
          ? t("babel.ready.forceAgain")
          : t("babel.ready.waiting", { count: readyCount, total: voters.length })
        : isBoss
          ? `★ ${t("babel.ante.startBoss")}`
          : // (phones: short, it has to fit beside the arrow and the
            // players)
            fork && eliteNext === true
            ? `▲ ${t(isMobile ? "babel.ante.startEliteShort" : "babel.ante.startElite", { floor: next })}`
            : `▲ ${t(isMobile ? "babel.ante.startShort" : "babel.ante.start", { floor: next })}`}
    </button>
  ) : readyCheck ? (
    <button
      type="button"
      className={`btn ${imReady ? "btn--win" : "btn--babel"}`}
      onClick={() => sendBabelAction({ type: "ready", value: !imReady })}
    >
      {imReady
        ? `✓ ${t("babel.ready.done", { count: readyCount, total: voters.length })}`
        : t("babel.ready.me")}
    </button>
  ) : (
    <button type="button" className="btn btn--babel" disabled>
      <FitText>{t("babel.room.waitingFor", { name: captainName ?? "" })}</FitText>
    </button>
  );

  return (
    <>
      <div className="game__container babel-screen babel-screen--v4 babel-screen--next">
        <BabelPanelActions />
        <BabelTopPurse />
        <h1
          className={`screen-ribbon ${isBoss ? "screen-ribbon--boss" : "screen-ribbon--babel"}`}
        >
          {isBoss
            ? t("babel.ante.boss")
            : t("babel.ante.title", { floor: next })}
        </h1>
        <BabelScroll>
          <BabelTower
            floor={floor}
            passed
            noShop={effects.noShop}
            className="babel-box-tower"
          />
          <BabelRunStats />
          <div className={`babel-v4-panels babel-ante-panels ${fork ? "is-fork" : ""}`}>
            <div className="babel-ante-next">
              {fork ? (
                // Crossroads: the two ways up are the screen
                <BabelForkPanel
                  floor={next}
                  elite={eliteNext}
                  onPick={pickPath}
                  disabled={!mine}
                  votes={forkVotes}
                  myVote={myId !== null ? (pathVotes[String(myId)] ?? null) : null}
                  onVote={
                    multi && !mine
                      ? (elite) => sendBabelAction({ type: "pathVote", elite })
                      : undefined
                  }
                />
              ) : (
                <BabelNextPanel floor={next} />
              )}
            </div>
            <div className="babel-ante-side">
              <BabelCardsPanel newCardIds={newIds} />
            </div>
          </div>
          {!isMobile && (
            <div className="babel-v4-actions">
              <BabelNavArrows>
                {multi && <BabelPlayersButton />}
                {action}
              </BabelNavArrows>
            </div>
          )}
        </BabelScroll>
      </div>
      {isMobile && (
        <div className="screen-actions">
          <BabelNavArrows>
            {multi && <BabelPlayersButton />}
            {action}
          </BabelNavArrows>
        </div>
      )}
    </>
  );
}
