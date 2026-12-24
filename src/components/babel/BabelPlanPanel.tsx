import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import HiddenLetterIcon from "../../atoms/HiddenLetterIcon";
import BabelGlyph from "../../atoms/BabelGlyph";
import { BabelTileCard } from "../../atoms/BabelCard";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useLanguageWords from "../../hooks/useLanguageWords";
import { getLanguageConstants } from "../../constant";
import { pickBoard } from "../../utils/pickBoard";
import { recentWords } from "../../utils/recentWords";
import { CARD_BY_ID, computeEffects, floorEffects, type OwnedCard } from "../../modes/babel/cards";
import { fateSet, floorBoard } from "../../modes/babel/floors";
import {
  chooseBoss,
  masterPlayOptions,
  setPlan,
  setPlanDone,
  setPlanMaps,
  forgeCoins,
  forgePoints,
} from "../../modes/babel/controller";
import { sendBabelAction } from "../../modes/babel/room";
import useMobileLayout from "../../hooks/useMobileLayout";
import type { BossId } from "../../modes/babel/bosses";
import { usePlayLanguage } from "../../i18n/playLanguage";

/** Medida justa / Jugada maestra: their fixed options */
const FIXED: Record<string, string[]> = {
  rightSize: ["less", "none", "more"],
  masterPlay: ["short", "mid", "long"],
  bet: ["pass", "b70", "b85", "b100"],
};

/** Destino: one of its sets, a challenge a line (as the game's chips) */
function FateSet({ set }: { set: string }) {
  const { t } = useTranslation();
  return (
    <span className="babel-plan__fate-set">
      {fateSet(set).map((m) => (
        <span key={m} className={`mechanic-chip mechanic-chip--${m} babel-plan__fate-chip`}>
          {t(`mechanicInfo.${m}.name`)}
        </span>
      ))}
    </span>
  );
}

/** The letters of a board, shuffled (the same while it is on screen) */
const scramble = (word: string) =>
  word
    .toUpperCase()
    .split("")
    .map((l) => ({ l, k: Math.random() }))
    .sort((a, b) => a.k - b.k)
    .map(({ l }) => l);

/**
 * Antesala, strategy cards: what each one does on the next floor (Medida
 * justa, Jugada maestra, Destino, Forjador de palabras, Cartógrafo). The
 * captain (or the host) chooses; the others see it.
 */
