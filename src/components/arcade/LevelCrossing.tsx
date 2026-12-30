/**
 * To the next level (asked for by the user: going into an era went almost
 * unseen, and then every level the same way): a calm walk, close to the
 * ground of the map: the level just played fills up (its star too), the way
 * goes on to the next one, which lights up, and its sign. A level's is short; its era's threshold, a bit longer; into a new
 * era, whole: «¡ERA 1 SUPERADA!» where it ends, the sky changes, its light
 * comes up and «ERA 2». Nothing spins, flashes
 * nor shakes (a vortex that swallowed the screen was too fast and annoying).
 * Once per level, between its points and what comes; a tap or a key skips
 * it. The screen under it is already on the new level.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { biomeOf, eraColor, isDarkEra, levelWay } from "../../modes/arcade/landscape";
import { eraOf, isThreshold } from "../../modes/arcade/eras";
import useArcadeStore from "../../store/useArcadeStore";
import useSkip from "../../hooks/useSkip";
import { sfxAt } from "../../utils/sfx";
import { LevelTile } from "./ArcadeMap";
import CrossingLand from "./CrossingLand";
import CrossingScreen from "./CrossingScreen";

/** The level played fills up, then the walk (levelCrossing.scss, `--lead`) */
const FILL_MS = 350;
const LEAD_MS = 1000;
/** The walk and its sign, times each kind's share, all at one pace (`--t`) */
const WALK_MS = 5400;
const SHARE = { era: 0.9, threshold: 0.62, level: 0.52 };
/** When the sign comes (and its sound's last chord), without the share */
const SIGN_MS = 2600;

export default function LevelCrossing({ level, onDone }: { level: number; onDone: () => void }) {
  const { t } = useTranslation();
  const era = eraOf(level);
  const kind = eraOf(level - 1) !== era ? "era" : isThreshold(level) ? "threshold" : "level";
  const perfect = useArcadeStore((s) => s.run.perfectLevels)?.includes(level - 1);
  const [stage, setStage] = useState<"played" | "full" | "there">("played");
  const way = useMemo(() => levelWay(level), [level]);
  const done = useSkip(onDone);

  useEffect(() => {
    const sign = LEAD_MS + SIGN_MS * SHARE[kind];
    const cancelSounds = sfxAt(
      [FILL_MS, isThreshold(level - 1) ? "vortex" : "levelFill", { volume: 0.5 }],
      // (their last chord, with the sign)
      kind === "era" ? [sign - 2600, "eraCross"] : [sign - 1460, "mapWalk", { volume: 0.6 }],
    );
    const ids = [
      setTimeout(() => setStage("full"), FILL_MS),
      setTimeout(() => setStage("there"), sign),
      setTimeout(() => done.current(), LEAD_MS + WALK_MS * SHARE[kind]),
    ];
    return () => {
      cancelSounds();
      ids.forEach(clearTimeout);
    };
  }, [kind, level, done]);

  const name = t(`arcade.lands.${biomeOf(era).index}`);
  return (
    <CrossingScreen
      className={kind}
      era={era}
      skies={(kind === "era" ? [era - 1, era] : [era]).map((e) => ({ era: e, seed: `crossing-${e}` }))}
      way={way}
      to={way.to}
      vars={{ "--t": SHARE[kind] }}
      // (the era that ends has no screen of its own: it's told here)
      before={
        kind === "era" && (
          <b style={{ background: eraColor(era - 1), backgroundClip: "padding-box" }}>{t("arcade.eraDone", { era: era - 1 })}</b>
        )
      }
      sign={
        <>
          <b>{kind === "era" ? t("arcade.era", { era }) : t("arcade.crossLevel", { level })}</b>
          {kind === "era" && <span>{isDarkEra(era) ? t("arcade.landNight", { land: name }) : name}</span>}
          {kind === "threshold" && <span>{t("arcade.crossThreshold")}</span>}
        </>
      }
      onSkip={() => done.current()}
    >
      <span className="level-cross__light" />
      <CrossingLand way={way} walk />
      <div className="level-cross__way level-cross__way--tiles" aria-hidden="true">
        {way.tiles.map(({ level: l, x, y }) => {
          const played = l === level - 1;
          const filled = l < level - 1 || (played && stage !== "played");
          const next = l === level && stage === "there";
          return (
            <LevelTile
              key={l}
              level={l}
              x={x}
              y={y}
              state={filled ? "done" : played || next ? "now" : "off"}
              here={(played && stage !== "there") || next}
              filling={played && filled}
              star={played && filled && !!perfect}
            />
          );
        })}
      </div>
    </CrossingScreen>
  );
}
