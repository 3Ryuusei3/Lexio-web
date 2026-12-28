/**
 * The sky behind the drawn tower: its boss's (scenes/babelSkies). None yet
 * (an old run): the box's own purple one, from the styles. As big as its box.
 */
import { memo, useId, useLayoutEffect, useMemo, useRef, useState } from "react";

import { BABEL_SKIES, nearSky } from "../scenes/babelSkies";
import useBabelStore from "../store/useBabelStore";

export default memo(function BabelSky() {
  const bossId = useBabelStore((s) => s.bossId);
  const own = bossId && bossId in BABEL_SKIES ? bossId : null;
  const id = `sky${useId().replace(/\W/g, "")}`;
  const ref = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  const { w, h } = size;
  // (our own drawing: nothing in it comes from outside)
  const __html = useMemo(() => (own && w && h ? nearSky(own, w, h, id) : ""), [own, w, h, id]);
  return (
    <span ref={ref} className="babel-sky" aria-hidden="true">
      {__html && <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} dangerouslySetInnerHTML={{ __html }} />}
    </span>
  );
});
