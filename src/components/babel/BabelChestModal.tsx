import { useEffect, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import { sfxAt } from "../../utils/sfx";
import BabelStage from "./BabelStage";

interface Props {
  /** Card the chest had (null: empty); undefined: closed */
  result: string | null | undefined;
  /** Changes for every new opening (the same card twice still replays) */
  resultKey?: number;
  onClose: () => void;
}

/** Its lid pops (as in the sound, and in babelMoments.scss) */
const OPEN_MS = 1400;

/** Mysterious chest: it rattles, harder and harder, its lid pops and the
 *  card comes up from inside; empty, only dust */
export default function BabelChestModal({ result, resultKey, onClose }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (result === undefined) return;
    setOpen(false);
    const id = setTimeout(() => setOpen(true), OPEN_MS);
    const quiet = sfxAt([0, "chest", { volume: 0.6 }], [OPEN_MS + 150, result ? "card" : "miss"]);
    return () => {
      clearTimeout(id);
      quiet();
    };
  }, [result, resultKey]);
  if (result === undefined) return null;

  return (
    <BabelStage
      key={resultKey}
      className="babel-chest"
      label={t("babel.shop.items.chest.name")}
      title={
        !open
          ? t("babel.chest.opening")
          : result
            ? t("babel.shop.chestWon", { card: t(`babel.cards.${result}.name`) })
            : t("babel.shop.chestEmpty")
      }
      tone={open && result ? "advantage" : "gold"}
      onClose={open ? onClose : undefined}
    >
      {/* (always as tall as with a card: nothing jumps, nor tells beforehand) */}
      <div className={`babel-chest__scene ${open ? "is-open" : ""} ${open && result ? "is-full" : ""}`}>
        {open && result && <span className="babel-chest__burst" aria-hidden="true" />}
        <div className="babel-chest__trunk" aria-hidden="true">
          <ChestBack />
        </div>
        {open && result && (
          <div className="babel-chest__card">
            <BabelCard cardId={result} variant="tall" />
          </div>
        )}
        <div className="babel-chest__trunk is-front" aria-hidden="true">
          <ChestFront />
          {open && !result && (
            <span className="babel-chest__dust">
              {[-2, -1, 0, 1, 2].map((x) => (
                <i key={x} style={{ "--x": x, "--late": Math.abs(x) } as CSSProperties} />
              ))}
            </span>
          )}
        </div>
      </div>
    </BabelStage>
  );
}

/** What is behind the card: the lid, once open, and the dark inside */
function ChestBack() {
  return (
    <svg viewBox="0 0 200 150">
      <ellipse className="babel-chest__ground" cx="100" cy="143" rx="98" ry="7" />
      <g className="babel-chest__lid-in">
        <path className="is-inside" d="M14 86 8 44Q8 20 34 20H166Q192 20 192 44L186 86Z" />
        <path className="is-seam" d="M42 24 46 84M158 24 154 84M100 22V84" />
      </g>
      <path className="is-dark" d="M12 78H188V100H12Z" />
      <ellipse className="babel-chest__glow" cx="100" cy="84" rx="82" ry="16" />
    </svg>
  );
}

/** What is before it: the trunk, and the lid while it is closed */
function ChestFront() {
  return (
    <svg viewBox="0 0 200 150">
      <path className="is-wood" d="M12 84H188V130Q188 143 175 143H25Q12 143 12 130Z" />
      <path className="is-seam" d="M15 104H185M15 124H185" />
      <path className="is-iron" d="M32 84H52V143H32ZM148 84H168V143H148Z" />
      <path className="is-iron" d="M84 84H116V102Q116 110 108 110H92Q84 110 84 102Z" />
      <g className="babel-chest__lid">
        <path className="is-lid" d="M6 86V54Q6 14 46 14H154Q194 14 194 54V86Z" />
        <path className="is-iron" d="M30 17Q40 14 50 14V86H30ZM150 14Q160 14 170 17V86H150Z" />
        <path className="is-iron" d="M6 72H194V86H6Z" />
        <path className="is-iron" d="M84 64H116V94Q116 104 106 104H94Q84 104 84 94Z" />
        <path className="is-hole" d="M100 73a6 6 0 0 1 3.4 11L105 94H95L96.6 84A6 6 0 0 1 100 73Z" />
      </g>
    </svg>
  );
}
