/**
 * BABEL's welcome, before floor 1's countdown: what BABEL is, the boss
 * waiting on floor 10 and floor 1 in one row, then EMPEZAR PISO 1. Solo it
 * comes from startBabelRun (GameLoading shows it); in a room the host puts
 * it up from the waiting room for everyone and starts from it (the phones
 * wait).
 */
import { useTranslation } from "react-i18next";

import BabelPanelActions from "./BabelPanelActions";
import BabelScroll from "../../atoms/BabelScroll";
import { BossTile } from "../../atoms/BossIcon";
import { BOSS_FLOOR } from "../../modes/babel/floors";
import useBabelStore from "../../store/useBabelStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import { useNextCells } from "./BabelPanels";
import { ModeWelcome, WelcomeCards, WelcomeFacts, WelcomeActions, WelcomePair, WelcomeSection } from "../ModeWelcome";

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
  const { cells } = useNextCells(1, false, true);
  // (floor 1 has no challenges: no "0" tile)
  const facts = cells.filter((c) => !(c.key === "challenges" && c.value === "0"));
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
  // (desktop: in a box of their own, beside the welcome)
  const sections = (
    <>
            {bossId && (
              <WelcomeSection label={t("babel.welcome.boss", { floor: BOSS_FLOOR })}>
                <WelcomeCards
                  cards={[
                    {
                      key: bossId,
                      tone: "bad",
                      tile: <BossTile bossId={bossId} level={2} />,
                      name: t(`babel.bosses.${bossId}.name`),
                      desc: t(`babel.bosses.${bossId}.desc`),
                    },
                  ]}
                />
              </WelcomeSection>
            )}
            <WelcomeSection label={t("babel.welcome.floor")}>
              <WelcomeFacts facts={facts} />
            </WelcomeSection>
    </>
  );
  return (
    <WelcomePair mode="babel" side={sections}>
      <div className="game__container babel-screen babel-screen--v4 mode-welcome-screen">
        <BabelPanelActions />
        <h1 className="screen-ribbon screen-ribbon--babel">{t("babel.floorOf", { floor: 1 })}</h1>
        <BabelScroll>
          <ModeWelcome mode="babel" title={t("babel.welcome.title")} sub={t("babel.welcome.sub")}>
            {isMobile && sections}
          </ModeWelcome>
          {!isMobile && <div className="babel-v4-actions">{action}</div>}
        </BabelScroll>
      </div>
      {isMobile && <div className="screen-actions">{action}</div>}
    </WelcomePair>
  );
}
