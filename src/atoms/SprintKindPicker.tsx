import { useTranslation } from "react-i18next";

import useSprintStore, { type SprintRoomKind } from "../store/useSprintStore";

const KINDS: SprintRoomKind[] = ["versus", "coop"];

/**
 * SPRINT in a room: each for themselves or all on the same board. Picked
 * creating it (`row` on phones: one more line of its options; no `note`: what
 * it means is the menu's text) and still in its waiting room, with what it means under it.
 */
export default function SprintKindPicker({ row = false, note = true }: { row?: boolean; note?: boolean }) {
  const { t } = useTranslation();
  const kind = useSprintStore((s) => s.roomKind);
  const setKind = useSprintStore((s) => s.setRoomKind);
  const options = KINDS.map((k) => (
    <button
      key={k}
      type="button"
      role="radio"
      aria-checked={kind === k}
      className={`room-lang-picker__option ${kind === k ? "is-active" : ""}`}
      onClick={() => setKind(k)}
    >
      {t(`sprint.kinds.${k}`)}
    </button>
  ));
  if (row) {
    return (
      <div className="room-lang-picker" role="radiogroup" aria-label={t("sprint.kindLabel")}>
        <span className="room-lang-picker__label">{t("sprint.kindLabel")}</span>
        <div className="room-lang-picker__options">{options}</div>
      </div>
    );
  }
  return (
    <div className="sprint-kind">
      <div className="sprint-kind__options" role="radiogroup" aria-label={t("sprint.kindLabel")}>
        {options}
      </div>
      {note && <small>{t(`sprint.kindDesc.${kind}`)}</small>}
    </div>
  );
}
