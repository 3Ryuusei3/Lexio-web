import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import BabelTower from "../../atoms/BabelTower";
import BabelPanel from "../../atoms/BabelPanel";
import BabelPanelActions from "./BabelPanelActions";
import useBabelSound from "../../modes/babel/useBabelSound";
import levelPassedSound from "../../assets/win.mp3";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import { chooseCard, pendingPower } from "../../modes/babel/controller";
import { CARD_BY_ID, computeEffects } from "../../modes/babel/cards";
import BabelScissorsModal, { asksScissors } from "./BabelScissorsModal";
import { flyHeart } from "../../atoms/babelHeart";
import { BabelBackButton, BabelReviewActions } from "../../atoms/BabelReview";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";

/** Right after a floor: pick one of three cards (the summary comes next) */
export default function BabelChoice({ review = false }: { review?: boolean }) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const liveChoice = useBabelStore((s) => s.choice);
  // Looked at again later: the cards that were offered, the taken ones lit
  const lastChoice = useBabelStore((s) => s.lastChoice);
  const lastPicked = useBabelStore((s) => s.lastPicked);
  const choice = review ? lastChoice : liveChoice;
  const cards = useBabelStore((s) => s.cards);
  const result = useBabelStore((s) => s.results[s.results.length - 1]);
  const echoPending = useBabelStore((s) => s.echoPending);
  const scissorsPending = useBabelStore((s) => s.scissorsPending);
  // Comodín: two cards from this choice (the second one comes after)
  const wildcardPending = useBabelStore((s) => s.wildcardPending);
  const secondPick = useBabelStore((s) => s.picked !== null);
  const [selected, setSelected] = useState<string | null>(null);
  // Tijeras waiting and a pact chosen: its window asks first
  const [scissorsFor, setScissorsFor] = useState<string | null>(null);
  useBabelSound(levelPassedSound);
  // Room: everyone votes (15 s); a tap is a vote (it can be changed)
  const multi = useBabelStore((s) => s.multi);
  const votes = useBabelStore((s) => s.votes);
  const voteEndsAt = useBabelStore((s) => s.voteEndsAt);
  const myId = useGameStore((s) => s.playerId);
  const myVote = myId !== null ? votes[String(myId)] : undefined;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!multi) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [multi]);
  // No countdown: it closes when everyone voted; after a while the captain
  // (or the host) can close it with the votes there are
  const canClose = multi && now >= voteEndsAt && canSteer();
  const voteCount = Object.keys(votes).length;
  const countFor = (id: string) =>
    Object.values(votes).filter((v) => v === id).length;

  // Alone: the card is taken. Room: the vote goes
  const [busy, setBusy] = useState(false);
  const take = (id: string) => {
    if (multi) {
      sendBabelAction({ type: "vote", cardId: id });
      setSelected(null);
    } else if (CARD_BY_ID[id]?.instant === "extraLife") {
      // Segunda vida: the heart flies to your lives, then the screen goes on
      if (busy) return;
      setBusy(true);
      flyHeart(() => chooseCard(id));
    } else chooseCard(id);
  };
  // Pacts Tijeras can't cut, advantages Eco can't double: said on the card
  const noPowerBadge = (id: string) => {
    const c = CARD_BY_ID[id];
    if (!c || c.instant || c.scalable) return undefined;
    if (scissorsPending && c.kind === "pact") return t("babel.power.noCut");
    if (echoPending && c.kind === "advantage") return t("babel.power.noDouble");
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
        if (asksScissors(selected)) setScissorsFor(selected);
        else take(selected);
      }}
    >
      {selected
        ? t("babel.choice.pick", { card: name(selected) })
        : t("babel.choice.tapOne")}
    </button>
  ) : selected && selected !== myVote ? (
    <button
      type="button"
      className="btn babel-choice__confirm"
      onClick={() => {
        if (asksScissors(selected)) setScissorsFor(selected);
        else take(selected);
      }}
    >
      {t("babel.room.voteFor", { card: name(selected) })}
    </button>
  ) : (
    <button type="button" className="btn babel-choice__confirm" disabled>
      {myVote
        ? t("babel.room.votedFor", { card: name(myVote) })
        : t("babel.choice.tapOne")}
    </button>
  );

  const cardsRow = (
    <div
      className="babel-choice"
      role="group"
      aria-label={t("babel.choice.subtitle")}
    >
      {(choice ?? []).map((id) => (
        <BabelCard
          key={id}
          cardId={id}
          power={
            review
              ? (cards.find((c) => c.id === id)?.power ?? 1)
              : pendingPower(id)
          }
          badge={
            review
              ? lastPicked.includes(id)
                ? t("babel.review.picked")
                : undefined
              : noPowerBadge(id)
          }
          variant={isMobile ? "wide" : "tall"}
          selected={
            review
              ? lastPicked.includes(id)
              : multi
                ? (selected ?? myVote) === id
                : selected === id
          }
          className={review && !lastPicked.includes(id) ? "is-dim" : undefined}
          onClick={review ? undefined : () => setSelected(id)}
          extra={
            !review && multi && countFor(id) > 0 ? (
              <span className="babel-card__votes">
                {t("babel.room.votes", { count: countFor(id) })}
              </span>
            ) : undefined
          }
        />
      ))}
    </div>
  );

  const tower = (
    <BabelTower
      floor={floor}
      passed
      noShop={computeEffects(cards).noShop}
      className="babel-box-tower"
    />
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
                : multi
                  ? t("babel.room.voteTitle")
                  : t("babel.choice.subtitle")}
            </h2>
            {!review &&
              (echoPending ||
                scissorsPending ||
                wildcardPending ||
                secondPick) && (
                <p className="babel-choice__pending">
                  {[
                    wildcardPending && t("babel.power.wildcardPending"),
                    secondPick && t("babel.power.wildcardSecond"),
                    echoPending && t("babel.power.echoPending"),
                    scissorsPending && t("babel.power.scissorsPending"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            {cardsRow}
            {!review && (
              <small className="babel-screen__hint">
                {multi ? t("babel.room.voteHint") : t("babel.choice.hint")}
              </small>
            )}
          </BabelPanel>
          {multi && !review && (
            <div className="babel-v4-actions babel-vote-actions">
              {!isMobile && <BabelBackButton />}
              {!isMobile && confirm}
              {canClose ? (
                <button
                  type="button"
                  className="btn babel-choice__confirm"
                  onClick={() => sendBabelAction({ type: "closeVote" })}
                >
                  {t("babel.room.closeVote")}
                </button>
              ) : (
                <span className="babel-vote-status" role="status">
                  {t("babel.room.votesSoFar", { count: voteCount })}
                </span>
              )}
            </div>
          )}
          {!isMobile && (review || !multi) && (
            <div className="babel-v4-actions">
              {review ? (
                <BabelReviewActions view="choice" />
              ) : (
                <>
                  <BabelBackButton />
                  {confirm}
                </>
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
            <>
              <BabelBackButton />
              {confirm}
            </>
          )}
        </div>
      )}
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
