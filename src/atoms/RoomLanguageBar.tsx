import { useTranslation } from "react-i18next";

import { savedLanguage, type Language } from "../i18n/config";
import { setTemporaryInterface, useRoomLanguage } from "../i18n/playLanguage";

/** Each button in the language it switches to (readable either way) */
const SEE_IN: Record<Language, string> = {
  en: "SEE THE ROOM IN ENGLISH",
  es: "VER LA SALA EN ESPAÑOL",
};
const BACK_TO: Record<Language, string> = {
  en: "BACK TO ENGLISH",
  es: "VOLVER A ESPAÑOL",
};

/**
 * Someone else's room in another language (players' waiting screen): its
 * words are in that language and the texts stay in the player's own. They
 * can read the room in its language for a while (until leaving it, or back
 * with the same button); their choice doesn't change.
 */
export default function RoomLanguageBar() {
  const { t, i18n } = useTranslation();
  const room = useRoomLanguage();
  const own = savedLanguage();
  if (!room || room === own) return null;
  const switched = i18n.language === room;

  return (
    <div className="room-language">
      <p className="room-language__text">{t(`room.languageNotice.${room}`)}</p>
      <button
        type="button"
        className="btn btn--xs btn--cream room-language__btn"
        lang={switched ? own : room}
        onClick={() => setTemporaryInterface(switched ? own : room)}
      >
        {switched ? BACK_TO[own] : SEE_IN[room]}
      </button>
    </div>
  );
}
