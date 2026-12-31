import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

import { JACKPOT_MAX } from "../../modes/babel/controller";
import { sfxAt } from "../../utils/sfx";
import BabelStage from "./BabelStage";

interface Props {
  /** Coins it gave; null: closed */
  won: number | null;
  /** What it cost */
  paid: number;
  /** Changes for every new pull (the same result twice still spins) */
  resultKey?: number;
  onClose: () => void;
}

/** Symbols on the reels (the game's font), each reel in an order of its own */
const REELS = [
  ["$", "7", "★", "?", "♦"],
  ["★", "♦", "$", "7", "?"],
  ["?", "$", "♦", "★", "7"],
];
/** The lever goes down, and then they spin */
const LEVER_MS = 250;
/** When each reel stops, and how many symbols went by */
const STOPS_MS = [1200, 1650, 2150];
const TURNS = [12, 16, 21];
/** The clicks of the reels, slower and slower */
const CLICKS_MS = [260, 340, 420, 505, 595, 690, 795, 910, 1040, 1350, 1500, 1800, 1980];
/** Where each coin lands in the tray (rem from its middle, rem from its
 *  floor): the first ones, on the floor */
const PILE = [
  [-1.5, 0], [1.9, 0], [0.2, 0], [-3.3, 0], [3.7, 0], [-5, 0], [5.3, 0],
  [-0.7, 0.8], [1.1, 0.8], [-2.4, 0.8], [2.8, 0.8], [-4.1, 0.8], [4.5, 0.8], [0.2, 1.5], [-1.6, 1.5],
];

/** Where the reels land, by how much it gave: nothing → all different,
 *  a little → two coins, more → three coins, a lot → stars, all → 777 */
const slotReels = (won: number): [string, string, string] =>
  won <= 0
    ? ["?", "$", "7"]
    : won >= JACKPOT_MAX
      ? ["7", "7", "7"]
      : won >= 11
        ? ["★", "★", "★"]
        : won >= 6
          ? ["$", "$", "$"]
          : ["$", "$", "?"];

/** What goes by on a reel until its symbol (and one more: it goes a bit too
 *  far and comes back) */
function strip(reel: number, last: string) {
  const symbols = REELS[reel];
  const seen = Array.from({ length: TURNS[reel] }, (_, i) => symbols[i % symbols.length]);
  // (never the same one twice in a row, or it seemed to stick)
  if (seen[seen.length - 1] === last) seen.pop();
  return [...seen, last, symbols.find((s) => s !== last)!];
}

/** Tragaperras: the lever goes down, three reels spin and stop one after the
 *  other; what it gave falls into its tray, and what it cost (won or lost
 *  overall) */
export default function BabelSlotsModal({ won, paid, resultKey, onClose }: Props) {
  const { t } = useTranslation();
  // Reels stopped so far (0–3)
  const [stopped, setStopped] = useState(0);
  useEffect(() => {
    if (won === null) return;
    setStopped(0);
    const ids = STOPS_MS.map((ms, i) => setTimeout(() => setStopped(i + 1), ms));
    const end = STOPS_MS[2];
    const cues: Parameters<typeof sfxAt> = [
      ...CLICKS_MS.map((ms): Parameters<typeof sfxAt>[number] => [ms, "roulette", { volume: 0.55 }]),
      [STOPS_MS[0], "rouletteStop", { volume: 0.7 }],
      [STOPS_MS[1], "rouletteStop", { volume: 0.7, rate: 1.06 }],
      [end, won > 0 ? "coin" : "miss"],
    ];
    if (won >= 6) cues.push([end + 220, "coin", { rate: 1.08 }]);
    if (won >= JACKPOT_MAX) cues.push([end + 440, "goal"]);
    const quiet = sfxAt(...cues);
    return () => {
      ids.forEach(clearTimeout);
      quiet();
    };
  }, [won, resultKey]);
  const strips = useMemo(() => slotReels(won ?? 0).map((last, i) => strip(i, last)), [won]);
  if (won === null) return null;

  const done = stopped >= 3;
  const net = won - paid;
  const mood = !done ? "is-spinning" : won >= JACKPOT_MAX ? "is-jackpot" : won > 0 ? "is-won" : "is-none";
  return (
    <BabelStage
      key={resultKey}
      className="babel-slots"
      label={t("babel.shop.items.jackpot.name")}
      title={t("babel.shop.items.jackpot.name")}
      onClose={done ? onClose : undefined}
    >
      <div className={`babel-slots__cabinet ${mood}`} aria-hidden="true">
        <div className="babel-slots__lever">
          <i />
          <b />
        </div>
        <div className="babel-slots__machine">
          <div className="babel-slots__lights">
            {Array.from({ length: 9 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
          <div className="babel-slots__reels">
            {strips.map((symbols, i) => (
              <span key={i} className={`babel-slots__reel ${i < stopped ? "is-stopped" : ""}`}>
                <span
                  className="babel-slots__strip"
                  style={{ animationDelay: `${LEVER_MS}ms`, animationDuration: `${STOPS_MS[i] - LEVER_MS}ms` }}
                >
                  {symbols.map((s, j) => (
                    <b key={j} className={s === "7" ? "is-seven" : s === "♦" ? "is-gem" : ""}>
                      {s}
                    </b>
                  ))}
                </span>
              </span>
            ))}
          </div>
        </div>
        <div className="babel-slots__tray">
          {done &&
            PILE.slice(0, won).map(([x, y], i) => (
              <i key={i} style={{ "--x": `${x}rem`, "--y": `${-y}rem`, animationDelay: `${i * 45}ms` } as CSSProperties}>
                $
              </i>
            ))}
        </div>
      </div>
      <div className={`babel-slots__result ${done ? "is-shown" : ""}`} aria-live="polite">
        {done && (
          <>
            <h2 className="babel-slots__won">
              {won > 0 ? t("babel.slots.won", { n: won }) : t("babel.slots.none")}
            </h2>
            <p className={`babel-slots__net ${net >= 0 ? "is-up" : "is-down"}`}>
              {t("babel.slots.paid", { n: paid })} ·{" "}
              {net > 0
                ? t("babel.slots.gain", { n: net })
                : net < 0
                  ? t("babel.slots.loss", { n: -net })
                  : t("babel.slots.even")}
            </p>
          </>
        )}
      </div>
    </BabelStage>
  );
}
