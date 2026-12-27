/**
 * The party's options, any time during it: how the games come out, who lost
 * the connection, and ending it before its last game. On the main screen and
 * on the phone with the remote (and, without a main screen, on the host's).
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import closeIcon from "../../assets/close.svg";
import FitText from "../../atoms/FitText";
import SegmentedTabs from "../../atoms/SegmentedTabs";
import { isPlayerOnline, useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { controlFiesta } from "../../modes/fiesta/controller";
import { isFiestaHost, sendFiestaAction } from "../../modes/fiesta/room";
import { FIESTA_CHOOSES, type FiestaControl, type FiestaPlayer } from "../../modes/fiesta/types";
import useFiestaStore from "../../store/useFiestaStore";
import useGameStore from "../../store/useGameStore";
import { PlayerTile, useMe } from "./parts";

/** Straight into the party on the host's device; asked for from a phone */
export const controlParty = (action: FiestaControl) => (isFiestaHost() ? controlFiesta(action) : sendFiestaAction(action));

/** This device can change how the party goes */
export function useCanControl(): boolean {
  const me = useMe();
  const host = useGameStore((s) => s.role === "host");
  return useFiestaStore((s) => host || (!!me && s.captain === me.id));
}

/** Players of the party who aren't connected (nobody, until the room says) */
export function useOffline(): FiestaPlayer[] {
  const players = useFiestaStore((s) => s.players);
  const room = useRoomRealtimeStore();
  if (room.connection !== "connected" || !Object.keys(room.online).length) return [];
  return players.filter((p) => {
    const there = room.players.find((q) => q.id === p.id);
    return there && !isPlayerOnline(room, there);
  });
}

export function FiestaOptionsButton({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const can = useCanControl();
  if (!can) return null;
  return (
    <>
      <button type="button" className={`btn btn--xs btn--ghost ${className}`} onClick={() => setOpen(true)}>
        {t("fiesta.options.open")}
      </button>
      {open && <FiestaOptions onClose={() => setOpen(false)} />}
    </>
  );
}

export function FiestaOptions({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const choose = useFiestaStore((s) => s.choose);
  const bench = useFiestaStore((s) => s.bench);
  const played = useFiestaStore((s) => s.history.length);
  const halfway = useFiestaStore((s) => s.phase === "order" || s.phase === "play" || s.phase === "result");
  const over = useFiestaStore((s) => s.phase === "podium" || s.phase === "idle");
  const offline = useOffline();
  const missing = offline.length + (bench?.length ?? 0);
  const [ending, setEnding] = useState(false);
  // (it ended from the other screen)
  useEffect(() => {
    if (over) onClose();
  }, [over, onClose]);
  // On the host's keyboard Enter moves the party on: not behind this window
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Enter" || e.key === " ") e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  const end = (save: boolean) => {
    controlParty({ type: "endParty", save });
    onClose();
  };
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className={`modal__content fiesta-settings-modal fiesta-party-options ${missing > 3 && !ending ? "is-many" : ""}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("fiesta.options.title")}
      >
        <button type="button" className="modal__close btn btn--lost btn--xs" onClick={onClose} aria-label={t("common.close")}>
          <img src={closeIcon} alt="close" width={16} height={16} />
        </button>
        <h2 className="screen-ribbon screen-ribbon--pink">{t(ending ? "fiesta.options.end" : "fiesta.options.title")}</h2>
        {ending ? (
          <>
            <p className="fiesta-party-options__note">
              {t(played ? "fiesta.options.endNote" : "fiesta.options.endNone", { count: played })}
              {halfway && ` ${t("fiesta.options.halfway")}`}
            </p>
            {played > 0 && (
              <button type="button" className="btn btn--sta" onClick={() => end(true)}>
                {t("fiesta.options.endSave")}
              </button>
            )}
            <button type="button" className="btn btn--lose" onClick={() => end(false)}>
              {t(played ? "fiesta.options.endDiscard" : "fiesta.options.end")}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setEnding(false)}>
              {t("fiesta.options.keep")}
            </button>
          </>
        ) : (
          <>
            <section className="babel-panel babel-panel--pink">
              <h3 className="babel-panel__label">{t("fiesta.room.choose")}</h3>
              <SegmentedTabs
                tabs={FIESTA_CHOOSES.map((k) => ({ key: k, label: t(`fiesta.room.chooses.${k}`) }))}
                active={choose}
                onChange={(k) => controlParty({ type: "setChoose", choose: k })}
              />
              <small>{t(`fiesta.room.chooseHint.${choose}`)}</small>
            </section>
            <section className="babel-panel babel-panel--pink">
              <h3 className="babel-panel__label">{t("fiesta.options.players")}</h3>
              {missing > 0 && (
              <div className="fiesta-party-options__list">
                {offline.map((p) => (
                  <div key={p.id} className="fiesta-party-options__player">
                    <PlayerTile player={p} />
                    <FitText className="fiesta-name">{p.name}</FitText>
                    <button type="button" className="btn btn--xs btn--lose" onClick={() => controlParty({ type: "bench", id: p.id })}>
                      {t("fiesta.options.goOnShort")}
                    </button>
                  </div>
                ))}
                {(bench ?? []).map((p) => (
                  <div key={p.id} className="fiesta-party-options__player is-out">
                    <PlayerTile player={p} />
                    <FitText className="fiesta-name">{p.name}</FitText>
                    <small>{t("fiesta.options.out")}</small>
                  </div>
                ))}
              </div>
              )}
              <small>{t(missing ? "fiesta.options.playersNote" : "fiesta.options.allHere")}</small>
            </section>
            <button type="button" className="btn btn--ghost" onClick={() => setEnding(true)}>
              {t("fiesta.options.end")}
            </button>
            <button type="button" className="btn btn--lose" onClick={onClose}>
              {t("fiesta.room.done")}
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** A blink of the network isn't worth telling */
const OFFLINE_MS = 6000;

/** Someone has lost the connection: go on without them, at one tap (the main
 *  screen and whoever has the remote; closed, it's still in the options) */
export function OfflineNotice() {
  const { t } = useTranslation();
  const can = useCanControl();
  const offline = useOffline();
  const [closed, setClosed] = useState<number[]>([]);
  const alone = useFiestaStore((s) => s.players.length < 2);
  const who = offline.find((p) => !closed.includes(p.id));
  const id = who?.id;
  const [late, setLate] = useState<number | null>(null);
  useEffect(() => {
    if (id === undefined) return setLate(null);
    const timer = setTimeout(() => setLate(id), OFFLINE_MS);
    return () => clearTimeout(timer);
  }, [id]);
  // (back again: next time it's told again)
  const gone = offline.map((p) => p.id).join();
  useEffect(() => setClosed((c) => (c.some((k) => !gone.split(",").includes(String(k))) ? c.filter((k) => gone.split(",").includes(String(k))) : c)), [gone]);
  if (!can || alone || !who || late !== who.id) return null;
  return (
    <div className="fiesta-offline" role="alert">
      <PlayerTile player={who} />
      <FitText className="fiesta-name">{t("fiesta.options.lost", { name: who.name })}</FitText>
      <button type="button" className="btn btn--xs btn--lose" onClick={() => controlParty({ type: "bench", id: who.id })}>
        {t("fiesta.options.goOn")}
      </button>
      <button
        type="button"
        className="btn btn--xs btn--ghost fiesta-offline__close"
        aria-label={t("common.close")}
        onClick={() => setClosed((c) => [...c, who.id])}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    </div>
  );
}
