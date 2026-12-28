import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import BabelTower, { BabelSideTower } from "../../atoms/BabelTower";
import BabelPanelActions from "./BabelPanelActions";
import {
  BabelCardsPanel,
  BabelNextPanel,
  BabelForkPanel,
} from "./BabelPanels";
import { useCardCount } from "../../modes/babel/useEventRewards";
import useMinion from "../../modes/babel/useMinion";
import useBabelStore from "../../store/useBabelStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useSettled from "../../modes/babel/useSettled";
import {
  hasPlanScreen,
  missingPlans,
  roomVoters,
  setElitePath,
  closeFloorIntro,
  setPlanDone,
  startNextFloor,
  nextOpensIntro,
} from "../../modes/babel/controller";
import BabelPlanPanel, { BabelOraclePanel, BabelPlanSummary } from "./BabelPlanPanel";
import { tryClimb, useClimbArmed } from "../../modes/babel/climbConfirm";
import useGameStore from "../../store/useGameStore";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import useCaptainName from "../../modes/babel/useCaptainName";
import { sfxAt } from "../../utils/sfx";
import { BOSS_FLOOR, ELITE_FLOORS, eliteTier } from "../../modes/babel/floors";
import { BossInfoContent, EliteInfoContent } from "../../atoms/BabelBossInfo";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import { BabelNavArrows } from "../../atoms/BabelReview";
import BabelPlayersButton from "../../atoms/BabelPlayersButton";

