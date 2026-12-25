import { useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { GameModeId } from "../modes/types";
import useLivelyScenes from "../hooks/useLivelyScenes";
import useNoticesStore from "../store/useNoticesStore";
import { useOnline } from "../utils/online";
import type { OpenRoom } from "../store/useRejoinStore";
import FitText from "./FitText";
import { RejoinRow } from "./RejoinRoom";
import { ModeRow } from "./ModePicker";
import { MODE_SYMBOL } from "./modeSymbols";

/**
 * Phones, SALAS: everything to play in a group. An open invite first, then
 * joining with a code, then the modes to make a room of.
 */
export default function RoomsHome({
  field,
  error,
  joining,
  onJoin,
  onBack,
  onCreate,
}: {
  /** The code's field (shared with FIESTA's menu) */
  field: ReactNode;
  error: string | null;
  joining: boolean;
  onJoin: () => void;
  /** To the room it was in (still open) */
  onBack: (room: OpenRoom) => void;
  onCreate: (mode: GameModeId) => void;
}) {
  const { t } = useTranslation();
  const online = useOnline();
  const listRef = useRef<HTMLDivElement>(null);
  useLivelyScenes(listRef);
  const invite = useNoticesStore((s) =>
    s.notices?.find((n) => n.kind === "room_invite" && n.open && n.room_code),
  );
  const requestJoin = useNoticesStore((s) => s.requestJoin);
  const inviteMode = (invite?.game_mode ?? "infinite") as GameModeId;

  return (
    <div className="rooms-home">
      <h2 className="mode-picker__title">{t("home.rooms.title")}</h2>
      {online && <RejoinRow busy={joining} onBack={onBack} />}
      {invite && online && (
        <button
          type="button"
          className={`home-row is-highlight home-mode--${inviteMode}`}
          onClick={() => requestJoin(invite.room_code)}
        >
          <span className="home-row__icon" aria-hidden="true">
            {MODE_SYMBOL[inviteMode]}
          </span>
          <span className="home-row__text">
            <span className="home-row__name">
              <FitText>{t("home.rooms.invite", { name: invite.actor_name ?? "?" })}</FitText>
            </span>
            <span className="home-row__desc">
              {t("home.rooms.inviteTo", { mode: t(`modes.${inviteMode}`) })}
            </span>
          </span>
          <span className="home-row__action">{t("home.rooms.enter")}</span>
        </button>
      )}
      <div className="rooms-home__join">
        <span className={`rooms-home__label ${error ? "is-error" : ""}`} role={error ? "alert" : undefined}>
          {error ?? t(online ? "home.rooms.haveCode" : "offline.roomsNeedConnection")}
        </span>
        {field}
        <button type="button" className="btn btn--win w100" disabled={!online || joining} onClick={onJoin}>
          {t("home.rooms.join")}
        </button>
      </div>
      <span className="rooms-home__label rooms-home__label--center">{t("home.rooms.create")}</span>
      <div ref={listRef} className="mode-picker__list">
        {(["fiesta", "arcade", "babel", "sprint"] as GameModeId[]).map((m) => (
          <ModeRow
            key={m}
            mode={m}
            desc={t(`home.short.${m}`)}
            offline={!online}
            onClick={() => onCreate(m)}
          />
        ))}
      </div>
    </div>
  );
}
