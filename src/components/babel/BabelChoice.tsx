import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import BabelTower from "../../atoms/BabelTower";
import BabelPanel from "../../atoms/BabelPanel";
import BabelPanelActions from "./BabelPanelActions";
import useBabelSound from "../../modes/babel/useBabelSound";
import levelPassedSound from "../../assets/win.mp3";
import DifficultyTag from "../../atoms/DifficultyTag";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import { chooseCard, pendingPower } from "../../modes/babel/controller";
import { computeEffects } from "../../modes/babel/cards";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import BabelScroll from "../../atoms/BabelScroll";

/** Right after a floor: pick one of three cards (the summary comes next) */
export default function BabelChoice() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const choice = useBabelStore((s) => s.choice);
  const cards = useBabelStore((s) => s.cards);
  const gameDifficulty = useGameStore((s) => s.gameDifficulty);
  const result = useBabelStore((s) => s.results[s.results.length - 1]);
  const echoPending = useBabelStore((s) => s.echoPending);
  const scissorsPending = useBabelStore((s) => s.scissorsPending);
  // Comodín: two cards from this choice (the second one comes after)
  const wildcardPending = useBabelStore((s) => s.wildcardPending);
  const secondPick = useBabelStore((s) => s.picked !== null);
  const [selected, setSelected] = useState<string | null>(null);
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

  const confirm = (
    <button
      type="button"
      className="btn babel-choice__confirm"
      disabled={!selected}
      onClick={() => selected && chooseCard(selected)}
    >
      {selected
        ? t("babel.choice.pick", { card: t(`babel.cards.${selected}.name`) })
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
          power={pendingPower(id)}
          variant={isMobile ? "wide" : "tall"}
          selected={multi ? myVote === id : selected === id}
          onClick={() =>
            multi
              ? sendBabelAction({ type: "vote", cardId: id })
              : setSelected(id)
          }
          extra={
            multi && countFor(id) > 0 ? (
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
        {!isMobile && (
          <div className="difficulty-tag">
            <DifficultyTag gameDifficulty={gameDifficulty} />
          </div>
        )}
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
              {multi ? t("babel.room.voteTitle") : t("babel.choice.subtitle")}
            </h2>
            {(echoPending ||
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
            <small className="babel-screen__hint">
              {multi ? t("babel.room.voteHint") : t("babel.choice.hint")}
            </small>
          </BabelPanel>
          {multi && (
            <div className="babel-v4-actions babel-vote-actions">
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
          {!multi && !isMobile && (
            <div className="babel-v4-actions">{confirm}</div>
          )}
        </BabelScroll>
      </div>
      {isMobile && !multi && <div className="screen-actions">{confirm}</div>}
    </>
  );
}
