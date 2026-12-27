import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import type { EraRuleId } from "../../modes/arcade/eraRules";
import { eraRuleArt } from "../../modes/arcade/eraRuleArt";

/** A rule's drawing: it plays once, `delay` seconds after it shows up.
 *  `tight`: without the air over and under a row of letters (PISTAS…) */
export default function EraRuleArt({ id, delay = 0, tight = false }: { id: EraRuleId; delay?: number; tight?: boolean }) {
  const { t } = useTranslation();
  const same = t("arcade.ruleArtSame");
  // (our own drawing: nothing in it comes from outside)
  const __html = useMemo(() => eraRuleArt(id, same, delay), [id, same, delay]);
  return <svg className="era-rule-art" viewBox={tight ? "0 19 120 34" : "0 0 120 72"} aria-hidden="true" dangerouslySetInnerHTML={{ __html }} />;
}
