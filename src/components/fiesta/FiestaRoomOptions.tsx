/**
 * FIESTA's options: which games (together, everyone against everyone, or a
 * mix) and how many. Picked on the mode screen; the room can change them
 * from its settings button (a modal).
 */
import { useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import closeIcon from "../../assets/close.svg";
import SegmentedTabs from "../../atoms/SegmentedTabs";
import useFiestaStore, { FIESTA_MAX_PLAYERS } from "../../store/useFiestaStore";
import useGameStore from "../../store/useGameStore";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { sanitizePlayerName } from "../../utils";
import { ALL_GAMES, FIESTA_CHOOSES, FIESTA_COUNTS, MIN_CUSTOM_GAMES, type FiestaCount, type FiestaList } from "../../modes/fiesta/types";
import { LONG_GAMES, SHORT_GAMES, partySize } from "../../modes/fiesta/catalog";
import FiestaGamePicker from "./FiestaGamePicker";

const LISTS: FiestaList[] = ["juntos", "todos", "mezcla", "custom"];
/** About how long a game takes, roulette and rules included (minutes) */
const MIN_PER_GAME = 1.4;

/** This device's party goes without a main screen */
const usePhones = () => useGameStore((s) => s.hostPlays);
/** Players in the room now (0: no room yet, or nobody in) */
const useJoined = () => {
  const guests = useRoomRealtimeStore((s) => s.players.filter((p) => p.role !== "host").length);
  const phones = usePhones();
  // (without a main screen, whoever creates it plays too)
  return guests && phones ? guests + 1 : guests;
};

export default function FiestaOptions({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  const list = useFiestaStore((s) => s.list);
  const picked = useFiestaStore((s) => s.picked);
  const choose = useFiestaStore((s) => s.choose);
  const count = useFiestaStore((s) => s.count);
  const joined = useJoined();
  const phones = usePhones();
  const games = partySize(count, list, picked, joined || undefined, phones);
  const maxPlayers = useFiestaStore((s) => s.maxPlayers);
  const setOptions = useFiestaStore((s) => s.setOptions);
  // Custom: its picker (opens by itself when there aren't enough games yet)
  const [picking, setPicking] = useState(false);
  const pickList = (key: FiestaList) => {
    if (key === "custom" && picked.length < MIN_CUSTOM_GAMES) setPicking(true);
    else setOptions({ list: key });
  };
  return (
    <div className={`fiesta-settings ${className}`}>
      <section className="babel-panel babel-panel--pink">
        <h2 className="babel-panel__label">{t("fiesta.room.list")}</h2>
        <SegmentedTabs
          className="fiesta-lists"
          tabs={LISTS.map((key) => ({ key, label: t(`fiesta.room.lists.${key}`) }))}
          active={list}
          onChange={pickList}
        />
        {list === "custom" ? (
          <div className="fiesta-custom-row">
            <small>{t("fiesta.room.picker.count", { n: picked.length, count: picked.length })}</small>
            <button type="button" className="btn btn--xs btn--ghost" onClick={() => setPicking(true)}>
              {t("fiesta.room.picker.change")}
            </button>
          </div>
        ) : (
          <small>
            {t(`fiesta.room.listHint.${list}`)}
            {phones && ` · ${t("fiesta.room.noTvGames")}`}
          </small>
        )}
      </section>
      {picking && (
        <FiestaGamePicker
          initial={picked}
          phones={phones}
          onCancel={() => setPicking(false)}
          onDone={(games) => {
            setOptions({ list: "custom", picked: games });
            setPicking(false);
          }}
        />
      )}
      <section className="babel-panel babel-panel--pink">
        <h2 className="babel-panel__label">{t("fiesta.room.choose")}</h2>
        <SegmentedTabs
          tabs={FIESTA_CHOOSES.map((key) => ({ key, label: t(`fiesta.room.chooses.${key}`) }))}
          active={choose}
          onChange={(key) => setOptions({ choose: key })}
        />
        <small>{t(`fiesta.room.chooseHint.${choose}`)}</small>
      </section>
      <section className="babel-panel babel-panel--pink">
        <h2 className="babel-panel__label">{t("fiesta.room.count")}</h2>
        <SegmentedTabs
          tabs={FIESTA_COUNTS.map((n) => ({ key: String(n), label: n === ALL_GAMES ? t("fiesta.room.allGames") : String(n) }))}
          active={String(count)}
          onChange={(key) => setOptions({ count: Number(key) as FiestaCount })}
        />
        <small>
          {t(count === ALL_GAMES ? "fiesta.room.allHint" : "fiesta.room.countHint", {
            n: Math.round(games * MIN_PER_GAME),
            games,
          })}
        </small>
      </section>
      <section className="babel-panel babel-panel--pink fiesta-settings__size">
        <h2 className="babel-panel__label">{t("fiesta.room.size")}</h2>
        <SegmentedTabs
          tabs={FIESTA_MAX_PLAYERS.map((n) => ({ key: String(n), label: String(n) }))}
          active={String(maxPlayers)}
          onChange={(key) => setOptions({ maxPlayers: Number(key) })}
        />
        <small>{t("fiesta.room.sizeHint", { n: maxPlayers })}</small>
      </section>
    </div>
  );
}

/** The group's name (optional): the TV and the room show it */
export function FiestaGroupField() {
  const { t } = useTranslation();
  const groupName = useGameStore((s) => s.groupName);
  const setGroupName = useGameStore((s) => s.setGroupName);
  return (
    <label className="fiesta-group-field">
      <span className="fiesta-group-field__label">{t("fiesta.room.group")}</span>
      <input
        type="text"
        className="fiesta-settings__input"
        placeholder={t("fiesta.room.groupPlaceholder")}
        value={groupName}
        maxLength={12}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => setGroupName(sanitizePlayerName(e.target.value))}
      />
    </label>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
    </svg>
  );
}

/** The room (host): what was picked, and a button to change it */
export function FiestaRoomSettings() {
  const { t } = useTranslation();
  const list = useFiestaStore((s) => s.list);
  const picked = useFiestaStore((s) => s.picked);
  const choose = useFiestaStore((s) => s.choose);
  const count = useFiestaStore((s) => s.count);
  const maxPlayers = useFiestaStore((s) => s.maxPlayers);
  const joined = useJoined();
  const phones = usePhones();
  const roomName = useRoomRealtimeStore((s) => s.room?.name || "");
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="fiesta-room-summary">
        {roomName && <span className="fiesta-tag fiesta-tag--hot">{roomName}</span>}
        <span className="fiesta-tag fiesta-tag--pink">
          {t(`fiesta.room.lists.${list}`)}
          {list === "custom" && ` · ${picked.length}`}
        </span>
        <span className="fiesta-tag">{t("fiesta.room.games", { n: partySize(count, list, picked, joined || undefined, phones) })}</span>
        <span className="fiesta-tag">{t(`fiesta.room.chooses.${choose}`)}</span>
        <span className={`fiesta-tag ${joined > maxPlayers ? "fiesta-tag--pink" : ""}`}>
          {t("fiesta.room.players", { n: joined, total: maxPlayers })}
        </span>
        <button type="button" className="btn btn--sm btn--ghost fiesta-settings-btn" onClick={() => setOpen(true)}>
          <GearIcon />
          {t("fiesta.room.settings")}
        </button>
      </div>
      {open &&
        createPortal(
          <div className="modal open" onClick={() => setOpen(false)} role="presentation">
            <div
              className="modal__content fiesta-settings-modal"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={t("fiesta.room.settingsTitle")}
            >
              <button
                type="button"
                className="modal__close btn btn--lost btn--xs"
                onClick={() => setOpen(false)}
                aria-label={t("common.close")}
              >
                <img src={closeIcon} alt="close" width={16} height={16} />
              </button>
              <h2 className="screen-ribbon screen-ribbon--pink">{t("fiesta.room.settingsTitle")}</h2>
              <FiestaOptions className="fiesta-settings--stack" />
              <button type="button" className="btn btn--lose" onClick={() => setOpen(false)}>
                {t("fiesta.room.done")}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/**
 * Joining a party from a computer: the right side of the mode screen (where
 * creating one shows its options) tells how it's played from this device
 */
export function FiestaJoinHelp() {
  const { t } = useTranslation();
  const chips = (ids: readonly string[]) => (
    <div className="fiesta-join-help__games">
      {ids.map((id) => (
        <span key={id} className="btn btn--deco btn--xs btn--lose">
          {t(`fiesta.games.${id}.name`)}
        </span>
      ))}
    </div>
  );
  return (
    <div className="fiesta-join-help">
      <h3 className="fiesta-home-options__title">{t("fiesta.home.joinTitle")}</h3>
      <section className="babel-panel babel-panel--pink fiesta-join-help__steps">
        <h2 className="babel-panel__label">{t("fiesta.home.joinSteps")}</h2>
        {[1, 2, 3].map((n) => (
          <p key={n}>
            <span className="btn btn--deco btn--xs btn--lose">{n}</span>
            {t(`fiesta.home.joinStep.${n}`)}
          </p>
        ))}
      </section>
      <section className="babel-panel babel-panel--pink">
        <h2 className="babel-panel__label">{t("fiesta.home.joinGames")}</h2>
        {chips(SHORT_GAMES)}
        {chips(LONG_GAMES)}
      </section>
    </div>
  );
}

/**
 * Phones, before creating a party: this phone would be the screen everyone
 * watches (and its owner doesn't play). Fine on a TV (screen mirroring) or a
 * tablet; most of the time, though, the player meant to join one.
 */
export function FiestaPhoneHostModal({
  open,
  onCreate,
  onPhones,
  onJoin,
  onClose,
}: {
  open: boolean;
  onCreate: () => void;
  /** Without a main screen: this phone plays too */
  onPhones: () => void;
  onJoin: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  if (!open) return null;
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content fiesta-host-warn"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("fiesta.home.phoneHost.title")}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={onClose}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="" width={16} height={16} />
        </button>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="fiesta-tv-icon fiesta-host-warn__icon">
          <rect x="2.5" y="4" width="19" height="13" rx="2.5" />
          <path d="M8 21h8M12 17v4" />
        </svg>
        <h2 className="fiesta-host-warn__title">{t("fiesta.home.phoneHost.title")}</h2>
        <p>{t("fiesta.home.phoneHost.text")}</p>
        <p className="fiesta-host-warn__tip">{t("fiesta.home.phoneHost.tip")}</p>
        <div className="fiesta-host-warn__actions">
          <button type="button" className="btn w100" onClick={onJoin}>
            {t("fiesta.home.phoneHost.join")}
          </button>
          <button type="button" className="btn btn--win w100" onClick={onPhones}>
            {t("fiesta.home.phoneHost.phones")}
          </button>
          <button type="button" className="btn btn--lose w100" onClick={onCreate}>
            {t("fiesta.home.phoneHost.create")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
