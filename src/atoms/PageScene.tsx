/**
 * The page's background: the mode's illustration (scenes/scenes.ts), still.
 * The home its own, INFINITO its era's land. It goes in <body>, behind
 * everything: under the round-won glow (body::after) and hidden by MODO
 * LEXIO's stripes. A new one fades in over the one before.
 */
import { memo, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { eraOf } from "../modes/arcade/eras";
import { sceneOf, type SceneId } from "../scenes/scenes";
import { BABEL_SKIES } from "../scenes/babelSkies";
import useBabelStore from "../store/useBabelStore";
import useGameStore from "../store/useGameStore";
import { modeScene, usePageScene } from "../store/usePageScene";
import { syncStatusBar } from "../utils/statusBar";

const PLAYING = ["loading", "game", "lobby", "lost"];

function useScene(): SceneId {
  const mode = useGameStore((s) => s.mode);
  const gameMode = useGameStore((s) => s.gameMode);
  const level = useGameStore((s) => s.level);
  const { menu, era } = usePageScene();
  const bossId = useBabelStore((s) => s.bossId);
  const welcome = useBabelStore((s) => s.welcome);
  if (mode === "start") return menu ? modeScene(menu) : "home";
  // BABEL: its boss's sky, from the run's start to its end (between floors
  // too: every screen but the room's own, until its welcome)
  if (gameMode === "babel" && (mode !== "room" || welcome) && bossId && bossId in BABEL_SKIES) return `babel-${bossId}`;
  return modeScene(gameMode, era ?? (PLAYING.includes(mode) ? eraOf(level) : 1));
}

/** The window's size; on phones the tallest seen for its width, so that the
 *  keyboard and the browser's bars never draw it again */
function useSceneSize() {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const measure = () =>
      setSize((s) => {
        const w = window.innerWidth;
        const phone = document.documentElement.classList.contains("mobile");
        const h = phone && s.w === w ? Math.max(s.h, window.innerHeight) : window.innerHeight;
        return s.w === w && s.h === h ? s : { w, h };
      });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return size;
}

export default function PageScene({ scene }: { scene?: SceneId }) {
  const own = useScene();
  const id = scene ?? own;
  const { w, h } = useSceneSize();
  // The one before stays under the new one until it has faded in
  const [shown, setShown] = useState<SceneId[]>([id]);
  if (shown[shown.length - 1] !== id) setShown([...shown.filter((s) => s !== id).slice(-1), id]);

  useLayoutEffect(() => {
    const html = document.documentElement;
    const { top, bottom } = sceneOf(id);
    html.style.setProperty("--scene-top", top);
    html.style.setProperty("--scene-bottom", bottom);
    syncStatusBar();
  }, [id]);
  // (MODO LEXIO has its own colours, by a class on <html>)
  useEffect(() => {
    const seen = new MutationObserver(syncStatusBar);
    seen.observe(document.documentElement, { attributeFilter: ["class"] });
    return () => seen.disconnect();
  }, []);

  return createPortal(
    <div className="page-scene" aria-hidden="true">
      {shown.map((s, i) => (
        <SceneArt
          key={s}
          id={s}
          w={w}
          h={h}
          fades={i > 0}
          onShown={() => setShown((all) => (all[all.length - 1] === s ? [s] : all))}
        />
      ))}
    </div>,
    document.body,
  );
}

const SceneArt = memo(
  function SceneArt({ id, w, h, fades, onShown }: { id: SceneId; w: number; h: number; fades: boolean; onShown: () => void }) {
    // (our own drawing: nothing in it comes from outside)
    const __html = useMemo(() => sceneOf(id).draw(w, h, `scene-${id}`), [id, w, h]);
    return (
      <svg
        className={fades ? "is-new" : undefined}
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        onAnimationEnd={onShown}
        dangerouslySetInnerHTML={{ __html }}
      />
    );
  },
  (a, b) => a.id === b.id && a.w === b.w && a.h === b.h && a.fades === b.fades,
);
