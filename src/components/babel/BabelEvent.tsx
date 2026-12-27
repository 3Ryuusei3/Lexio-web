import { useState } from "react";
import { useTranslation } from "react-i18next";

import { BabelSideTower } from "../../atoms/BabelTower";
import BabelPanel from "../../atoms/BabelPanel";
import BabelGlyph from "../../atoms/BabelGlyph";
import { BabelTileCard, BabelVotes } from "../../atoms/BabelCard";
import BabelPanelActions from "./BabelPanelActions";
import BabelUpgradePick from "./BabelUpgradePick";
import BabelUpgradeModal from "./BabelUpgradeModal";
import useBabelStore from "../../store/useBabelStore";
import useRoomVote from "../../modes/babel/useRoomVote";
import { BabelCardsModal } from "../../atoms/BabelFloorBar";
import useMobileLayout from "../../hooks/useMobileLayout";
import useCaptainName from "../../modes/babel/useCaptainName";
import useCoverSound from "../../modes/babel/useCoverSound";
import {
  EVENT_ALCHEMY_POINTS,
  EVENT_GOLDEN_COINS,
  EVENT_GOLDEN_POINTS,
  EVENT_POOL,
  cancelPick,
  chooseEvent,
  resolvePick,
  type EventOption,
} from "../../modes/babel/controller";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import { BabelNavArrows } from "../../atoms/BabelReview";
import FitText from "../../atoms/FitText";


/** The sign of each reward */
const EVENT_GLYPH: Record<EventOption, string> = {
  bonus: "bonus",
  grace: "evGrace",
  push: "evPush",
  bossWeak: "evBossWeak",
  alchemy: "evAlchemy",
  sacrifice: "evSacrifice",
  golden: "evGolden",
  hotFloor: "evHotFloor",
  discount: "evDiscount",
  tailwind: "tailwind",
  devilDeal: "evDeal",
};

/**
 * Between floors 6 and 7: one reward (alone; in a room, the captain). "Mejora
 * gratis" asks which card next, like the Herrero (an advantage does more, a
 * pact multiplies more).
 */
export default function BabelEvent() {
  const { t } = useTranslation();
  useCoverSound("curtain");
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const cards = useBabelStore((s) => s.cards);
  const pendingPick = useBabelStore((s) => s.pendingPick);
  const multi = useBabelStore((s) => s.multi);
  const captainName = useCaptainName();
  const mine = !multi || canSteer();
  const [selected, setSelected] = useState<EventOption | null>(null);
  const [toUpgrade, setToUpgrade] = useState<string | null>(null);
  // Solo: the hammer's window first, then the next floor
  const [upgrading, setUpgrading] = useState<string | null>(null);
  const picking = pendingPick === "upgrade";
  // Three rewards drawn when the event opened
  const drawn = useBabelStore((s) => s.eventOptions);
  const options: EventOption[] = drawn ?? EVENT_POOL.slice(0, 3);
  // Room: everyone votes a reward, like the cards (the captain and the host
  // too); the most voted is taken, a tie is the host's vote
  const eventVotes = useBabelStore((s) => s.eventVotes);
  const { myVote, countFor, canClose, leading } = useRoomVote(eventVotes, options);
  const [cardsOpen, setCardsOpen] = useState(false);
  const coins = useBabelStore((s) => s.coins);
  const lives = useBabelStore((s) => s.lives);
  const params = {
    floor: floor + 1,
    per: EVENT_ALCHEMY_POINTS,
    coins,
    points: coins * EVENT_ALCHEMY_POINTS,
    lives,
    mult: String(Math.round(lives * 0.3 * 10) / 10).replace(".", ","),
    gc: EVENT_GOLDEN_COINS,
    gp: EVENT_GOLDEN_POINTS,
  };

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
      <BabelNavArrows>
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
          <FitText>
            {toUpgrade
              ? t("babel.event.improve", {
                  card: t(`babel.cards.${toUpgrade}.name`),
                })
              : t("babel.choice.tapOne")}
          </FitText>
        </button>
      </BabelNavArrows>
    </div>
  ) : (
    <div className="babel-v4-actions">
      <BabelNavArrows>
        {!multi ? (
          <button
            type="button"
            className="btn babel-choice__confirm"
            disabled={!selected}
            onClick={() => selected && pick(selected)}
          >
            <FitText>
              {selected
                ? t("babel.event.pick", {
                    reward: t(`babel.event.${selected}.name`, params),
                  })
                : t("babel.event.tapOne")}
            </FitText>
          </button>
        ) : canClose ? (
          // Captain / host: everyone voted (or time's up): the most voted
          <button
            type="button"
            className="btn babel-choice__confirm"
            onClick={() => sendBabelAction({ type: "closeEventVote" })}
          >
            {leading ? t("babel.room.confirmShort") : t("babel.room.closeVote")}
          </button>
        ) : (
          <button type="button" className="btn babel-choice__confirm" disabled>
            <FitText>{myVote ? t("babel.room.votedShort") : t("babel.event.tapOne")}</FitText>
          </button>
        )}
      </BabelNavArrows>
    </div>
  );

  return (
    <>
      <div className="game__container babel-screen babel-screen--v4 babel-screen--event">
        {/* Two curtains open on the event */}
        <span className="babel-event-cover" aria-hidden="true">
          <span />
          <span />
        </span>
        <BabelPanelActions />
        <h1 className="screen-ribbon screen-ribbon--event">
          {t("babel.event.title")}
        </h1>
        <BabelTopPurse />
        <BabelScroll>
          <BabelSideTower floor={floor} passed atStop={floor} />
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
                    symbol={<BabelGlyph id={EVENT_GLYPH[o] ?? o} />}
                    kindLabel={t("babel.event.kind")}
                    name={t(`babel.event.${o}.name`, params)}
                    desc={t(`babel.event.${o}.desc`, params)}
                    selected={multi ? myVote === o : selected === o}
                    onClick={
                      multi
                        ? () => sendBabelAction({ type: "eventVote", option: o })
                        : () => setSelected(o)
                    }
                    votes={
                      multi && countFor(o) > 0 ? (
                        <BabelVotes count={countFor(o)} label={t("babel.room.votes", { count: countFor(o) })} />
                      ) : undefined
                    }
                  />
                ))}
              </div>
            )}
            {!picking && cards.length > 0 && (
              <button
                type="button"
                className="btn btn--sm btn--ghost babel-choice__owned"
                onClick={() => setCardsOpen(true)}
              >
                {t("babel.tabs.owned", { n: cards.length })}
              </button>
            )}
            <small className="babel-screen__hint">
              {picking
                ? !mine && captainName
                  ? t("babel.room.waitingFor", { name: captainName })
                  : t("babel.event.upgradeHint")
                : multi
                  ? t("babel.room.eventVoteHint")
                  : t("babel.event.hint", params)}
            </small>
          </BabelPanel>
          {!isMobile && confirm}
        </BabelScroll>
      </div>
      {isMobile && <div className="screen-actions">{confirm}</div>}
      <BabelCardsModal open={cardsOpen} onClose={() => setCardsOpen(false)} />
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
