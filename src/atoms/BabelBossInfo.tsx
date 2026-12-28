import { useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import closeIcon from "../assets/close.svg";
import { ELITE_FLOORS } from "../modes/babel/floors";
import { BossTile } from "./BossIcon";
import { BOSS_BY_ID, BOSS_LIFE_SHARE, type BossId, type BossRules } from "../modes/babel/bosses";

/** Seconds, with the language's decimal comma / point */
const sec = (ms: number | undefined, lang: string) =>
  new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format((ms ?? 0) / 1000);

/** Each rule of a phase as a short line */
function useRuleLines() {
  const { t, i18n } = useTranslation();
  const s = (ms?: number) => sec(ms, i18n.language);
  return (r: BossRules, bossId?: BossId): string[] => {
    const lines: string[] = [];
    if (r.cooldownMs) lines.push(t("babel.bossInfo.rules.cooldown", { s: s(r.cooldownMs) }));
    // (El Apagón says how they light up again over its phases)
    if (r.dimEveryMs) lines.push(t(`babel.bossInfo.rules.${bossId === "blackout" ? "dim" : "dimUse"}`, { s: s(r.dimEveryMs) }));
    if (r.shuffleEveryMs) lines.push(t("babel.bossInfo.rules.shuffle", { s: s(r.shuffleEveryMs) }));
    if (r.stealEveryMs)
      lines.push(
        t("babel.bossInfo.rules.thief", {
          count: r.stealCount ?? 1,
          s: s(r.stealEveryMs),
          d: s(r.stealForMs),
        }),
      );
    if (r.stealWordMs) lines.push(t("babel.bossInfo.rules.stealWord", { s: s(r.stealWordMs) }));
    if (r.hideWordLengths) lines.push(t("babel.bossInfo.rules.fog"));
    if (r.eyeEveryMs)
      lines.push(t("babel.bossInfo.rules.eye", { s: s(r.eyeEveryMs), d: s(r.eyeForMs) }));
    if (r.guardAfter) lines.push(t("babel.bossInfo.rules.lengths", { count: r.guardAfter }));
    if (r.growEveryMs)
      lines.push(t("babel.bossInfo.rules.grow", { s: s(r.growEveryMs), p: r.growPct }));
    if (r.hangAlways) lines.push(t("babel.bossInfo.rules.hangAlways"));
    if (r.hangEveryMs) lines.push(t(`babel.bossInfo.rules.${r.hangRows ? "hangAll" : "hang"}`, { s: s(r.hangEveryMs), d: s(r.hangForMs) }));
    if (r.healOnWrongPct) lines.push(t("babel.bossInfo.rules.heal", { p: r.healOnWrongPct }));
    return lines;
  };
}

/** What a boss does: how to beat it and its three phases (now:
 *  highlighted). In its window, or as the screen before the fight */
export function BossInfoContent({ bossId, phase }: { bossId: BossId | string; phase?: number }) {
  const { t } = useTranslation();
  const ruleLines = useRuleLines();
  const boss = BOSS_BY_ID[bossId as BossId];
  if (!boss) return null;
  const ranges = ["100–66 %", "66–33 %", "33–0 %"];
  return (
    <>
      <BossTile bossId={boss.id} level={2} className="boss-info__tile" />
      <h2 className="boss-info__name">{t(`babel.bosses.${boss.id}.name`)}</h2>
      <p className="boss-info__desc">{t(`babel.bosses.${boss.id}.desc`)}</p>
      <p className="boss-info__how">{t("babel.bossInfo.how", { life: BOSS_LIFE_SHARE })}</p>
      <ol className="boss-info__phases">
        {boss.phases.map((rules, i) => (
          <li
            key={i}
            className={`boss-info__phase boss-info__phase--${i + 1} ${phase === i ? "is-now" : ""}`}
          >
            {/* Its number, big, in the phase's colour */}
            <span className="boss-info__num" aria-hidden="true">
              {i + 1}
            </span>
            <div className="boss-info__phase-body">
              <span className="boss-info__phase-head">
                <strong>{t("babel.phase", { n: i + 1 })}</strong>
                {phase === i && <em>{t("babel.bossInfo.now")}</em>}
              </span>
              {/* When: the part of its life bar it covers */}
              <span className="boss-info__life">
                <span className="boss-info__bar" aria-hidden="true">
                  <i style={{ left: `${[66, 33, 0][i]}%`, width: `${i === 0 ? 34 : 33}%` }} />
                </span>
                <small>
                  {t("babel.bossInfo.life")} {ranges[i]}
                </small>
              </span>
              <ul>
                {ruleLines(rules, boss.id).map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

export function BossInfoModal({
  bossId,
  open,
  onClose,
  phase,
}: {
  bossId: BossId | string;
  open: boolean;
  onClose: () => void;
  /** During the fight: the phase it is in */
  phase?: number;
}) {
  const { t } = useTranslation();
  const boss = BOSS_BY_ID[bossId as BossId];
  if (!open || !boss) return null;
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content boss-info"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t(`babel.bosses.${boss.id}.name`)}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={onClose}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="" width={16} height={16} />
        </button>
        <BossInfoContent bossId={bossId} phase={phase} />
        <button type="button" className="btn w100" onClick={onClose}>
          {t("babel.bossInfo.ok")}
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** Small "¿QUÉ HACE?" button that opens the boss's info */
export function BossInfoButton({
  bossId,
  className = "",
  label,
}: {
  bossId: BossId | string;
  className?: string;
  label?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`boss-info-btn ${className}`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen(true)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" />
        </svg>
        {label ?? t("babel.bossInfo.what")}
      </button>
      <BossInfoModal bossId={bossId} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** An elite floor's power: its name, what it does and whose it is */
export function EliteInfoContent({ bossId, tier }: { bossId: BossId | string; tier: number }) {
  const { t } = useTranslation();
  const boss = BOSS_BY_ID[bossId as BossId];
  if (!boss) return null;
  return (
    <>
      <BossTile bossId={boss.id} level={tier} className="boss-info__tile" />
      <span className="boss-info__kicker">{t("babel.ante.title", { floor: ELITE_FLOORS[tier] })}</span>
      <h2 className="boss-info__name boss-info__name--elite">{t(`babel.elite.names.${boss.id}.p${tier + 1}`)}</h2>
      {/* Only what it does on this floor (the reward and the boss it comes
          from were too much to read before starting) */}
      <ol className="boss-info__phases">
        <li className="boss-info__phase boss-info__phase--1">
          <span className="boss-info__num" aria-hidden="true">
            ★
          </span>
          <div className="boss-info__phase-body">
            <span className="boss-info__phase-head">
              <strong>{t("babel.elite.power")}</strong>
            </span>
            <ul>
              <li>{t(`babel.elite.powers.${boss.id}.p${tier + 1}`)}</li>
            </ul>
          </div>
        </li>
      </ol>
    </>
  );
}

/**
 * An elite floor's power: a part of the run's boss (its "esbirro"), what it
 * does here and that the boss does all of it on floor 10
 */
export function EliteInfoModal({
  bossId,
  tier,
  open,
  onClose,
}: {
  bossId: BossId | string;
  /** 0: the first elite (floor 4), 1: the second (floor 8) */
  tier: number;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const boss = BOSS_BY_ID[bossId as BossId];
  if (!open || !boss) return null;
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content boss-info boss-info--elite"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t(`babel.elite.names.${boss.id}.p${tier + 1}`)}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={onClose}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="" width={16} height={16} />
        </button>
        <EliteInfoContent bossId={bossId} tier={tier} />
        <button type="button" className="btn w100" onClick={onClose}>
          {t("babel.bossInfo.ok")}
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** "¿QUÉ HACE?" for an elite floor */
export function EliteInfoButton({ bossId, tier }: { bossId: BossId | string; tier: number }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="boss-info-btn"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen(true)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" />
        </svg>
        {t("babel.bossInfo.what")}
      </button>
      <EliteInfoModal bossId={bossId} tier={tier} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
