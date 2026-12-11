import { useTranslation } from "react-i18next";

import type { EraRuleId, EraRuleKind, EraRules } from "../modes/arcade/eraRules";

/** The era's rules in short: a chip each (the era's strip, the HUD); `icons`
 *  only shows how many of each kind, one chip «2 ▲» and one «2 ▼» (the
 *  names on hover) */
export default function EraRuleChips({ rules, icons = false }: { rules: EraRules; icons?: boolean }) {
  const { t } = useTranslation();
  if (icons) {
    const group = (ids: EraRuleId[], kind: EraRuleKind) =>
      ids.length > 0 && (
        <span
          key={kind}
          className={`arcade-rule-chip arcade-rule-chip--${kind}`}
          title={ids.map((id) => `${t(`arcade.rules.${id}.name`)}: ${t(`arcade.rules.${id}.desc`)}`).join("\n")}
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

/** An era's first level: its name and rules, with what each one does, on
 *  the countdown before the board (nothing covers the board or its time) */
export function EraIntro({ era, infinite, rules }: { era: number; infinite: boolean; rules: EraRules }) {
  const { t } = useTranslation();
  // Two columns, for and against: each rule a small card (its name, one
  // line of what it does) that pops in after the one before
  let n = 0;
  const col = (kind: EraRuleKind, ids: EraRuleId[]) =>
    ids.length > 0 && (
      <ul className={`arcade-era-intro__col arcade-era-intro__col--${kind}`}>
        <li className="arcade-era-intro__head" aria-hidden="true">
          {kind === "good" ? "▲" : "▼"} {t(kind === "good" ? "arcade.rulesFor" : "arcade.rulesAgainst")}
        </li>
        {ids.map((id) => (
          <li key={id} className="arcade-era-intro__card" style={{ "--i": n++ } as React.CSSProperties}>
            <b>{t(`arcade.rules.${id}.name`)}</b>
            <small>{t(`arcade.rules.${id}.desc`)}</small>
          </li>
        ))}
      </ul>
    );
  return (
    <div className="arcade-era-intro" role="status">
      <span className="arcade-era-intro__name">{infinite ? t("arcade.eraInfinite", { era }) : t("arcade.era", { era })}</span>
      <div className={`arcade-era-intro__cols ${rules.bad.length && rules.good.length ? "is-two" : ""}`}>
        {col("good", rules.good)}
        {col("bad", rules.bad)}
      </div>
    </div>
  );
}
