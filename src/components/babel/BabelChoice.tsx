import { useState } from "react";
import { useTranslation } from "react-i18next";

import BabelCard, { BabelVotes } from "../../atoms/BabelCard";
import { BabelSideTower } from "../../atoms/BabelTower";
import BabelPanel from "../../atoms/BabelPanel";
import BabelPanelActions from "./BabelPanelActions";
import useBabelSound from "../../modes/babel/useBabelSound";
import levelPassedSound from "../../assets/sounds/win.mp3";
import { useCardCount } from "../../modes/babel/useEventRewards";
import useBabelStore from "../../store/useBabelStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import {
  canRerollChoice,
  choiceOptions,
  chooseCard,
  pendingPower,
  rerollChoice,
  skipChoice,
} from "../../modes/babel/controller";
import { CARD_BY_ID, SKIP_CARD } from "../../modes/babel/cards";
import BabelScissorsModal, { asksScissors } from "./BabelScissorsModal";
import { useUpgradeText } from "./BabelUpgradePick";
import { flyHeart } from "../../atoms/babelHeart";
import { BabelReviewActions, BabelNavArrows } from "../../atoms/BabelReview";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import useRoomVote from "../../modes/babel/useRoomVote";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import FitText from "../../atoms/FitText";
import { BabelCardsModal } from "../../atoms/BabelFloorBar";

/** After a floor's summary: pick one of three cards, or none. After the
 *  normal floor of a crossroads, first which of yours is improved */
