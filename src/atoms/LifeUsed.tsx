/**
 * An extra life spent (BABEL, and INFINITO's old games that still had one):
 * the round failed as its points screens tell it, every word with what it
 * gave, how far it was from its goal and, at the foot, the lives left (its
 * button says it is played again).
 */
import { useTranslation } from "react-i18next";

import type Word from "../types/Word";
import type { WordScores } from "../types/WordScore";
import { HeartIcon } from "./BabelFloorBar";
import PointsExtras from "./PointsExtras";
import PointsWords from "./PointsWords";

export default function LifeUsed({
  words,
  scores,
  points,
  goal,
  lives,
  title,
  playerName,
}: {
  words: Word[];
  scores?: WordScores;
  /** What counted for the goal, and the goal */
  points: number;
  goal: number;
  lives: number;
  /** "PISO 5" */
  title: string;
  playerName?: string;
}) {
  const { t } = useTranslation();
  const total = scores && Object.values(scores).reduce((n, s) => n + s.p, 0);
  return (
    <div className="points-layout life-used">
      <PointsWords why words={words} scores={scores} total={total} playerName={playerName} />
      <div className="points-layout__side">
        <PointsExtras
          title={title}
          items={[
            { key: "points", label: t("wordPoints.life.points"), detail: t("wordPoints.life.pointsDetail"), value: points, plain: true },
            { key: "goal", label: t("babel.life.goal"), detail: t("wordPoints.life.goalDetail"), value: goal, plain: true },
            { key: "short", label: t("babel.life.short"), value: Math.max(1, goal - points), plain: true, bad: true },
          ]}
        />
        <div className="points-bar life-used__bar">
          <HeartIcon />
          <strong>{t("babel.life.left", { count: lives })}</strong>
        </div>
      </div>
    </div>
  );
}