import { primeMobileKeyboard } from "../../utils/mobileKeyboard";
import BabelTowerButton from "../../atoms/BabelTowerButton";
import FitText from "../../atoms/FitText";
import SegmentedTabs from "../../atoms/SegmentedTabs";
import Chevron from "../../atoms/Chevron";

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
  const cardCount = useCardCount();
  const multi = useBabelStore((s) => s.multi);
  const captainName = useCaptainName();
  const mine = !multi || canSteer();
  const next = floor + 1;
  const isBoss = next >= BOSS_FLOOR;
  // Crossroads: the normal floor or its elite version (captain / host)
  const skipNext = useBabelStore((s) => s.skipNext);
  const fork = ELITE_FLOORS.includes(next) && !skipNext;
  const eliteNext = useBabelStore((s) => s.eliteNext);
  // (the floor doesn't start until a path is chosen)
  const mustPick = fork && eliteNext === null;
  // …nor the strategy cards' choices (Destino, Forjador, Cartógrafo) and
  // the Oráculo's boss
  useBabelStore((s) => s.plan);
  const bossOptions = useBabelStore((s) => s.bossOptions);
  const mustPlan = missingPlans().length > 0 || !!bossOptions;
  // A tap picks the path; the button under it climbs (the crossroads is
  // the antesala of these floors)
  const pickPath = (elite: boolean) => {
    if (!multi) setElitePath(elite);
  };
  // Room: everyone votes a path (the captain and the host too); the most
  // voted is the one taken, a tie is the host's vote
  const pathVotes = useBabelStore((s) => s.pathVotes);
  const votedPaths = Object.values(pathVotes);
  const forkVotes = multi
    ? {
        normal: votedPaths.filter((v) => !v).length,
        elite: votedPaths.filter((v) => v).length,
      }
    : undefined;
  // Phones: the tower is the antesala's own view (a tab beside your cards)
  const [tab, setTab] = useState<"tower" | "cards">("tower");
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

  const rank = t(`babel.rank.${eliteTier(next)}`);
  const start = (force = false) => {
    if (!settled || mustPick || mustPlan) return;
    // This tap opens the keyboard for the floor (phones); not when the
    // boss's or the elite's explanation comes first (it popped up over it)
    if (!nextOpensIntro()) primeMobileKeyboard();
    if (multi) sendBabelAction({ type: "continue", force });
    else startNextFloor();
  };

  const floorIntro = useBabelStore((s) => s.floorIntro);
  // Its doors open and it jumps out (boss-in-*, babel.scss)
  useEffect(() => {
    if (!floorIntro) return;
    const big = useBabelStore.getState().floor + 1 >= BOSS_FLOOR;
    return sfxAt([60, "door", { volume: 0.6 }], [470, "minion", { volume: big ? 0.8 : 0.55, rate: big ? 0.85 : 1.1 }]);
  }, [floorIntro]);
  const bossId = useBabelStore((s) => s.bossId);
  const minion = useMinion(floor + 1);
  // Strategy cards (and the Oráculo): their own screen first, with the
  // next floor's numbers beside them
  const planDone = useBabelStore((s) => s.planDone);
  if (!planDone && hasPlanScreen()) {
    const ready = !mustPlan;
    const planAction = mine ? (
      <button
        type="button"
        className="btn btn--babel babel-climb-btn"
        disabled={!ready}
        onClick={() => {
          if (multi) sendBabelAction({ type: "planDone", value: true });
          else setPlanDone(true);
        }}
      >
        <FitText>
          {ready
            ? `✓ ${t("babel.plan.done")}`
            : bossOptions
              ? t("babel.plan.pickBoss")
              : t("babel.plan.pickFirst")}
        </FitText>
      </button>
    ) : (
      <button type="button" className="btn btn--babel" disabled>
        <FitText>{t("babel.room.waitingFor", { name: captainName ?? "" })}</FitText>
      </button>
    );
    return (
      <>
        <div className="game__container babel-screen babel-screen--v4 babel-screen--plan">
          <BabelPanelActions />
          <BabelTopPurse />
          <h1
            className={`screen-ribbon ${bossOptions ? "screen-ribbon--boss" : "screen-ribbon--babel"}`}
          >
            {bossOptions ? t("babel.plan.oracle") : t("babel.plan.screen", { floor: next })}
          </h1>
          <BabelScroll>
            {/* The tower, as on every antesala */}
            <BabelSideTower floor={floor} passed />
            {/* Oráculo first, on its own; then the strategy cards */}
            {bossOptions ? (
              <BabelOraclePanel mine={mine} />
            ) : (
              <div className="babel-plan-screen">
                <BabelNextPanel floor={next} />
                <BabelPlanPanel floor={next} mine={mine} grid />
              </div>
            )}
            {!isMobile && (
              <div className="babel-v4-actions">
                <BabelNavArrows>
                  {multi && <BabelPlayersButton />}
                  {planAction}
                </BabelNavArrows>
              </div>
            )}
          </BabelScroll>
        </div>
        {isMobile && (
          <div className="screen-actions">
            <BabelNavArrows>
              {multi && <BabelPlayersButton />}
              {planAction}
            </BabelNavArrows>
          </div>
        )}
      </>
    );
  }

  // The boss and the elite floors: first a screen with what they do (the
  // captain / host goes on from it; everyone sees it)
  if (floorIntro && bossId) {
    const introAction = mine ? (
      <button
        type="button"
        className="btn btn--babel babel-climb-btn"
        onClick={() => start(true)}
        autoFocus
      >
        {isBoss
          ? `★ ${t("babel.intro.fight")}`
          : `▲ ${t(isMobile ? "babel.ante.startEliteShort" : "babel.ante.startElite", { floor: next, rank })}`}
      </button>
    ) : (
      <button type="button" className="btn btn--babel" disabled>
        <FitText>{t("babel.room.waitingFor", { name: captainName ?? "" })}</FitText>
      </button>
    );
    const introNav = (
      <>
        {mine && (
          <button
            type="button"
            className="babel-nav-arrow babel-nav-arrow--back"
            onClick={() => {
              if (multi) sendBabelAction({ type: "introBack" });
              else closeFloorIntro();
            }}
            aria-label={t("babel.review.back")}
          >
            <Chevron back />
          </button>
        )}
        {multi && <BabelPlayersButton />}
        {introAction}
        <BabelTowerButton />
      </>
    );
    return (
      <>
        <div
          className={`game__container babel-screen babel-screen--v4 babel-screen--intro ${isBoss ? "is-boss" : "is-elite"}`}
        >
          <BabelPanelActions />
          <BabelTopPurse />
          <h1 className={`screen-ribbon ${isBoss ? "screen-ribbon--boss" : "screen-ribbon--babel"}`}>
            {isBoss ? t("babel.ante.boss") : t("babel.intro.elite", { floor: next, rank })}
          </h1>
          <BabelScroll>
            <BabelSideTower floor={floor} passed />
            <div className="boss-info babel-floor-intro">
              {isBoss ? (
                <BossInfoContent bossId={bossId} />
              ) : (
                <EliteInfoContent bossId={minion ?? bossId} tier={eliteTier(next)} />
              )}
            </div>
            {!isMobile && <div className="babel-v4-actions">{introNav}</div>}
          </BabelScroll>
        </div>
        {/* (back: the crossroads, or the boss's antesala) */}
        {isMobile && <div className="screen-actions">{introNav}</div>}
      </>
    );
  }

  // (room, no path yet: the vote is tied, or nobody voted)
  const pathTied = multi && votedPaths.length > 0;
  const myPathVote = myId !== null ? pathVotes[String(myId)] : undefined;
  const action = multi && mustPick && !mine ? (
    <button type="button" className="btn btn--babel" disabled>
      <FitText>
        {myPathVote !== undefined
          ? t("babel.room.votedShort")
          : pathTied
            ? t("babel.path.tie")
            : t("babel.path.pickFirst")}
      </FitText>
    </button>
  ) : mine && (mustPick || mustPlan) ? (
    <button type="button" className="btn btn--babel babel-climb-btn" disabled>
      <FitText>
        {mustPick
          ? pathTied
            ? t("babel.path.tie")
            : t("babel.path.pickFirst")
          : t("babel.plan.pickFirst")}
      </FitText>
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
      <FitText>
        {readyCheck && !everyoneReady
          ? forceArmed
            ? t("babel.ready.forceAgain")
            : t("babel.ready.waiting", { count: readyCount, total: voters.length })
          : isBoss
            ? `★ ${t("babel.ante.startBoss")}`
            : // (phones: short, it has to fit beside the arrow and the
              // players)
              fork && eliteNext === true
              ? `▲ ${t(isMobile ? "babel.ante.startEliteShort" : "babel.ante.startElite", { floor: next, rank })}`
              : `▲ ${t(isMobile ? "babel.ante.startShort" : "babel.ante.start", { floor: next })}`}
      </FitText>
    </button>
  ) : readyCheck ? (
    <button
      type="button"
      className={`btn ${imReady ? "btn--win" : "btn--babel"}`}
      onClick={() => sendBabelAction({ type: "ready", value: !imReady })}
    >
      <FitText>
        {imReady
          ? `✓ ${t("babel.ready.done", { count: readyCount, total: voters.length })}`
          : t("babel.ready.me")}
      </FitText>
    </button>
  ) : (
    <button type="button" className="btn btn--babel" disabled>
      <FitText>{t("babel.room.waitingFor", { name: captainName ?? "" })}</FitText>
    </button>
  );

  const forkPanel = (
    <BabelForkPanel
      floor={next}
      elite={eliteNext}
      onPick={pickPath}
      disabled={!mine}
      votes={forkVotes}
      myVote={myPathVote ?? null}
      onVote={multi ? (elite) => sendBabelAction({ type: "pathVote", elite }) : undefined}
    />
  );

  // Crossroads: a screen of its own, the two ways up and the tower; a tap
  // picks one, the button climbs (no antesala in between)
  if (fork) {
    return (
      <>
        <div className="game__container babel-screen babel-screen--v4 babel-screen--path">
          <BabelPanelActions />
          <BabelTopPurse />
          <h1 className="screen-ribbon screen-ribbon--babel">
            {t("babel.path.screen", { floor: next })}
          </h1>
          <BabelScroll>
            <BabelSideTower floor={floor} passed />
            <div className="babel-path-screen">{forkPanel}</div>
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
          <BabelSideTower floor={floor} passed />
          {/* (no run numbers here: the purse shows lives and coins, and the
              two columns take the height, the next floor and your cards) */}
          {isMobile ? (
            // The next floor, then the tower as tall as the room left, or
            // your cards
            <div className="babel-ante-phone">
              <BabelNextPanel floor={next} />
              <BabelPlanSummary mine={mine} />
              <SegmentedTabs
                tabs={[
                  { key: "tower", label: t("babel.ante.tower") },
                  { key: "cards", label: t("babel.tabs.owned", { n: cardCount }) },
                ]}
                active={tab}
                onChange={setTab}
              />
              {tab === "tower" ? (
                <BabelTower floor={floor} passed />
              ) : (
                <BabelCardsPanel newCardIds={newIds} />
              )}
            </div>
          ) : (
            <div className="babel-v4-panels babel-ante-panels">
              <div className="babel-ante-next">
                <BabelNextPanel floor={next} />
              </div>
              <div className="babel-ante-side">
                <BabelPlanSummary mine={mine} />
                <BabelCardsPanel newCardIds={newIds} />
              </div>
            </div>
          )}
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
