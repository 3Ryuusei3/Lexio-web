import { useTranslation } from "react-i18next";

import { fmtMultiplier } from "../../modes/arcade/lexio";

/**
 * The LEXIO bar (modes/arcade/lexio): what the field is filled with, and its
 * two marks over the field's top edge, ×2 and ×3. In SÚPER LEXIO its stripes
 * sweep over the whole field, and only the ×3 is left (asked for by the user).
 * Until SÚPER LEXIO, a thin line at its foot shows how long the next word has
 * for a COMBO (utils/lexioFx moves it). Also in «how to play».
 */
export default function LexioBar({
  fill,
  mark,
  steps,
  tier,
}: {
  /** 0–1: how full it is */
  fill: number;
  /** 0–1: where MODO LEXIO is */
  mark: number;
  steps: readonly [number, number];
  /** 1 MODO LEXIO, 2 SÚPER LEXIO, 0 neither */
  tier: number;
}) {
  const { i18n } = useTranslation();
  const at = `${(mark * 100).toFixed(2)}%`;
  return (
    <>
      <span className="lexio-bar" aria-hidden="true">
        <i className="lexio-bar__fill" style={{ width: `${(fill * 100).toFixed(1)}%` }} />
        <i className="lexio-bar__super" style={{ width: tier >= 2 ? "100%" : 0 }} />
        {tier < 2 && <i className="lexio-bar__notch" style={{ left: at }} />}
        <i className="lexio-bar__shine" />
        <i className="lexio-bar__quick" />
      </span>
      {tier < 2 && (
        <b className={`lexio-tag ${tier === 1 ? "is-lit" : ""}`} data-lexio-tag={1} style={{ left: at }} aria-hidden="true">
          ×{fmtMultiplier(steps[0], i18n.language)}
        </b>
      )}
      <b className={`lexio-tag lexio-tag--super ${tier >= 2 ? "is-lit" : ""}`} data-lexio-tag={2} aria-hidden="true">
        ×{fmtMultiplier(steps[1], i18n.language)}
      </b>
    </>
  );
}
