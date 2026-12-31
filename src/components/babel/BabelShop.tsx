import { useEffect, useRef, useState } from "react";
import RepeatIcon from "../../atoms/RepeatIcon";
import { useTranslation } from "react-i18next";

import BabelCard, { BabelTileCard, BabelVotes } from "../../atoms/BabelCard";
import { BabelSideTower } from "../../atoms/BabelTower";
import { Coin } from "../../atoms/BabelFloorBar";
import BabelCardsModal from "./BabelCardsModal";
import BabelPanel from "../../atoms/BabelPanel";
import CheckIcon from "../../atoms/CheckIcon";
import BabelGlyph from "../../atoms/BabelGlyph";
import BabelUpgradePick from "./BabelUpgradePick";
import BabelOwnedCards from "./BabelOwnedCards";
import BabelPanelActions from "./BabelPanelActions";
import BabelChestModal from "./BabelChestModal";
import BabelUpgradeModal from "./BabelUpgradeModal";
import BabelSlotsModal from "./BabelSlotsModal";
import { useCardCount } from "../../modes/babel/useEventRewards";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import {
  buy,
  canAfford,
  chooseBoss,
  leaveShop,
  pendingPower,
  rerollShop,
  resolvePick,
} from "../../modes/babel/controller";
import { CARD_BY_ID, computeEffects, isInstant, listedCards } from "../../modes/babel/cards";
import BabelScissorsModal, { asksScissors } from "./BabelScissorsModal";
import {
  ownedPacts,
  rerollPrice,
  upgradableCards,
  type ShopOffer,
} from "../../modes/babel/economy";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import useCaptainName from "../../modes/babel/useCaptainName";
import useCoverSound from "../../modes/babel/useCoverSound";
import type { BossId } from "../../modes/babel/bosses";
import { BossInfoButton } from "../../atoms/BabelBossInfo";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import { BabelNavArrows } from "../../atoms/BabelReview";
import FitText from "../../atoms/FitText";