export default function BabelPlanPanel({
  floor,
  mine,
  grid = false,
}: {
  floor: number;
  mine: boolean;
  /** The strategy screen: each card in its own box, side by side */
  grid?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const cards = useBabelStore((s) => s.cards);
  const plan = useBabelStore((s) => s.plan);
  const multi = useBabelStore((s) => s.multi);
  const strategies = cards.filter((c) => CARD_BY_ID[c.id]?.kind === "strategy" && optionsFor(c.id));
  useMapBoards(floor);

  if (strategies.length === 0) return null;

  const choose = (cardId: string, pick: string) => {
    if (!mine) return;
    if (multi) sendBabelAction({ type: "plan", cardId, pick });
    else setPlan(cardId, pick);
  };

  // Jugada maestra: not the group of the floor before, LARGAS only on a
  // board that can have them
  const masterOk = cards.some((c) => c.id === "masterPlay") ? masterPlayOptions() : [];
  // Cartógrafo: the challenges the next floor surely has (pacts, Destino's
  // pick) show on its boards (the others are drawn when the floor starts)
  const sure = floorEffects(computeEffects(cards), floor);
  const looks = new Set<string>([...sure.forceMechanics, ...fateSet(sure.fatePick)]);
  const mapLooks = {
    hidden: looks.has("hidden") && !sure.removeMechanics.includes("hidden"),
    dark: looks.has("dark") && !sure.removeMechanics.includes("dark"),
    fake: looks.has("fake") && !sure.removeMechanics.includes("fake"),
  };
  const row = (c: OwnedCard) => {
    const chosen = c.pick?.split(">")[0];
    const fixed = FIXED[c.id];
    const opts: { key: string; label: React.ReactNode; className?: string; off?: boolean }[] = fixed
      ? fixed.map((k) => ({
          key: k,
          // (Apuesta: the share and what it wins, each on its own line)
          label:
            c.id === "bet" && k !== "pass" ? (
              <>
                <span className="babel-plan__bet-line">{t(`babel.plan.${k}`).split(" ×")[0]}</span>
                <span className="babel-plan__bet-line">×{t(`babel.plan.${k}`).split(" ×")[1]}</span>
              </>
            ) : (
              t(`babel.plan.${k}`)
            ),
          off: c.id === "masterPlay" && !masterOk.includes(k),
        }))
      : c.id === "fate"
        ? (plan?.fate ?? []).map((set) => ({
            key: set,
            label: <FateSet set={set} />,
            className: "babel-plan__fate",
          }))
        : c.id === "wordForge"
          ? (plan?.letters ?? []).map((l) => ({
              key: l,
              label: (
                <>
                  <span className="babel-plan__rune">{l}</span>
                  {forgeCoins(l) > 0 && (
                    <small className="babel-plan__forge-coins" aria-label={t("babel.plan.forgeCoins", { n: forgeCoins(l) })}>
                      +{forgeCoins(l)}
                    </small>
                  )}
                  {forgePoints(l) > 0 && (
                    <small className="babel-plan__forge-points">
                      {t("babel.plan.forgePoints", { n: forgePoints(l) })}
                    </small>
                  )}
                </>
              ),
              className: "babel-plan__forge",
            }))
          : (plan?.maps ?? []).map((m) => ({
              key: m.word,
              label: <MapOption word={m.word} count={m.count} looks={mapLooks} />,
              className: "babel-plan__map",
            }));
    // Destino: not on the boss's floor · Cartógrafo: its boards on the way
    const empty =
      opts.length === 0
        ? c.id === "mapMaker"
          ? t("babel.plan.making")
          : t("babel.plan.notNow")
        : null;
    return (
      <li key={c.id} className={`babel-plan__row babel-plan__row--${c.id}`}>
        <strong className="babel-plan__name">
          <BabelGlyph id={c.id} /> {t(`babel.cards.${c.id}.name`)}
        </strong>
        {grid && <small className="babel-plan__desc">{t(`babel.cards.${c.id}.desc`)}</small>}
        {empty ? (
          <small className="babel-plan__empty">{empty}</small>
        ) : (
          <div className="babel-plan__options">
            {opts.map((o, i) => (
              <button
                key={o.key}
                type="button"
                className={`babel-plan__option ${o.className ?? ""} ${chosen === o.key ? "is-chosen" : ""} ${o.off ? "is-off" : ""}`}
                style={{ "--i": i } as React.CSSProperties}
                disabled={!mine || o.off}
                aria-pressed={chosen === o.key}
                onClick={() => choose(c.id, o.key)}
              >
                {o.label}
              </button>
            ))}
          </div>
        )}
        {c.id === "wordForge" && !empty && (
          <small className="babel-plan__hint">{t("babel.plan.forgeHint")}</small>
        )}
        {c.id === "masterPlay" && c.last && (
          <small className="babel-plan__hint">
            {t("babel.plan.masterHint", { last: t(`babel.plan.${c.last}`) })}
          </small>
        )}
      </li>
    );
  };

  if (grid) {
    return (
      <ul
        className={`babel-plan__grid ${strategies.length > 2 && strategies.length !== 4 ? "babel-plan__grid--three" : ""}`}
        lang={i18n.language}
        style={
          {
            "--cols":
              strategies.length <= 2 ? strategies.length : strategies.length === 4 ? 2 : 3,
          } as React.CSSProperties
        }
      >
        {strategies.map(row)}
      </ul>
    );
  }
  return (
    <BabelPanel label={t("babel.plan.title")} tone="cyan" className="babel-plan">
      <ul className="babel-plan__list" lang={i18n.language}>
        {strategies.map(row)}
      </ul>
    </BabelPanel>
  );
}

/** Antesala: what the strategy screen chose, in one line each (the
 *  captain / host can go back and change it) */
export function BabelPlanSummary({ mine }: { mine: boolean }) {
  const { t } = useTranslation();
  const cards = useBabelStore((s) => s.cards);
  const plan = useBabelStore((s) => s.plan);
  const multi = useBabelStore((s) => s.multi);
  const shown = cards.filter((c) => optionsFor(c.id) && c.pick);
  if (shown.length === 0) return null;
  const label = (c: OwnedCard) => {
    const pick = c.pick!.split(">")[0];
    if (c.id === "fate") {
      return fateSet(pick)
        .map((m) => t(`mechanicInfo.${m}.name`))
        .join(" + ");
    }
    if (c.id === "wordForge") return pick;
    if (c.id === "mapMaker") {
      const map = plan?.maps?.find((m) => m.word === pick);
      return map ? t("babel.plan.words", { count: map.count }) : "";
    }
    return t(`babel.plan.${pick}`);
  };
  const reopen = () => {
    if (multi) sendBabelAction({ type: "planDone", value: false });
    else setPlanDone(false);
  };
  return (
    <BabelPanel label={t("babel.plan.summary")} tone="cyan" className="babel-plan babel-plan--summary">
      <ul className="babel-plan__picked">
        {shown.map((c) => (
          <li key={c.id}>
            <BabelGlyph id={c.id} /> {t(`babel.cards.${c.id}.name`)}: <b>{label(c)}</b>
          </li>
        ))}
      </ul>
      {mine && (
        <button type="button" className="babel-panel__link" onClick={reopen}>
          {t("babel.plan.change")}
        </button>
      )}
    </BabelPanel>
  );
}

/** Which strategy cards ask for something before a floor */
const optionsFor = (id: string) =>
  ["rightSize", "masterPlay", "bet", "fate", "wordForge", "mapMaker"].includes(id);

type MapLooks = { hidden: boolean; dark: boolean; fake: boolean };

function MapOption({ word, count, looks }: { word: string; count: number; looks: MapLooks }) {
  const { t } = useTranslation();
  const playLanguage = usePlayLanguage();
  // Its letters shuffled, with the floor's sure challenges: one tile hidden,
  // one dark, one fake letter more (not necessarily the ones the floor gets)
  const tiles = useMemo(() => {
    const letters = scramble(word).map((l) => ({ l, look: "" }));
    if (looks.fake) {
      const { LETTERS } = getLanguageConstants(playLanguage);
      const fake = LETTERS[Math.floor(Math.random() * LETTERS.length)].toUpperCase();
      letters.splice(Math.floor(Math.random() * (letters.length + 1)), 0, { l: fake, look: "" });
    }
    const free = letters.map((_, i) => i).sort(() => Math.random() - 0.5);
    if (looks.hidden && free.length) letters[free.pop()!].look = "hidden";
    if (looks.dark && free.length) letters[free.pop()!].look = "dark";
    return letters;
  }, [word, looks.hidden, looks.dark, looks.fake, playLanguage]);
  return (
    <>
      <span className="babel-plan__tiles">
        {tiles.map(({ l, look }, i) => (
          <span key={i} className={`babel-plan__tile ${look ? `babel-plan__tile--${look}` : ""}`}>
            {look === "hidden" ? <HiddenLetterIcon /> : look === "dark" ? "" : l}
          </span>
        ))}
      </span>
      <small>{t("babel.plan.words", { count })}</small>
    </>
  );
}

/** Cartógrafo: the host (or the solo player) makes the next floor's two
 *  boards; everyone sees them through the run */
function useMapBoards(floor: number) {
  const playLanguage = usePlayLanguage();
  const cards = useBabelStore((s) => s.cards);
  const plan = useBabelStore((s) => s.plan);
  const multi = useBabelStore((s) => s.multi);
  const role = useGameStore((s) => s.role);
  const difficulty = useGameStore((s) => s.gameDifficulty);
  const previous = useGameStore((s) => s.previousRoundsWords);
  const { words, easyWords } = useLanguageWords(difficulty);
  const wants =
    cards.some((c) => c.id === "mapMaker") &&
    !!plan &&
    plan.floor === floor &&
    !plan.maps &&
    (!multi || role === "host");
  useEffect(() => {
    if (!wants || !words?.length) return;
    const own = cards.map((c) => (c.id === "mapMaker" ? { ...c, pick: undefined } : c));
    const board = floorBoard(floor, floorEffects(computeEffects(own), floor));
    const { RARE_LETTERS } = getLanguageConstants(playLanguage);
    // (words seen lately, any mode: fresh boards first, as the other floors)
    const seenWords = recentWords();
    const first = pickBoard({ words, easyWords, board, rareLetters: RARE_LETTERS, previousRoundsWords: previous, seenWords });
    const second = pickBoard({
      words,
      easyWords,
      board,
      rareLetters: RARE_LETTERS,
      previousRoundsWords: [...previous, first.word],
      seenWords: new Set([...seenWords, first.word, ...first.possibleWords]),
    });
    setPlanMaps(
      floor,
      [first, second].map((b) => ({ word: b.word, count: b.possibleWords.length })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wants, words, easyWords, floor]);
}

/** Oráculo (relic): the boss, or another one, before the next floor */
export function BabelOraclePanel({ mine }: { mine: boolean }) {
  const { t } = useTranslation();
  const bossOptions = useBabelStore((s) => s.bossOptions);
  const multi = useBabelStore((s) => s.multi);
  const isMobile = useMobileLayout();
  if (!bossOptions) return null;
  const pick = (id: BossId) => {
    if (!mine) return;
    if (multi) sendBabelAction({ type: "chooseBoss", bossId: id });
    else chooseBoss(id);
  };
  return (
    <div className="babel-plan--oracle">
      <p className="babel-plan__oracle-hint">{t("babel.plan.oracleHint")}</p>
      <div className="babel-choice">
        {bossOptions.map((id, i) => (
          <BabelTileCard
            key={id}
            // (the first one: the boss there is now)
            badge={i === 0 ? t("babel.plan.currentBoss") : undefined}
            tone="boss"
            variant={isMobile ? "wide" : "tall"}
            symbol={<BabelGlyph id="boss" />}
            kindLabel={t("babel.bosses.title")}
            name={t(`babel.bosses.${id}.name`)}
            desc={t(`babel.bosses.${id}.desc`)}
            onClick={mine ? () => pick(id) : undefined}
          />
        ))}
      </div>
    </div>
  );
}
