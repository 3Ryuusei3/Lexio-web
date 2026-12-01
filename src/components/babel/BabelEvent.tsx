import { useState } from "react";
import { useTranslation } from "react-i18next";

import BabelTower from "../../atoms/BabelTower";
import BabelPanel from "../../atoms/BabelPanel";
import BabelGlyph from "../../atoms/BabelGlyph";
import { BabelTileCard } from "../../atoms/BabelCard";
import BabelPanelActions from "./BabelPanelActions";
import BabelUpgradePick from "./BabelUpgradePick";
import BabelUpgradeModal from "./BabelUpgradeModal";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useCaptainName from "../../modes/babel/useCaptainName";
import {
  EVENT_COINS,
  EVENT_SECONDS,
  cancelPick,
  chooseEvent,
  resolvePick,
  type EventOption,
} from "../../modes/babel/controller";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import { canUpgrade, computeEffects } from "../../modes/babel/cards";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import { BabelBackButton } from "../../atoms/BabelReview";

/**
 * Between floors 6 and 7: one reward (alone; in a room, the captain). "Mejora
 * gratis" asks which card next, like the Herrero (an advantage does more, a
 * pact multiplies more).
 */
export default function BabelEvent() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const cards = useBabelStore((s) => s.cards);
  const pendingPick = useBabelStore((s) => s.pendingPick);
  const multi = useBabelStore((s) => s.multi);
  const captainName = useCaptainName();
  const mine = !multi || canSteer();
  // Room: what each one would take (the captain sees it on the rewards)
  const eventVotes = useBabelStore((s) => s.eventVotes);
  const myId = useGameStore((s) => s.playerId);
  const myEventVote = myId !== null ? eventVotes[String(myId)] : undefined;
  const wantsFor = (o: string) => Object.values(eventVotes).filter((v) => v === o).length;
  const [selected, setSelected] = useState<EventOption | null>(null);
  const [toUpgrade, setToUpgrade] = useState<string | null>(null);
  // Solo: the hammer's window first, then the next floor
  const [upgrading, setUpgrading] = useState<string | null>(null);
  const picking = pendingPick === "upgrade";
  const canImprove = cards.some(canUpgrade);
  const options: EventOption[] = [
    "time",
    "card",
    "coins",
    ...(canImprove ? ["upgrade" as const] : []),
  ];
  const params = { s: EVENT_SECONDS, n: EVENT_COINS, floor: floor + 1 };

  const pick = (o: EventOption) =>
    multi ? sendBabelAction({ type: "event", option: o }) : chooseEvent(o);
  const improve = (cardId: string) => {
    if (multi) sendBabelAction({ type: "pick", cardId });
    else setUpgrading(cardId);
  };
  const back = () => {
    setToUpgrade(null);
    if (multi) sendBabelAction({ type: "cancelPick" });
    else cancelPick();
  };

  const confirm = picking ? (
    <div className="babel-v4-actions babel-event__actions">
      <button
        type="button"
        className="btn btn--ghost"
        disabled={!mine}
        onClick={back}
      >
        ‹ {t("babel.event.back")}
      </button>
      <button
        type="button"
        className="btn btn--babel"
        disabled={!mine || !toUpgrade}
        onClick={() => toUpgrade && improve(toUpgrade)}
      >
        {toUpgrade
          ? t("babel.event.improve", {
              card: t(`babel.cards.${toUpgrade}.name`),
            })
          : t("babel.choice.tapOne")}
      </button>
    </div>
  ) : (
    <div className="babel-v4-actions">
      <BabelBackButton />
      <button
        type="button"
        className="btn babel-choice__confirm"
        disabled={!mine || !selected}
        onClick={() => selected && pick(selected)}
      >
        {selected
          ? t("babel.event.pick", {
              reward: t(`babel.event.${selected}.name`, params),
            })
          : t("babel.event.tapOne")}
      </button>
    </div>
  );

  return (
    <>
      <div className="game__container babel-screen babel-screen--v4 babel-screen--event">
        <BabelPanelActions />
        <h1 className="screen-ribbon screen-ribbon--event">
          {t("babel.event.title")}
        </h1>
        <BabelTopPurse />
        <BabelScroll>
          <BabelTower
            floor={floor}
            passed
            atStop={floor}
            noShop={computeEffects(cards).noShop}
            className="babel-box-tower"
          />
          {!isMobile && (
            <div className="babel-event__head">
              <span>
                {picking
                  ? t("babel.event.upgradeNote")
                  : t("babel.event.stop", params)}
              </span>
            </div>
          )}
          <BabelPanel className="babel-choice-panel">
            <h2 className="babel-screen__title babel-choice__title">
              {picking
                ? t("babel.event.upgradeTitle")
                : t("babel.event.subtitle")}
            </h2>
            {picking ? (
              <BabelUpgradePick
                selected={toUpgrade}
                onPick={mine ? setToUpgrade : undefined}
              />
            ) : (
              <div
                className="babel-choice"
                role="group"
                aria-label={t("babel.event.subtitle")}
              >
                {options.map((o) => (
                  <BabelTileCard
                    key={o}
                    tone="event"
                    variant={isMobile ? "wide" : "tall"}
                    symbol={<BabelGlyph id={o} />}
                    kindLabel={t("babel.event.kind")}
                    name={t(`babel.event.${o}.name`, params)}
                    desc={t(`babel.event.${o}.desc`, params)}
                    selected={mine ? selected === o : myEventVote === o}
                    onClick={
                      mine
                        ? () => setSelected(o)
                        : () =>
                            sendBabelAction({
                              type: "eventVote",
                              option: myEventVote === o ? null : o,
                            })
                    }
                    extra={
                      multi && wantsFor(o) > 0 ? (
                        <span className="babel-card__votes">
                          {t("babel.room.wants", { count: wantsFor(o) })}
                        </span>
                      ) : undefined
                    }
                  />
                ))}
              </div>
            )}
            <small className="babel-screen__hint">
              {!mine && captainName
                ? t("babel.room.eventVoteHint", { name: captainName })
                : picking
                  ? t("babel.event.upgradeHint")
                  : t("babel.event.hint", params)}
            </small>
          </BabelPanel>
          {!isMobile && confirm}
        </BabelScroll>
      </div>
      {isMobile && <div className="screen-actions">{confirm}</div>}
      <BabelUpgradeModal
        cardId={upgrading}
        onClose={() => {
          const id = upgrading;
          setUpgrading(null);
          if (id) resolvePick(id);
        }}
      />
    </>
  );
}
