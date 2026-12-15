import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import BabelTower from "../../atoms/BabelTower";
import BabelPanel from "../../atoms/BabelPanel";
import BabelPanelActions from "./BabelPanelActions";
import useBabelSound from "../../modes/babel/useBabelSound";
import levelPassedSound from "../../assets/sounds/win.mp3";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import {
  canRerollChoice,
  chooseCard,
  pendingPower,
  rerollChoice,
  roomVoters,
} from "../../modes/babel/controller";
import { CARD_BY_ID, computeEffects } from "../../modes/babel/cards";
import BabelScissorsModal, { asksScissors } from "./BabelScissorsModal";
import { flyHeart } from "../../atoms/babelHeart";
import { BabelReviewActions, BabelNavArrows } from "../../atoms/BabelReview";
import { canSteer, isRoomHost, sendBabelAction } from "../../modes/babel/room";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";

/** Right after a floor: pick one of four cards (the summary comes next) */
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
  const cards = useBabelStore((s) => s.cards);
  const result = useBabelStore((s) => s.results[s.results.length - 1]);
  const echoPending = useBabelStore((s) => s.echoPending);
  const scissorsPending = useBabelStore((s) => s.scissorsPending);
  // Comodín: two cards from this choice (the second one comes after)
  const wildcardPending = useBabelStore((s) => s.wildcardPending);
  const blessPending = useBabelStore((s) => s.blessPending);
  // Amuleto: the four cards can be drawn again once (alone, or the captain
  // / host of a room)
  useBabelStore((s) => s.choiceRerolled);
  useBabelStore((s) => s.amuletPending);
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
  useBabelSound(levelPassedSound);
  // Room: everyone votes (15 s); a tap is a vote (it can be changed)
  const votes = useBabelStore((s) => s.votes);
  const voteEndsAt = useBabelStore((s) => s.voteEndsAt);
  const myId = useGameStore((s) => s.playerId);
  const myVote = myId !== null ? votes[String(myId)] : undefined;
  const [now, setNow] = useState(Date.now());
  // Only the moment the vote can be closed matters: one timer, not a tick
  useEffect(() => {
    if (!multi) return;
    setNow(Date.now());
    const wait = voteEndsAt - Date.now();
    if (wait <= 0) return;
    const id = setTimeout(() => setNow(Date.now()), wait + 20);
    return () => clearTimeout(id);
  }, [multi, voteEndsAt]);
  // No countdown: it closes when everyone voted; after a while the captain
  // (or the host) can close it with the votes there are
  // (who's in the room: read here so the count follows it)
  useRoomRealtimeStore((s) => s.players);
  useRoomRealtimeStore((s) => s.online);
  const voters = multi ? roomVoters() : [];
  const everyoneVoted =
    voters.length > 0 && voters.every((p) => votes[String(p.id)]);
  const canClose = multi && canSteer() && (everyoneVoted || now >= voteEndsAt);
  const countFor = (id: string) =>
    Object.values(votes).filter((v) => v === id).length;
  // The card that wins now (most votes; the host's vote breaks a tie)
  const leading = (() => {
    const ids = choice ?? [];
    const best = Math.max(0, ...ids.map((id) => countFor(id)));
    if (best === 0) return null;
    const tied = ids.filter((id) => countFor(id) === best);
    return myVote && tied.includes(myVote) && isRoomHost() ? myVote : tied.length === 1 ? tied[0] : null;
  })();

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

  const cardsRow = (
    <div
      // (phones: the four cards in two rows of two; relics, one under another)
      className={`babel-choice ${isMobile && !relics ? "babel-choice--grid" : ""}`}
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
          variant={isMobile && relics ? "wide" : "tall"}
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
                : relics
                  ? t("babel.relics.title")
                  : multi
                    ? t("babel.room.voteTitle")
                    : t("babel.choice.subtitle")}
            </h2>
            {!review &&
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
                    scissorsPending && t("babel.power.scissorsPending"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            {cardsRow}
            {canReroll && (
              <button
                type="button"
                className="btn btn--sm btn--ghost babel-choice__reroll"
                onClick={() => {
                  setSelected(null);
                  if (multi) sendBabelAction({ type: "rerollChoice" });
                  else rerollChoice();
                }}
              >
                {t("babel.choice.reroll")}
              </button>
            )}
            {!review && (
              <small className="babel-screen__hint">
                {relics
                  ? t("babel.relics.hint")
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
