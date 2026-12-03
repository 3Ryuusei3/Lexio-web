/** "Cómo jugar" for FIESTA (HowToPlayModal's slides) */
import { useTranslation } from "react-i18next";

import { MODE_SYMBOL } from "../../atoms/ModePicker";
import { LONG_GAMES, SHORT_GAMES } from "../../modes/fiesta/registry";

interface Slide {
  content: React.ReactNode;
}

export default function FiestaInstructions(): Slide[] {
  const { t } = useTranslation();
  const chips = (ids: string[]) => (
    <div className="instruction-points">
      {ids.map((id) => (
        <span key={id} className="btn btn--deco btn--xs btn--lose">
          {t(`fiesta.games.${id}.name`)}
        </span>
      ))}
    </div>
  );
  return [
    {
      content: (
        <>
          <span className="countdown__tile is-mode fiesta-howto__tile" aria-hidden="true">
            <span>{MODE_SYMBOL.fiesta}</span>
          </span>
          <h4 className="highlight">{t("howToPlay.fiesta.screens")}</h4>
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.fiesta.shorts")}</h4>
          {chips(SHORT_GAMES)}
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.fiesta.longs")}</h4>
          {chips(LONG_GAMES)}
        </>
      ),
    },
    {
      content: (
        <>
          <h4 className="highlight">{t("howToPlay.fiesta.lists")}</h4>
          <div className="instruction-points">
            <span className="btn btn--deco btn--xs">{t("fiesta.room.lists.juntos")}</span>
            <span className="btn btn--deco btn--xs">{t("fiesta.room.lists.todos")}</span>
            <span className="btn btn--deco btn--xs">{t("fiesta.room.lists.mezcla")}</span>
          </div>
        </>
      ),
    },
  ];
}
