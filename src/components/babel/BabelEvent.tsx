import { useEffect, useRef, useState } from "react";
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
  EVENT_POOL,
  armTrial,
  cancelPick,
  chooseEvent,
  openTrial,
  startTrial,
  resolvePick,
  roomVoters,
  type EventOption,
} from "../../modes/babel/controller";
import { canSteer, isRoomHost, sendBabelAction } from "../../modes/babel/room";
import { TRIAL_ROUNDS } from "../../modes/babel/trial";
import { BabelTrialIntro, BabelTrialPlay, TrialMedal, useTrialGame } from "./BabelTrial";
import { sfx } from "../../utils/sfx";
import { primeMobileKeyboard } from "../../utils/mobileKeyboard";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import { BabelNavArrows } from "../../atoms/BabelReview";
import FitText from "../../atoms/FitText";
import { EVENT_GLYPH, PLAIN_TIER, eventDescKey, eventPower, eventRewardParams } from "../../modes/babel/eventRewards";

/**
 * Between floors 6 and 7: first a test of five short games (./BabelTrial), whose
 * medal says how good the rewards come; then one of three rewards (alone; in
 * a room, voted). "Mejora
 * gratis" asks which card next, like the Herrero (an advantage does more, a
 * pact multiplies more).
 */
export default function BabelEvent() {
  const { t, i18n } = useTranslation();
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
  // Its game first; then the rewards, as good as its medal
  const trial = useBabelStore((s) => s.eventTrial);
  const tier = useBabelStore((s) => s.eventTier) ?? PLAIN_TIER;
  const inTrial = !!trial && trial.state !== "over";
  const game = useTrialGame(trial);
  // (reloaded while its words were on the way: again; or in the middle of a
  // room's game: the host counts on)
  useEffect(() => {
    if (trial?.state === "loading") void openTrial();
    else if (trial?.state === "play" && multi && isRoomHost()) armTrial();
  }, [trial?.state, multi]);
  // The medal, when the game ends (not on coming back to it)
  const wasPlaying = useRef(false);
  useEffect(() => {
    if (trial?.state === "play") wasPlaying.current = true;
    else if (trial?.state === "over" && wasPlaying.current) {
      wasPlaying.current = false;
      sfx(tier === 3 ? "win" : tier === 2 ? "goal" : "reveal");
    }
  }, [trial?.state, tier]);
  const params = {
    ...eventRewardParams({ floor: floor + 1, tier }, i18n.language),
    coins,
    points: coins * eventPower("alchemy", tier),
    lives,
    mult: String(Math.round(lives * 0.3 * 10) / 10).replace(".", ","),
  };

  // (Piso dorado starts at once, with no antesala: this tap opens the
  // keyboard for it on phones)
  const pick = (o: EventOption) => {
    if (o === "bonus") primeMobileKeyboard();
    chooseEvent(o);
  };
  const closeVote = () => {
    if (leading === "bonus") primeMobileKeyboard();
    sendBabelAction({ type: "closeEventVote" });
  };
  const improve = (cardId: string) => {
    if (multi) sendBabelAction({ type: "pick", cardId });
    else setUpgrading(cardId);
  };
  const back = () => {
    setToUpgrade(null);
    if (multi) sendBabelAction({ type: "cancelPick" });
    else cancelPick();
  };

  const start = () => (multi ? sendBabelAction({ type: "trialStart" }) : startTrial());
  // Its game: ¡A JUGAR! after the rules, and CONTINUAR once the result has
  // been seen (a room: the captain or the host, for everyone)
  const waitingName = captainName
    ? t("babel.room.waitingFor", { name: captainName })
    : t("babel.room.waitingHost");
  const together = multi && trial?.at !== undefined;
  const allVoters = roomVoters();
  const readyCount = allVoters.filter((p) => trial?.ready?.[String(p.id)]).length;
  const trialButton = ((): { text: string; press?: () => void; start?: boolean } | null => {
    switch (game.stage) {
      case "rules":
        // (a room: it starts for everyone at once, when all are ready)
        if (game.together && game.ready)
          return { text: t("babel.trial.readyCount", { n: Math.max(1, readyCount), total: allVoters.length }) };
        return { text: t(game.together ? "babel.trial.ready" : "babel.trial.go"), press: game.go, start: true };
      case "result":
        return together && !mine
          ? { text: waitingName }
          : { text: t(`babel.trial.${game.at + 1 < TRIAL_ROUNDS ? "next" : "rewards"}`), press: game.next };
      case "wait":
      case "watch":
      case "done":
        // (all of them at once: its time ends at once too, nobody to cut off)
        if (game.together)
          return {
            text:
              game.stage === "watch" && !trial?.startsAt
                ? t("babel.trial.readyCount", { n: readyCount, total: allVoters.length })
                : t("babel.trial.waitAll"),
          };
        return mine && (together || Object.keys(trial?.hits ?? {}).length > 0)
          ? { text: t("babel.trial.close"), press: () => sendBabelAction({ type: "trialClose" }) }
          : { text: t("babel.trial.waitAll") };
      default:
        return null;
    }
  })();
  const confirm = inTrial ? (
    trial.state === "play" ? (
      trialButton && (
        <div className="babel-v4-actions">
          <button
            // (one each: a press can't fall on the next one)
            key={`${game.at}-${game.stage}`}
            type="button"
            className={`btn babel-choice__confirm ${trialButton.start ? "babel-trial__start" : ""}`}
            disabled={!trialButton.press}
            onClick={trialButton.press}
            autoFocus={!isMobile && game.stage === "result"}
          >
            <FitText>{trialButton.text}</FitText>
          </button>
        </div>
      )
    ) : (
      <div className="babel-v4-actions">
        <BabelNavArrows>
          <button
            type="button"
            className="btn babel-choice__confirm babel-trial__start"
            disabled={!mine || trial.state !== "intro"}
            onClick={start}
          >
            <FitText>
              {mine ? t("babel.trial.start") : waitingName}
            </FitText>
          </button>
        </BabelNavArrows>
      </div>
    )
  ) : picking ? (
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
            onClick={closeVote}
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
            {inTrial &&
              (trial.state === "play" ? (
                <BabelTrialPlay trial={trial} game={game} />
              ) : (
                <BabelTrialIntro trial={trial} />
              ))}
            {!inTrial && trial && !picking && (
              <TrialMedal tier={tier}>
                <b>{t(`babel.trial.won.${tier}`)}</b>
                <small>{t(multi ? "babel.trial.groupScore" : "babel.trial.score", { n: trial.total, total: TRIAL_ROUNDS })}</small>
              </TrialMedal>
            )}
            {!inTrial && <h2 className="babel-screen__title babel-choice__title">
              {picking
                ? t("babel.event.upgradeTitle")
                : t("babel.event.subtitle")}
            </h2>}
            {inTrial ? null : picking ? (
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
                    desc={t(eventDescKey(o, tier), params)}
                    className={trial ? `is-medal-${tier}` : ""}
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
            {!inTrial && !picking && cards.length > 0 && (
              <button
                type="button"
                className="btn btn--sm btn--ghost babel-choice__owned"
                onClick={() => setCardsOpen(true)}
              >
                {t("babel.tabs.owned", { n: cards.length })}
              </button>
            )}
            {!inTrial && <small className="babel-screen__hint">
              {picking
                ? !mine && captainName
                  ? t("babel.room.waitingFor", { name: captainName })
                  : t("babel.event.upgradeHint")
                : multi
                  ? t("babel.room.eventVoteHint")
                  : t("babel.event.hint", params)}
            </small>}
          </BabelPanel>
          {!isMobile && confirm}
        </BabelScroll>
      </div>
      {isMobile && confirm && <div className="screen-actions">{confirm}</div>}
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
