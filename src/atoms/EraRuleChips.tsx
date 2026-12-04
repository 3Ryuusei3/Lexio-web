import { useTranslation } from "react-i18next";

import type { EraRuleId, EraRuleKind, EraRules } from "../modes/arcade/eraRules";

/** The era's rules in short: a chip each (the era's strip, the HUD); `icons`
 *  only shows ▲ / ▼ (the name on hover) */
export default function EraRuleChips({ rules, icons = false }: { rules: EraRules; icons?: boolean }) {
  const { t } = useTranslation();
  const chip = (id: EraRuleId, kind: EraRuleKind) => (
    <span
      key={id}
      className={`arcade-rule-chip arcade-rule-chip--${kind}`}
      title={`${t(`arcade.rules.${id}.name`)}: ${t(`arcade.rules.${id}.desc`)}`}
      aria-label={icons ? t(`arcade.rules.${id}.name`) : undefined}
    >
      <span aria-hidden="true">{kind === "good" ? "▲" : "▼"}</span>
      {!icons && t(`arcade.rules.${id}.name`)}
    </span>
  );
  return (
    <span className={`arcade-rule-chips ${icons ? "arcade-rule-chips--icons" : ""}`}>
      {rules.good.map((id) => chip(id, "good"))}
      {rules.bad.map((id) => chip(id, "bad"))}
    </span>
  );
}

/** The first level of an era: its name and rules over the board for a few
 *  seconds (they go by themselves) */
export function EraIntro({ era, infinite, rules }: { era: number; infinite: boolean; rules: EraRules }) {
  const { t } = useTranslation();
  return (
    <div className="arcade-era-intro" role="status">
      <span className="arcade-era-intro__name">{infinite ? t("arcade.eraInfinite") : t("arcade.era", { era })}</span>
      <EraRuleChips rules={rules} />
    </div>
  );
}
