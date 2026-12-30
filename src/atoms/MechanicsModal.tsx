import { Dispatch, SetStateAction, useState } from "react";
import { useTranslation } from "react-i18next";
import { getMechanicInfo } from "../constant/mechanics";
import RuleWindow from "./RuleWindow";

interface MechanicsModalProps {
  isOpen: boolean;
  setModalOpen: Dispatch<SetStateAction<boolean>>;
  mechanicType: string;
  /** The challenges beside it, itself too: arrows go from one to another */
  among?: string[];
  onSelect?: (mechanicType: string) => void;
}

/**
 * A challenge's card (fake, hidden, dark…): its chip, an example with the
 * game's tiles, and three short rows: what it does, how to spot it and when
 * it is revealed. Same name as the chip that opened it. On a phone, a drawer.
 */
export default function MechanicsModal({ isOpen, setModalOpen, mechanicType, among, onSelect }: MechanicsModalProps) {
  const { t } = useTranslation();
  const info = getMechanicInfo(mechanicType);
  if (!isOpen || !info) return null;
  return (
    <RuleWindow
      name={t(`mechanicInfo.${info.key}.name`)}
      over={<MechanicChip id={info.key} />}
      onClose={() => setModalOpen(false)}
      pages={
        among && onSelect
          ? {
              labels: among.map((k) => t(`mechanicInfo.${k}.name`)),
              at: Math.max(0, among.indexOf(mechanicType)),
              onGo: (i) => onSelect(among[i]),
            }
          : undefined
      }
    >
      <MechanicCardBody key={info.key} id={info.key} />
    </RuleWindow>
  );
}

export function MechanicChip({ id }: { id: string }) {
  const { t } = useTranslation();
  return <span className={`howto-chip howto-chip--${id}`}>{t(`mechanicChips.${id}.short`)}</span>;
}

/** What its window holds under its name */
export function MechanicCardBody({ id }: { id: string }) {
  const { t } = useTranslation();
  // REVELAR: the example as it looks once the challenge is revealed
  const [revealed, setRevealed] = useState(false);
  const info = getMechanicInfo(id);
  if (!info) return null;
  const k = info.key;
  return (
    <>
      <div
        key={revealed ? "revealed" : "hidden"}
        className={`mechanic-card__example ${revealed ? "is-revealed" : ""}`}
      >
        {revealed && info.revealed ? info.revealed : info.example}
      </div>
      {info.revealed && (
        <button
          type="button"
          className={`btn btn--xs mechanic-card__reveal ${revealed ? "is-on" : ""}`}
          onClick={() => setRevealed((r) => !r)}
          aria-pressed={revealed}
        >
          {revealed ? t("mechanicInfo.hide") : t("mechanicInfo.reveal")}
        </button>
      )}
      {/* Short: what it does (big) and when it goes away (small); the
          example above shows how it looks */}
      <p className="mechanic-card__what">{t(`mechanicInfo.${k}.what`)}</p>
      <p className="mechanic-card__when">
        <small>{t("mechanicInfo.when")}</small> {t(`mechanicInfo.${k}.when`)}
      </p>
    </>
  );
}