export default function BabelChoice({ review = false }: { review?: boolean }) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const liveChoice = useBabelStore((s) => s.choice);
  // Looked at again later: the cards that were offered, the taken ones lit
  const lastChoice = useBabelStore((s) => s.lastChoice);
  const lastPicked = useBabelStore((s) => s.lastPicked);
  const choice = review ? lastChoice : liveChoice;
  // After an elite floor: relics first
  const relics = !review && !!choice?.length && CARD_BY_ID[choice[0]]?.kind === "relic";
  // After the normal one: which of your cards is improved, first
  const forging = useBabelStore((s) => s.forging) && !review;
  const upgradeText = useUpgradeText();
  const cards = useBabelStore((s) => s.cards);
  const cardCount = useCardCount();
  const result = useBabelStore((s) => s.results[s.results.length - 1]);
  const echoPending = useBabelStore((s) => s.echoPending);
  const scissorsPending = useBabelStore((s) => s.scissorsPending);
  // Comodín: two cards from this choice (the second one comes after)
  const wildcardPending = useBabelStore((s) => s.wildcardPending);
  const blessPending = useBabelStore((s) => s.blessPending);
  // Amuleto: the cards can be drawn again once (alone, or the captain
  // / host of a room)
  useBabelStore((s) => s.choiceRerolled);
  useBabelStore((s) => s.amuletPending);
  const storeSkip = useBabelStore((s) => s.canSkip);
  const canSkip = !review && storeSkip;
  const secondPick = useBabelStore((s) => s.picked !== null);
  const multi = useBabelStore((s) => s.multi);
  const canReroll = !review && canRerollChoice() && (!multi || canSteer());
  // The card tapped, for this very choice: a new choice (another floor, the
  // second pick of Comodín, back from Forja) starts with none (the button
  // said «ELEGIR FORJA» from the choice before)
  const choiceKey = `${(choice ?? []).join()}|${secondPick}|${result?.floor ?? ""}`;
  const [sel, setSel] = useState<{ key: string; id: string } | null>(null);
  const selected = sel?.key === choiceKey ? sel.id : null;
  const setSelected = (id: string | null) => setSel(id ? { key: choiceKey, id } : null);
  // Tijeras waiting and a pact chosen: its window asks first
  const [scissorsFor, setScissorsFor] = useState<string | null>(null);
  const [cardsOpen, setCardsOpen] = useState(false);
  useBabelSound(levelPassedSound);
  // Room: everyone votes; a tap is a vote (it can be changed). No
  // countdown: it closes when everyone voted; after a while the captain (or
  // the host) can close it with the votes there are
  const votes = useBabelStore((s) => s.votes);
  const { myVote, countFor, canClose, leading } = useRoomVote(
    votes,
    choiceOptions({ choice, canSkip }),
  );

  // Alone: the card is taken. Room: the vote goes
  const [busy, setBusy] = useState(false);
  const take = (id: string) => {
    if (multi) {
      sendBabelAction({ type: "vote", cardId: id });
      setSelected(null);
    } else if (CARD_BY_ID[id]?.instant === "extraLife" && !forging) {
      // Segunda vida: the heart flies to your lives, then the screen goes on
      if (busy) return;
      setBusy(true);
      flyHeart(() => chooseCard(id));
    } else chooseCard(id);
  };
  // (none in play since December 2026: a card Tijeras can't cut or Eco can't
  // double says so)
  const cardNote = (id: string) => {
    const c = CARD_BY_ID[id];
    if (!c || c.instant || c.scalable || forging) return undefined;
    if (scissorsPending && c.kind === "pact") return t("babel.power.noCut");
    if (echoPending && c.kind !== "pact") return t("babel.power.noDouble");
    return undefined;
  };

  // A tap chooses; the button confirms (alone: the card; room: the vote)
  const name = (id: string) => t(`babel.cards.${id}.name`);
  const confirm = !multi ? (
    <button
      type="button"
      className="btn babel-choice__confirm"
      disabled={!selected}
      onClick={() => {
        if (!selected) return;
        if (selected === SKIP_CARD) return skipChoice();
        if (!forging && asksScissors(selected)) setScissorsFor(selected);
        else take(selected);
      }}
    >
      <FitText>
        {selected === SKIP_CARD
          ? t("babel.choice.skipPick")
          : selected
            ? t(forging ? "babel.event.improve" : "babel.choice.pick", { card: name(selected) })
            : t("babel.choice.tapOne")}
      </FitText>
    </button>
  ) : canClose ? (
    // Captain / host: everyone voted (or time's up): confirms the choice
    <button
      type="button"
      className="btn babel-choice__confirm"
      onClick={() => sendBabelAction({ type: "closeVote" })}
    >
      {/* (short: the most voted card is marked on the table) */}
      {leading ? t("babel.room.confirmShort") : t("babel.room.closeVote")}
    </button>
  ) : (
    // (short: the votes are on the cards)
    <button type="button" className="btn babel-choice__confirm" disabled>
      {myVote ? t("babel.room.votedShort") : t("babel.room.voteShort")}
    </button>
  );

  const many = forging ? (choice ?? []).length : 0;
  const cardsRow = (
    <div
      // (phones: one under another, as wide as the screen)
      // (improving, with many: only what each one becomes, to fit the window)
      className={`babel-choice ${forging ? `babel-choice--forge ${many > 4 ? "is-many" : ""} ${many > 8 ? "is-crowded" : ""}` : ""}`}
      style={
        many > 4
          ? ({
              "--cols": many > 8 ? 5 : many > 6 ? 4 : 3,
              "--card": many > 8 ? "11.25rem" : "14rem",
            } as React.CSSProperties)
          : undefined
      }
      role="group"
      aria-label={t(forging ? "babel.forge.title" : "babel.choice.subtitle")}
    >
      {(choice ?? []).map((id) => (
        <BabelCard
          key={id}
          cardId={id}
          power={
            review || forging
              ? (cards.find((c) => c.id === id)?.power ?? 1)
              : pendingPower(id)
          }
          badge={
            review
              ? lastPicked.includes(id)
                ? t("babel.review.picked")
                : undefined
              : cardNote(id)
          }
          variant={isMobile || many > 4 ? "wide" : "tall"}
          selected={
            review
              ? lastPicked.includes(id)
              : multi
                ? myVote === id
                : selected === id
          }
          className={review && !lastPicked.includes(id) ? "is-dim" : undefined}
          onClick={
            review
              ? undefined
              : multi
                ? () => sendBabelAction({ type: "vote", cardId: id })
                : () => setSelected(id)
          }
          // (what it becomes, before choosing)
          footer={
            forging ? (
              <span className="babel-upgrade-preview">
                <small>{t("babel.upgrade.becomes")}</small>
                {upgradeText(id).after}
              </span>
            ) : undefined
          }
          votes={
            !review && multi && countFor(id) > 0 ? (
              <BabelVotes count={countFor(id)} label={t("babel.room.votes", { count: countFor(id) })} />
            ) : undefined
          }
        />
      ))}
    </div>
  );

  const tower = (
    <BabelSideTower floor={floor} passed />
  );

  return (
    <>
      <div className="game__container babel-screen babel-screen--v4 babel-screen--choice">
        <BabelPanelActions />
        <BabelTopPurse />
        <h1 className="screen-ribbon screen-ribbon--green">
          {result?.perfect
            ? t("babel.choice.perfect", { floor })
            : t("babel.choice.title", { floor })}
        </h1>
        <BabelScroll>
          {tower}

          <BabelPanel className="babel-choice-panel">
            {/* The title inside the box, over the cards */}
            <h2 className="babel-screen__title babel-choice__title">
              {review
                ? t("babel.review.choiceTitle", { floor })
                : relics
                  ? t("babel.relics.title")
                  : forging
                  ? t("babel.forge.title")
                  : multi
                    ? t("babel.room.voteTitle")
                    : t("babel.choice.subtitle")}
            </h2>
            {!review &&
              !forging &&
              (echoPending ||
                scissorsPending ||
                wildcardPending ||
                blessPending ||
                secondPick) && (
                <p className="babel-choice__pending">
                  {[
                    wildcardPending && t("babel.power.wildcardPending"),
                    blessPending && t("babel.power.blessPending"),
                    secondPick && t("babel.power.wildcardSecond"),
                    echoPending && t("babel.power.echoPending"),
                    // (Eco sets both: it says its own)
                    scissorsPending && !echoPending && t("babel.power.scissorsPending"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            {cardsRow}
            {!review && (canSkip || canReroll || cardCount > 0) && (
              <div className="babel-choice__tools">
                {canSkip && (
                  <button
                    type="button"
                    className={`babel-skip ${(multi ? myVote : selected) === SKIP_CARD ? "is-selected" : ""}`}
                    aria-pressed={(multi ? myVote : selected) === SKIP_CARD}
                    onClick={() =>
                      multi
                        ? sendBabelAction({ type: "vote", cardId: SKIP_CARD })
                        : setSelected(SKIP_CARD)
                    }
                  >
                    {t("babel.choice.skip")}
                    {multi && countFor(SKIP_CARD) > 0 && (
                      <BabelVotes
                        count={countFor(SKIP_CARD)}
                        label={t("babel.room.votes", { count: countFor(SKIP_CARD) })}
                      />
                    )}
                  </button>
                )}
                {canReroll && (
                  <button
                    type="button"
                    className="btn btn--sm btn--ghost"
                    onClick={() => {
                      setSelected(null);
                      if (multi) sendBabelAction({ type: "rerollChoice" });
                      else rerollChoice();
                    }}
                  >
                    {t("babel.choice.reroll")}
                  </button>
                )}
                {/* Your cards, without going back to the summary */}
                {cardCount > 0 && (
                  <button
                    type="button"
                    className="btn btn--sm btn--ghost"
                    onClick={() => setCardsOpen(true)}
                  >
                    {t("babel.tabs.owned", { n: cardCount })}
                  </button>
                )}
              </div>
            )}
            {/* (what the kinds are: only the first times) */}
            {!review && (relics || forging || multi || floor <= 2) && (
              <small className="babel-screen__hint">
                {relics
                  ? t("babel.relics.hint")
                  : forging
                  ? t("babel.forge.hint")
                  : multi
                    ? t("babel.room.voteHint")
                    : t("babel.choice.hint")}
              </small>
            )}
          </BabelPanel>
          {multi && !review && !isMobile && (
            <div className="babel-v4-actions babel-vote-actions">
              <BabelNavArrows>{confirm}</BabelNavArrows>
            </div>
          )}
          {!isMobile && (review || !multi) && (
            <div className="babel-v4-actions">
              {review ? (
                <BabelReviewActions view="choice" />
              ) : (
                <BabelNavArrows>{confirm}</BabelNavArrows>
              )}
            </div>
          )}
        </BabelScroll>
      </div>
      {isMobile && (
        <div className="screen-actions">
          {review ? (
            <BabelReviewActions view="choice" />
          ) : (
            <BabelNavArrows>{confirm}</BabelNavArrows>
          )}
        </div>
      )}
      <BabelCardsModal open={cardsOpen} onClose={() => setCardsOpen(false)} />
      <BabelScissorsModal
        cardId={scissorsFor}
        onClose={() => setScissorsFor(null)}
        onAccept={() => {
          const id = scissorsFor;
          setScissorsFor(null);
          if (id) take(id);
        }}
      />
    </>
  );
}