/** Shop after floors 5 and 9: spend coins, then go on */
export default function BabelShop() {
  const { t } = useTranslation();
  const cardCount = useCardCount();
  useCoverSound("awning");
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const coins = useBabelStore((s) => s.coins);
  const shop = useBabelStore((s) => s.shop) ?? [];
  // (the bonuses have their own list)
  const cards = listedCards(useBabelStore((s) => s.cards));
  const pendingPick = useBabelStore((s) => s.pendingPick);
  const bossOptions = useBabelStore((s) => s.bossOptions);
  const bossId = useBabelStore((s) => s.bossId);
  const rerolls = useBabelStore((s) => s.rerolls);
  // Llave maestra: one thing free
  const freeItem = useBabelStore((s) => s.freeItem);
  const priceOf = (o: ShopOffer) => (freeItem ? 0 : o.price);
  const ownedCards = useBabelStore((s) => s.cards);
  const reroll = rerollPrice(rerolls, computeEffects(ownedCards));
  const [message, setMessage] = useState<string | null>(null);
  // A tap chooses; a button confirms (buy, vote, the card or the boss)
  const [sel, setSel] = useState<string | null>(null);
  const [pickSel, setPickSel] = useState<string | null>(null);
  const [bossSel, setBossSel] = useState<BossId | null>(null);
  // Tijeras waiting and a pact about to be bought: its window asks first
  const [scissorsOffer, setScissorsOffer] = useState<ShopOffer | null>(null);
  const scissorsPending = useBabelStore((s) => s.scissorsPending);
  const [cardsOpen, setCardsOpen] = useState(false);
  // What was on sale (bought ones stay, marked)
  const [shown, setShown] = useState<ShopOffer[]>(shop);
  const onSale = new Set(shop.map((o) => o.key));
  // New offers (changed): show those
  useEffect(() => {
    setSel((k) => (k && shop.some((o) => o.key === k) ? k : null));
    if (shop.some((o) => !shown.some((x) => x.key === o.key))) setShown(shop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop]);
  // The goods dropped in once: after that, changes show at once
  const [landed, setLanded] = useState(false);
  // Just bought (anyone in the room too): the coins fly from the purse to
  // the offer and it gets its «comprado» stamp (it stays on the shelf)
  const [stamped, setStamped] = useState<string | null>(null);
  const onSaleBefore = useRef(new Set(shop.map((o) => o.key)));
  useEffect(() => {
    const now = new Set(shop.map((o) => o.key));
    const before = onSaleBefore.current;
    onSaleBefore.current = now;
    // (new offers: a reroll, nothing bought)
    if (shop.some((o) => !before.has(o.key))) return;
    const gone = [...before].find((k) => !now.has(k));
    const offer = gone ? shown.find((o) => o.key === gone) : undefined;
    if (!offer) return;
    setStamped(offer.key);
    flyCoins(offer.key, priceOf(offer));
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
  // Tragaperras: the reels (what it gave, what it cost)
  const [slots, setSlots] = useState<{ won: number; paid: number; n: number } | null>(null);
  // Blacksmith: the card being improved (its window)
  const [upgrading, setUpgrading] = useState<string | null>(null);
  const onPick = (cardId: string) => {
    // (rooms: everyone sees the hammer, from the run; see BabelRevealLayer)
    if (pendingPick === "blacksmith" && !multi) setUpgrading(cardId);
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
      setSlots((s) => ({ won: r.jackpot!, paid: r.paid ?? 0, n: (s?.n ?? 0) + 1 }));
    }
  };

  const pickable =
    pendingPick === "exorcist"
      ? ownedPacts(cards).map((c) => c.id)
      : pendingPick === "blacksmith"
        ? upgradableCards(cards).map((c) => c.id)
        : pendingPick === "swap"
          ? cards.filter((c) => !isInstant(c.id)).map((c) => c.id)
          : null;
  const busy = !!pickable || !!bossOptions;

  const offerName = (o: ShopOffer) =>
    o.item === "card" && o.cardId
      ? t(`babel.cards.${o.cardId}.name`)
      : t(`babel.shop.items.${o.item}.name`);
  const selOffer = sel ? shown.find((o) => o.key === sel && onSale.has(o.key)) : undefined;
  const cardName = (id: string) => t(`babel.cards.${id}.name`);

  // The bottom buttons. While a bought item waits for its card (or the boss
  // is picked): confirm that. With an offer chosen: buy it (alone, the
  // captain) or vote it (the others). Else: go on
  let buttons: React.ReactNode;
  if (pickable) {
    buttons = mine ? (
      <button
        type="button"
        className="btn btn--babel"
        disabled={!pickSel}
        onClick={() => {
          if (!pickSel) return;
          onPick(pickSel);
          setPickSel(null);
        }}
      >
        <FitText>
          {!pickSel
            ? t("babel.choice.tapOne")
            : pendingPick === "exorcist"
              ? t("babel.shop.removeIt", { card: cardName(pickSel) })
              : pendingPick === "swap"
                ? t("babel.shop.swapIt", { card: cardName(pickSel) })
                : t("babel.event.improve", { card: cardName(pickSel) })}
        </FitText>
      </button>
    ) : null;
  } else if (bossOptions) {
    buttons = mine ? (
      <button
        type="button"
        className="btn btn--babel"
        disabled={!bossSel}
        onClick={() => {
          if (!bossSel) return;
          act.boss(bossSel);
          setBossSel(null);
        }}
      >
        <FitText>
          {bossSel
            ? t("babel.shop.bossIt", { boss: t(`babel.bosses.${bossSel}.name`) })
            : t("babel.shop.tapOne")}
        </FitText>
      </button>
    ) : null;
  } else if (selOffer) {
    const cancel = (
      <button type="button" className="btn btn--ghost" onClick={() => setSel(null)}>
        <FitText>{t("babel.shop.cancel")}</FitText>
      </button>
    );
    buttons = mine ? (
      <>
        {cancel}
        <button
          type="button"
          className="btn btn--babel"
          disabled={!canAfford(coins, priceOf(selOffer))}
          onClick={() => {
            if (selOffer.item === "card" && asksScissors(selOffer.cardId)) {
              setScissorsOffer(selOffer);
              return;
            }
            act.buy(selOffer.key);
            setSel(null);
          }}
        >
          {/* Phones: just "comprar" (the card is the one lit up) */}
          <FitText>
            {isMobile
              ? t("babel.shop.buy")
              : t("babel.shop.buyIt", { item: offerName(selOffer) })} ·{" "}
            {freeItem ? t("babel.shop.free") : <><Coin /> {selOffer.price}</>}
          </FitText>
        </button>
      </>
    ) : (
      <>
        {cancel}
        <button
          type="button"
          className="btn btn--babel"
          onClick={() => {
            sendBabelAction({
              type: "shopVote",
              key: myShopVote === selOffer.key ? null : selOffer.key,
            });
            setSel(null);
          }}
        >
          <FitText>
            {myShopVote === selOffer.key
              ? t("babel.shop.unvote")
              : isMobile
                ? t("babel.shop.vote")
                : t("babel.shop.voteIt", { item: offerName(selOffer) })}
          </FitText>
        </button>
      </>
    );
  } else {
    buttons = mine ? (
      <>
        <button type="button" className="btn babel-shop__leave" onClick={act.leave}>
          {t("babel.shop.leave", { floor: floor + 1 })}
        </button>
      </>
    ) : (
      <>
        <button type="button" className="btn babel-shop__leave" disabled>
          {t("babel.shop.tapToVote")}
        </button>
      </>
    );
  }
  const leave = buttons ? (
    <div className="babel-v4-actions babel-shop__actions">
      <BabelNavArrows>{buttons}</BabelNavArrows>
    </div>
  ) : null;

  return (
    <>
      <div className="game__container babel-screen babel-screen--v4 babel-screen--shop">
        {/* The shop opens: its awning rolls up */}
        <span className="babel-shop-cover" aria-hidden="true" />
        <BabelPanelActions />
        <h1 className="screen-ribbon screen-ribbon--babel">{t("babel.shop.title")}</h1>
        <BabelTopPurse />
        <BabelScroll>
          <BabelSideTower floor={floor} passed atStop={floor} />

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
                  <BabelUpgradePick selected={pickSel} onPick={mine ? setPickSel : undefined} />
                ) : (
                  <BabelOwnedCards
                    selectable={pickable}
                    selectedId={pickSel}
                    onSelect={mine ? setPickSel : undefined}
                  />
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
                      selected={bossSel === id}
                      onClick={mine ? () => setBossSel(id) : undefined}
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
                  className={`babel-shop ${landed ? "is-landed" : ""}`}
                  onAnimationEnd={(e) => {
                    // (the shop's opening is over: new or bought goods show
                    // at once, no drop again)
                    if (e.animationName !== "babel-shop-drop") return;
                    const all = e.currentTarget.querySelectorAll(".babel-card");
                    if (e.target === all[all.length - 1]) setLanded(true);
                  }}
                  style={{ "--offers": shown.length } as React.CSSProperties}
                >
                  {shown.map((offer) => {
                    const sold = !onSale.has(offer.key);
                    // (Usura: not if it leaves too few coins)
                    const affordable = canAfford(coins, priceOf(offer));
                    // The price (or "comprado") as a tag stuck on the offer's
                    // bottom-right corner, outside the card
                    const tag = sold ? (
                      <span className={`babel-shop__tag is-sold ${stamped === offer.key ? "is-stamped" : ""}`}>
                        <CheckIcon label={t("babel.shop.bought")} />
                      </span>
                    ) : (
                      <span
                        className={`babel-shop__tag ${affordable ? "" : "is-short"}`}
                        aria-label={`${priceOf(offer)} ${t("babel.coins")}`}
                      >
                        {freeItem ? (
                          <>
                            <s>{offer.price}</s> {t("babel.shop.free")}
                          </>
                        ) : (
                          <>
                            <Coin /> {offer.price}
                          </>
                        )}
                      </span>
                    );
                    const wants = multi ? wantsFor(offer.key) : 0;
                    const props = {
                      onClick: sold
                        ? undefined
                        : () => setSel((k) => (k === offer.key ? null : offer.key)),
                      // Watching: anything can be voted, even what can't be paid
                      disabled: mine ? !affordable : false,
                      selected: sel ? sel === offer.key : !mine && myShopVote === offer.key,
                      className: sold ? `is-sold ${stamped === offer.key ? "is-stamped" : ""}` : "",
                      // Rooms: its votes, the tab of every vote, on the
                      // bottom-left corner (the price is on the right one)
                      votes:
                        wants > 0 && !sold ? (
                          <BabelVotes
                            count={wants}
                            label={t("babel.room.votes", { count: wants })}
                            className="is-left"
                          />
                        ) : undefined,
                    };
                    return (
                      <div key={offer.key} className="babel-shop__offer" data-offer={offer.key}>
                        {offer.item === "card" && offer.cardId ? (
                          <BabelCard
                            cardId={offer.cardId}
                            power={pendingPower(offer.cardId)}
                            badge={
                              scissorsPending &&
                              CARD_BY_ID[offer.cardId]?.kind === "pact" &&
                              !CARD_BY_ID[offer.cardId]?.scalable
                                ? t("babel.power.noCut")
                                : undefined
                            }
                            {...props}
                          />
                        ) : (
                          <BabelTileCard
                            tone="item"
                            symbol={<BabelGlyph id={offer.item} />}
                            kindLabel={t("babel.kind.item")}
                            name={t(`babel.shop.items.${offer.item}.name`)}
                            desc={t(`babel.shop.items.${offer.item}.${offer.again ? "descAgain" : "desc"}`)}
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
              <BossInfoButton
                bossId={bossId}
                className="babel-shop__boss"
                label={`${t("babel.bosses.title")}: ${t(`babel.bosses.${bossId}.name`)}`}
              />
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
                    <RepeatIcon />
                  </span>{" "}
                  {t("babel.shop.reroll", { price: reroll })} <Coin />
                </button>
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
          </BabelPanel>
          {!isMobile && leave}
        </BabelScroll>
      </div>
      {isMobile && leave && <div className="screen-actions">{leave}</div>}
      <BabelCardsModal open={cardsOpen} onClose={() => setCardsOpen(false)} />
      <BabelScissorsModal
        cardId={scissorsOffer?.cardId ?? null}
        onClose={() => setScissorsOffer(null)}
        onAccept={() => {
          const o = scissorsOffer;
          setScissorsOffer(null);
          if (o) {
            act.buy(o.key);
            setSel(null);
          }
        }}
      />
      <BabelChestModal result={chest} onClose={() => setChest(undefined)} />
      <BabelUpgradeModal cardId={upgrading} onClose={() => setUpgrading(null)} />
      <BabelSlotsModal
        won={slots?.won ?? null}
        paid={slots?.paid ?? 0}
        resultKey={slots?.n}
        onClose={() => setSlots(null)}
      />
    </>
  );
}

/** The coins paid fly from the purse (top corner) to what was bought, one
 *  after another (at most 6; free: none) */
function flyCoins(offerKey: string, paid: number) {
  if (paid <= 0) return;
  const target = document.querySelector<HTMLElement>(`[data-offer="${CSS.escape(offerKey)}"]`);
  const from = document.querySelector<HTMLElement>(".babel-purse--corner, .babel-purse");
  if (!target || !from || typeof document.body.animate !== "function") return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const n = Math.min(6, Math.max(1, Math.round(paid / 2)));
  for (let i = 0; i < n; i++) {
    const coin = document.createElement("span");
    coin.className = "babel-coin babel-flycoin";
    coin.textContent = "$";
    coin.setAttribute("aria-hidden", "true");
    coin.style.left = `${a.left + a.width / 2}px`;
    coin.style.top = `${a.top + a.height / 2}px`;
    document.body.appendChild(coin);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2) + (i - n / 2) * 10;
    const dy = b.top + b.height * 0.35 - (a.top + a.height / 2);
    const anim = coin.animate(
      [
        { translate: "-50% -50%", scale: "0.6", opacity: 0 },
        { translate: `calc(-50% + ${dx * 0.5}px) calc(-50% + ${dy * 0.5 - 60}px)`, scale: "1.2", opacity: 1, offset: 0.45 },
        { translate: `calc(-50% + ${dx}px) calc(-50% + ${dy}px)`, scale: "0.7", opacity: 0.9 },
      ],
      { duration: 650, delay: i * 80, easing: "cubic-bezier(0.4, 0, 0.6, 1)", fill: "backwards" },
    );
    anim.onfinish = () => coin.remove();
    anim.oncancel = () => coin.remove();
  }
}
