/**
 * A floor of the tower, tapped: its words with what each gave and its sum, as
 * they were when it ended (BabelFloorScore), all there at once. Played more
 * than once (an extra life, the event's extra floor), one after another.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { formatMultiplier } from "../../atoms/BabelCard";
import Drawer from "../../atoms/Drawer";
import Modal from "../../atoms/Modal";
import PointsSheet from "../../atoms/PointsSheet";
import PointsWords from "../../atoms/PointsWords";
import SlideNav from "../../atoms/SlideNav";
import useMobileLayout from "../../hooks/useMobileLayout";
import { useWordsLine } from "../../hooks/useWordsLine";
import type { FloorResult } from "../../modes/babel/economy";
import { floorWordsOf, useFloorWordsStore } from "../../modes/babel/floorWords";
import { FloorShown } from "../../modes/babel/useFloorGuard";
import useFloorSum, { formatPoints } from "../../modes/babel/useFloorSum";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import type Word from "../../types/Word";
import BabelFloorDetail from "./BabelFloorDetail";

const NO_WORDS: Word[] = [];

export default function BabelFloorWindow({ floor, onClose }: { floor: number; onClose: () => void }) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const results = useBabelStore((s) => s.results);
  const plays = results.map((r, at) => ({ r, at })).filter((p) => p.r.floor === floor);
  const [shown, setShown] = useState(() => Math.max(0, plays.findIndex((p) => p.r.passed !== false && !p.r.bonus)));
  const play = plays[Math.min(shown, plays.length - 1)];
  if (!play) return null;
  const nameOf = (r: FloorResult) =>
    [
      t("babel.score.floorTotal", { floor }),
      r.bonus
        ? t("babel.floorSummary.extra")
        : r.passed === false
          ? t("babel.floorSummary.failed")
          : r.perfect
            ? t("babel.floorSummary.perfect")
            : null,
    ]
      .filter(Boolean)
      .join(" · ");
  const title = nameOf(play.r);
  const nav = plays.length > 1 && (
    <SlideNav
      ends
      slides={plays.map((p) => ({ label: nameOf(p.r) }))}
      at={plays.indexOf(play)}
      onGo={setShown}
      arrows={[t("babel.stage.prev"), t("babel.stage.next")]}
    />
  );
  const body = (
    <FloorShown.Provider value={floor}>
      <FloorPoints key={play.at} at={play.at} result={play.r} />
    </FloorShown.Provider>
  );
  if (isMobile)
    return (
      <Drawer className="babel-floor-window" title={title} onClose={onClose} foot={nav}>
        {body}
      </Drawer>
    );
  return (
    <Modal className="babel-floor-window" label={title} onClose={onClose}>
      <h2 className="highlight">{title}</h2>
      {body}
      {nav}
    </Modal>
  );
}

function FloorPoints({ at, result }: { at: number; result: FloorResult }) {
  const { t } = useTranslation();
  const all = useBabelStore((s) => s.results);
  const now = useBabelStore((s) => s.cards);
  const multi = useBabelStore((s) => s.multi);
  const myName = useGameStore((s) => s.playerName);
  const kept = useFloorWordsStore((s) => floorWordsOf(s.floors, at, result));
  // (the cards of then; not kept, the ones taken before that floor)
  const [cards] = useState(() => kept?.cards ?? now.filter((c) => (c.since ?? 0) < result.floor));
  const [results] = useState(() => all.slice(0, at + 1));
  const sum = useFloorSum(result, results, cards);
  const { line, view, setView } = useWordsLine(sum.pointsOf("words"), kept?.scores, kept?.words ?? NO_WORDS);
  const [detail, setDetail] = useState(false);
  // Escalera: nobody played it, it gave the points of the best floor
  const skipped = !result.wordsFound && !result.goal && result.passed !== false;
  // (words of another device: how many were found, that the run does know)
  const wordsLine = kept
    ? line
    : skipped
      ? { ...line, label: t("babel.floorSummary.likeBest"), detail: undefined }
      : { ...line, detail: t("babel.score.wordsDetail", { n: result.wordsFound }) };
  return (
    <div className={`points-layout ${kept ? "" : "is-wordless"}`}>
      {kept ? (
        <PointsWords
          why
          words={kept.words}
          scores={kept.scores}
          playerName={multi ? myName : undefined}
          view={view}
          onView={setView}
        />
      ) : (
        <p className="points-layout__note">{t(skipped ? "babel.floorSummary.skipped" : "babel.floorSummary.noWords")}</p>
      )}
      <PointsSheet
        title={t("wordPoints.sheet.floorTitle", { floor: result.floor })}
        items={[wordsLine, ...sum.extras].filter((x) => x.value || !skipped)}
        multiplier={{
          label: t("babel.score.multipliers"),
          detail: t("wordPoints.sheet.over", { n: formatPoints(sum.subtotal) }),
          value: `×${formatMultiplier(sum.mult)}`,
          onOpen: () => setDetail(true),
        }}
        totalLabel={t("wordPoints.sheet.floorTotal")}
        total={Math.round(sum.subtotal * sum.mult)}
        scoreLabel={t("babel.floorSummary.scoreThen")}
        scoreBefore={sum.runNow}
        score={sum.runNow}
        settled
        instant
      />
      {detail && (
        <BabelFloorDetail
          title={t("babel.score.floorTotal", { floor: result.floor })}
          groups={sum.groups}
          mult={sum.mult}
          coinMult={sum.coinMult}
          coinsWon={sum.coinsWon}
          multParts={sum.multParts}
          onClose={() => setDetail(false)}
        />
      )}
    </div>
  );
}
