/**
 * BABEL's welcome, before floor 1's countdown: what BABEL is, who
 * is on the way (two minions and the boss) and floor 1 in one row, then EMPEZAR PISO 1. Solo it
 * comes from startBabelRun (GameLoading shows it); in a room the host puts
 * it up from the waiting room for everyone and starts from it (the phones
 * wait).
 */
import { useTranslation } from "react-i18next";

import BabelPanelActions from "./BabelPanelActions";
import BabelScroll from "../../atoms/BabelScroll";
import BabelSky from "../../atoms/BabelSky";
import BabelTower, { BabelSideTower } from "../../atoms/BabelTower";
import { BossTile } from "../../atoms/BossIcon";
import { minionOf } from "../../modes/babel/bosses";
import { BOSS_FLOOR, ELITE_FLOORS } from "../../modes/babel/floors";
import useBabelStore from "../../store/useBabelStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import { useNextCells } from "./BabelPanels";
import { ModeWelcome, WelcomeCards, WelcomeFacts, WelcomeActions, WelcomeSection } from "../ModeWelcome";

export default function BabelWelcome({
  onStart,
  waiting = false,
}: {
  onStart: () => void;
  /** A room's phone: the host starts */
  waiting?: boolean;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const bossId = useBabelStore((s) => s.bossId);
  const minions = useBabelStore((s) => s.minions);
  const { cells } = useNextCells(1, false);
  // (floor 1 has no challenges: no "0" tile)
  const facts = cells.filter((c) => !(c.key === "challenges" && c.value === "0"));
  // Who is on the way: the two minions (their doors can be passed by) and,
  // at the top, the boss
  const foes = [
    ...ELITE_FLOORS.map((floor, tier) => {
      const id = minionOf(bossId, minions, tier);
      return {
        key: `elite${floor}`,
        // (yellow, orange, pink: harder and harder)
        tone: tier === 0 ? ("first" as const) : ("elite" as const),
        tile: id && <BossTile bossId={id} level={tier} />,
        note: t("babel.intro.elite", { floor, rank: t(`babel.rank.${tier}`) }),
        name: t(`babel.elite.names.${id}.p${tier + 1}`),
        desc: t(`babel.elite.powers.${id}.p${tier + 1}`),
      };
    }),
    {
      key: "boss",
      tone: "bad" as const,
      tile: bossId && <BossTile bossId={bossId} level={2} />,
      note: t("babel.welcome.final", { floor: BOSS_FLOOR }),
      name: t(`babel.bosses.${bossId}.name`),
      desc: t(`babel.bosses.${bossId}.desc`),
    },
  ];
  const button = waiting ? (
    <div className="score__container--box dark arcade-waiting">
      <p className="txt-center">{t("game.waitingForHost")}</p>
    </div>
  ) : (
    <button type="button" className="btn btn--babel babel-climb-btn" onClick={onStart} autoFocus>
      ▲ {t("babel.ante.start", { floor: 1 })}
    </button>
  );
  const action = <WelcomeActions>{button}</WelcomeActions>;
  return (
    <>
      <div className="game__container babel-screen babel-screen--v4 babel-screen--welcome mode-welcome-screen">
        {/* The tower to climb, under its boss's sky: on desktop at the side,
            as on every screen between floors; phones, its top over the box */}
        {isMobile && (
          <div className="babel-top-tower">
            <BabelSky />
            <BabelTower floor={1} rising />
          </div>
        )}
        <BabelPanelActions />
        <h1 className="screen-ribbon screen-ribbon--babel">{t("babel.floorOf", { floor: 1 })}</h1>
        <BabelScroll>
          <BabelSideTower floor={1} />
          <ModeWelcome mode="babel" title={t("babel.welcome.title")} sub={t("babel.welcome.sub")}>
            {bossId && (
              <WelcomeSection label={t("babel.welcome.tower")} className="is-foes">
                <WelcomeCards cards={foes} />
              </WelcomeSection>
            )}
            <WelcomeSection label={t("babel.welcome.floor")} className="is-level">
              <WelcomeFacts facts={facts} />
            </WelcomeSection>
          </ModeWelcome>
          {!isMobile && <div className="babel-v4-actions">{action}</div>}
        </BabelScroll>
      </div>
      {isMobile && <div className="screen-actions">{action}</div>}
    </>
  );
}
