import { useTranslation } from "react-i18next";

import { ruleParams, type EraRuleId, type EraRuleKind, type EraRules } from "../modes/arcade/eraRules";
import { useGroupSize } from "../modes/groupGoal";

/** The era's rules in short: a chip each (the era's strip, the HUD); `icons`
 *  only shows how many of each kind, one chip «2 ▲» and one «2 ▼» (the
 *  names on hover) */
export default function EraRuleChips({ rules, icons = false }: { rules: EraRules; icons?: boolean }) {
  const { t } = useTranslation();
  const groupSize = useGroupSize();
  if (icons) {
    const group = (ids: EraRuleId[], kind: EraRuleKind) =>
      ids.length > 0 && (
        <span
          key={kind}
          className={`arcade-rule-chip arcade-rule-chip--${kind}`}
          title={ids.map((id) => `${t(`arcade.rules.${id}.name`)}: ${t(`arcade.rules.${id}.desc`, ruleParams(groupSize))}`).join("\n")}
          aria-label={ids.map((id) => t(`arcade.rules.${id}.name`)).join(", ")}
        >
          {ids.length}
          <span aria-hidden="true">{kind === "good" ? "▲" : "▼"}</span>
        </span>
      );
    return (
      <span className="arcade-rule-chips arcade-rule-chips--icons">
        {group(rules.good, "good")}
        {group(rules.bad, "bad")}
      </span>
    );
  }
  const chip = (id: EraRuleId, kind: EraRuleKind) => (
    <span
      key={id}
      className={`arcade-rule-chip arcade-rule-chip--${kind}`}
      title={`${t(`arcade.rules.${id}.name`)}: ${t(`arcade.rules.${id}.desc`, ruleParams(groupSize))}`}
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
