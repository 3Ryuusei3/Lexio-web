/**
 * FIESTA, custom list: pick the games to play (at least MIN_CUSTOM_GAMES).
 * Every game with a line of what it is, whether it's short or long and how
 * it scores. Short and long ones still take turns in the party.
 */
import { useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import closeIcon from "../../assets/close.svg";
import { GAME_INFO, LONG_GAMES, SHORT_GAMES } from "../../modes/fiesta/catalog";
import { MIN_CUSTOM_GAMES, type FiestaGameId } from "../../modes/fiesta/types";

export default function FiestaGamePicker({
  initial,
  phones = false,
  onDone,
  onCancel,
}: {
  initial: FiestaGameId[];
  /** A party without a main screen: the games that need one can't be picked */
  phones?: boolean;
  onDone: (picked: FiestaGameId[]) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const can = (id: FiestaGameId) => !(phones && GAME_INFO[id].tv);
  const [picked, setPicked] = useState<FiestaGameId[]>(() => initial.filter((id) => can(id)));
  const enough = picked.length >= MIN_CUSTOM_GAMES;
  const toggle = (id: FiestaGameId) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const all = [...SHORT_GAMES, ...LONG_GAMES].filter(can);

  const group = (label: string, ids: FiestaGameId[]) => (
    <section className="fiesta-picker__group">
      <h3 className="fiesta-picker__kind">{label}</h3>
      <div className="fiesta-picker__grid">
        {ids.map((id) => {
          const on = picked.includes(id);
          const team = GAME_INFO[id].teams.length > 1 ? "both" : GAME_INFO[id].teams[0];
          const min = GAME_INFO[id].minPlayers;
          return (
            <button
              key={id}
              type="button"
              className={`fiesta-picker__game ${on ? "is-on" : ""}`}
              aria-pressed={on}
              disabled={!can(id)}
              onClick={() => toggle(id)}
            >
              <span className="fiesta-picker__check" aria-hidden="true">
                {on ? "✓" : ""}
              </span>
              <span className="fiesta-picker__body">
                <b>{t(`fiesta.games.${id}.name`)}</b>
                <small>{t(`fiesta.games.${id}.hint`)}</small>
                <i>
                  {t(can(id) ? `fiesta.room.picker.team.${team}` : "fiesta.room.picker.needsTv")}
                  {min && ` · ${t("fiesta.room.picker.fromPlayers", { n: min })}`}
                </i>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );

  return createPortal(
    <div className="modal open" onClick={onCancel} role="presentation">
      <div
        className="modal__content fiesta-picker"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("fiesta.room.picker.title")}
      >
        <button type="button" className="modal__close btn btn--lost btn--xs" onClick={onCancel} aria-label={t("common.close")}>
          <img src={closeIcon} alt="" width={16} height={16} />
        </button>
        <h2 className="screen-ribbon screen-ribbon--pink">{t("fiesta.room.picker.title")}</h2>
        <p className="fiesta-picker__lead">{t("fiesta.room.picker.lead", { n: MIN_CUSTOM_GAMES })}</p>
        <div className="fiesta-picker__quick">
          <button type="button" className="btn btn--xs btn--ghost" onClick={() => setPicked(all)}>
            {t("fiesta.room.picker.all")}
          </button>
          <button type="button" className="btn btn--xs btn--ghost" onClick={() => setPicked([])}>
            {t("fiesta.room.picker.none")}
          </button>
        </div>
        <div className="fiesta-picker__scroll">
          {group(t("fiesta.room.picker.shorts"), SHORT_GAMES)}
          {group(t("fiesta.room.picker.longs", phones ? { context: "phones" } : {}), LONG_GAMES)}
        </div>
        <div className="fiesta-picker__foot">
          <span className={`fiesta-picker__count ${enough ? "" : "is-short"}`}>
            {t("fiesta.room.picker.count", { n: picked.length, count: picked.length })}
          </span>
          <button type="button" className="btn btn--lose" disabled={!enough} onClick={() => onDone(picked)}>
            {enough ? t("fiesta.room.done") : t("fiesta.room.picker.min", { n: MIN_CUSTOM_GAMES })}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
