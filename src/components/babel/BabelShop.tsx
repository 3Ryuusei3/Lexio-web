import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import BabelCard, { BabelTileCard } from "../../atoms/BabelCard";
import BabelTower from "../../atoms/BabelTower";
import { BabelCardsModal, Coin } from "../../atoms/BabelFloorBar";
import BabelPanel from "../../atoms/BabelPanel";
import BabelPurse from "../../atoms/BabelPurse";
import BabelGlyph from "../../atoms/BabelGlyph";
import BabelUpgradePick from "./BabelUpgradePick";
import BabelOwnedCards from "./BabelOwnedCards";
import BabelPanelActions from "./BabelPanelActions";
import BabelChestModal from "./BabelChestModal";
import BabelUpgradeModal from "./BabelUpgradeModal";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import { buy, chooseBoss, leaveShop, rerollShop, resolvePick } from "../../modes/babel/controller";
import {
  ownedPacts,
  rerollPrice,
  upgradableCards,
  type ShopOffer,
} from "../../modes/babel/economy";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import useCaptainName from "../../modes/babel/useCaptainName";
import type { BossId } from "../../modes/babel/bosses";
import BabelScroll from "../../atoms/BabelScroll";

/** Shop after floors 5 and 9: spend coins, then go on */
export default function BabelShop() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const coins = useBabelStore((s) => s.coins);
  const lives = useBabelStore((s) => s.lives);
  const shop = useBabelStore((s) => s.shop) ?? [];
  const cards = useBabelStore((s) => s.cards);
  const pendingPick = useBabelStore((s) => s.pendingPick);
  const bossOptions = useBabelStore((s) => s.bossOptions);
  const bossId = useBabelStore((s) => s.bossId);
  const rerolls = useBabelStore((s) => s.rerolls);
  const reroll = rerollPrice(rerolls);
  const [message, setMessage] = useState<string | null>(null);
  const [cardsOpen, setCardsOpen] = useState(false);
  // What was on sale (bought ones stay, marked)
  const [shown, setShown] = useState<ShopOffer[]>(shop);
  const onSale = new Set(shop.map((o) => o.key));
  // New offers (changed): show those
  useEffect(() => {
    if (shop.some((o) => !shown.some((x) => x.key === o.key))) setShown(shop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop]);
  // Room: the captain (or the host) buys for everyone
  const multi = useBabelStore((s) => s.multi);
  const captainName = useCaptainName();
  const mine = !multi || canSteer();
  // Room: what each one would buy (the captain sees it on the offers)
  const shopVotes = useBabelStore((s) => s.shopVotes);
  const myId = useGameStore((s) => s.playerId);
  const myShopVote = myId !== null ? shopVotes[String(myId)] : undefined;
  const wantsFor = (key: string) => Object.values(shopVotes).filter((k) => k === key).length;
  const act = {
    buy: (key: string) => (multi ? sendBabelAction({ type: "buy", key }) : onBuy(key)),
    reroll: () => (multi ? sendBabelAction({ type: "reroll" }) : rerollShop()),
    leave: () => (multi ? sendBabelAction({ type: "leaveShop" }) : leaveShop()),
    pick: (cardId: string) =>
      multi ? sendBabelAction({ type: "pick", cardId }) : resolvePick(cardId),
    boss: (bossId: BossId) =>
      multi ? sendBabelAction({ type: "chooseBoss", bossId }) : chooseBoss(bossId),
  };

  // Chest bought: its window (shakes, opens, shows the card)
  const [chest, setChest] = useState<string | null | undefined>(undefined);
  // Blacksmith: the card being improved (its window)
  const [upgrading, setUpgrading] = useState<string | null>(null);
  const onPick = (cardId: string) => {
    if (pendingPick === "blacksmith") setUpgrading(cardId);
    if (pendingPick === "swap" && !multi) {
      // Trueque: say what came in its place
      const next = resolvePick(cardId);
      setMessage(
        next
          ? t("babel.shop.swapped", {
              from: t(`babel.cards.${cardId}.name`),
              to: t(`babel.cards.${next}.name`),
            })
          : t("babel.shop.swapNone"),
      );
      return;
    }
    act.pick(cardId);
  };
  const onBuy = (key: string) => {
    const r = buy(key);
    if (!r.ok) return;
    setMessage(null);
    if (r.chest !== undefined) setChest(r.chest);
    if (r.jackpot !== undefined) {
      setMessage(
        r.jackpot > 0 ? t("babel.shop.jackpotWon", { n: r.jackpot }) : t("babel.shop.jackpotNone"),
      );
    }
  };

  const pickable =
    pendingPick === "exorcist"
      ? ownedPacts(cards).map((c) => c.id)
      : pendingPick === "blacksmith"
        ? upgradableCards(cards).map((c) => c.id)
        : pendingPick === "swap"
          ? cards.map((c) => c.id)
          : null;
  const busy = !!pickable || !!bossOptions;

  // While a bought item waits for its card (or the boss is picked) there is
  // nothing else to do: no "go on" button then
  const leave = busy ? null : (
    <div className="babel-v4-actions">
      <button type="button" className="btn babel-shop__leave" disabled={!mine} onClick={act.leave}>
        {t("babel.shop.leave", { floor: floor + 1 })}
      </button>
    </div>
  );

  return (
    <>
      <div className="game__container babel-screen babel-screen--v4 babel-screen--shop">
        <BabelPanelActions />
        <h1 className="screen-ribbon screen-ribbon--babel">{t("babel.shop.title")}</h1>
        {/* Phones: lives and coins on the box's top-right corner */}
        {isMobile && <BabelPurse className="babel-purse--corner" lives={lives} coins={coins} />}
        <BabelScroll>
          <BabelTower floor={floor} passed atStop={floor} className="babel-box-tower" />

          {!isMobile && (
            <div className="babel-event__head">
              <span>
                {pickable
                  ? mine
                    ? t("babel.shop.paid")
                    : ""
                  : bossOptions
                    ? ""
                    : t("babel.shop.subtitle")}
              </span>
              <BabelPurse lives={lives} coins={coins} />
            </div>
          )}

          {!mine && captainName && (
            <p className="babel-shop__message">
              {t("babel.room.captainBuys", { name: captainName })}
              <small>{t("babel.room.shopVoteHint")}</small>
            </p>
          )}
          {message && (
            <p className="babel-shop__message" role="status">
              {message}
            </p>
          )}

          <BabelPanel
            className={`babel-choice-panel babel-shop-panel ${mine ? "" : "is-watching"}`}
          >
            {pickable ? (
              <>
                <h2 className="babel-screen__title babel-choice__title">
                  {pendingPick === "exorcist"
                    ? t("babel.shop.pickPact")
                    : pendingPick === "swap"
                      ? t("babel.shop.pickSwap")
                      : t("babel.shop.pickUpgrade")}
                </h2>
                {pendingPick === "blacksmith" ? (
                  // What each one becomes, before choosing
                  <BabelUpgradePick onPick={mine ? onPick : undefined} />
                ) : (
                  <BabelOwnedCards selectable={pickable} onSelect={mine ? onPick : undefined} />
                )}
              </>
            ) : bossOptions ? (
              <>
                <h2 className="babel-screen__title babel-choice__title">
                  {t("babel.shop.chooseBoss")}
                </h2>
                <div className="babel-choice">
                  {bossOptions.map((id) => (
                    <BabelTileCard
                      key={id}
                      tone="boss"
                      variant={isMobile ? "wide" : "tall"}
                      symbol={<BabelGlyph id="boss" />}
                      kindLabel={t("babel.bosses.title")}
                      name={t(`babel.bosses.${id}.name`)}
                      desc={t(`babel.bosses.${id}.desc`)}
                      onClick={mine ? () => act.boss(id) : undefined}
                    />
                  ))}
                </div>
              </>
            ) : (
              <>
                <h2 className="babel-screen__title babel-choice__title">
                  {t("babel.shop.pickTitle")}
                </h2>
                <div
                  className="babel-shop"
                  style={{ "--offers": shown.length } as React.CSSProperties}
                >
                  {shown.map((offer) => {
                    const sold = !onSale.has(offer.key);
                    const affordable = coins >= offer.price;
                    // The price (or "comprado") as a tag stuck on the offer's
                    // bottom-right corner, outside the card
                    const tag = sold ? (
                      <span className="babel-shop__tag is-sold">✓ {t("babel.shop.bought")}</span>
                    ) : (
                      <span
                        className={`babel-shop__tag ${affordable ? "" : "is-short"}`}
                        aria-label={`${offer.price} ${t("babel.coins")}`}
                      >
                        <Coin /> {offer.price}
                      </span>
                    );
                    const wants = multi ? wantsFor(offer.key) : 0;
                    const props = {
                      onClick: sold
                        ? undefined
                        : mine
                          ? () => act.buy(offer.key)
                          : multi
                            ? () =>
                                sendBabelAction({
                                  type: "shopVote",
                                  key: offer.key,
                                })
                            : undefined,
                      // Watching: anything can be voted, even what can't be paid
                      disabled: mine ? !affordable : false,
                      selected: !mine && myShopVote === offer.key,
                      extra:
                        wants > 0 ? (
                          <span className="babel-card__votes">
                            {t("babel.room.wants", { count: wants })}
                          </span>
                        ) : undefined,
                      className: sold ? "is-sold" : "",
                    };
                    return (
                      <div key={offer.key} className="babel-shop__offer">
                        {offer.item === "card" && offer.cardId ? (
                          <BabelCard cardId={offer.cardId} {...props} />
                        ) : (
                          <BabelTileCard
                            tone="item"
                            symbol={<BabelGlyph id={offer.item} />}
                            kindLabel={t("babel.kind.item")}
                            name={t(`babel.shop.items.${offer.item}.name`)}
                            desc={t(`babel.shop.items.${offer.item}.desc`)}
                            {...props}
                          />
                        )}
                        {tag}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {floor === 9 && bossId && !bossOptions && (
              <small className="babel-screen__hint">
                {t("babel.bosses.title")}: {t(`babel.bosses.${bossId}.name`)}
              </small>
            )}

            {!busy && (
              <div className="babel-shop__tools">
                <button
                  type="button"
                  className="btn btn--sm btn--ghost"
                  disabled={coins < reroll || busy || !mine}
                  onClick={() => {
                    setMessage(null);
                    act.reroll();
                  }}
                >
                  <span className="babel-shop__reroll-icon" aria-hidden="true">
                    ↻
                  </span>{" "}
                  {t("babel.shop.reroll", { price: reroll })} <Coin />
                </button>
                {cards.length > 0 && (
                  <button
                    type="button"
                    className="btn btn--sm btn--ghost"
                    onClick={() => setCardsOpen(true)}
                  >
                    {t("babel.tabs.owned", { n: cards.length })}
                  </button>
                )}
              </div>
            )}
          </BabelPanel>
          {!isMobile && leave}
        </BabelScroll>
      </div>
      {isMobile && leave && <div className="screen-actions">{leave}</div>}
      <BabelCardsModal open={cardsOpen} onClose={() => setCardsOpen(false)} />
      <BabelChestModal result={chest} onClose={() => setChest(undefined)} />
      <BabelUpgradeModal cardId={upgrading} onClose={() => setUpgrading(null)} />
    </>
  );
}
