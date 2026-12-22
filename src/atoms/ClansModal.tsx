import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import useNoticesStore from "../store/useNoticesStore";
import { QRCodeSVG } from "qrcode.react";

import closeIcon from "../assets/close.svg";
import useMobileLayout from "../hooks/useMobileLayout";
import useNameStatus from "../hooks/useNameStatus";
import {
  ClanError,
  clanInviteUrl,
  createClan,
  editClan,
  getClanByCode,
  joinClan,
  kickClanMember,
  leaveClan,
  transferClan,
  updateClan,
  type Clan,
  type ClanColor,
  type InkColor,
  type ClanErrorKey,
} from "../services/clans";
import useAuthStore from "../store/useAuthStore";
import useClanStore from "../store/useClanStore";
import useGameStore from "../store/useGameStore";
import useUserSubview from "../store/useUserSubview";
import { isValidPlayerName, playerNameKey } from "../utils";
import useNameMessage from "../hooks/useNameMessage";
import { NameField, Note, Icon } from "./AccessModal";
import BabelPanel from "./BabelPanel";
import StatsPanel from "./StatsPanel";
import ClanEmblem from "./ClanEmblem";
import EditorForm from "./EditorForm";
import { IconCustomizer } from "./EmblemPicker";
import { CLAN_EMBLEMS } from "./clanGlyphs";
import { showToast } from "./Toast";

const errorKey = (e: unknown): ClanErrorKey =>
  e instanceof ClanError ? e.key : "generic";

/**
 * Clans: the account's list, create one, join with a code (or a ?clan= link)
 * and each clan's page (invite code / QR / share, members).
 */
export default function ClansModal() {
  const { t } = useTranslation();
  const { open, close } = useClanStore();

  if (!open) return null;

  return createPortal(
    <div className="modal open" onClick={close} role="presentation">
      <div
        className="modal__content player-name-modal access-modal clans-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("clans.title")}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={close}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="close" width={16} height={16} />
        </button>
        <ClansContent />
      </div>
    </div>,
    document.body,
  );
}

/** The clans' views (list, create, join, a clan): in the window or inside
 *  "Mi usuario" */
export function ClansContent() {
  const view = useClanStore((s) => s.view);
  const authStatus = useAuthStore((s) => s.status);
  return authStatus !== "account" ? (
    <NeedAccount />
  ) : view === "create" ? (
    <CreateView />
  ) : view === "join" ? (
    <JoinView />
  ) : view === "detail" ? (
    <DetailView />
  ) : (
    <ListView />
  );
}

// ----------------------------------------------------------------------------

function ClanError_({ error }: { error: ClanErrorKey | null }) {
  const { t } = useTranslation();
  if (!error) return null;
  return (
    <div className="access-modal__error" role="alert">
      <Icon name="cross" />
      <span>{t(`clans.errors.${error}`)}</span>
    </div>
  );
}

function BackLink({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" className="access-modal__link" onClick={onClick}>
      {t("clans.back")}
    </button>
  );
}

/** Clan as a row: emblem, name, members */
function ClanRow({ clan, onClick }: { clan: Clan; onClick?: () => void }) {
  const { t } = useTranslation();
  const body = (
    <>
      <ClanEmblem emblem={clan.emblem} color={clan.color} ink={clan.ink} size="sm" />
      <span className="clan-row__name">{clan.name}</span>
      <span className="clan-row__meta">
        {clan.is_owner && <span className="clan-row__tag">{t("clans.owner")}</span>}
        {t("clans.members", { count: clan.members.length })}
      </span>
    </>
  );
  return onClick ? (
    <button type="button" className="clan-row" onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="clan-row">{body}</div>
  );
}

function NeedAccount() {
  const { t } = useTranslation();
  const { close, view, setResumeJoin, embedded } = useClanStore();
  const setNameModalOpen = useGameStore((s) => s.setNameModalOpen);
  return (
    <>
      <ClanEmblem emblem="shield" color="yellow" size="lg" />
      <div className="access-modal__header">
        <h2>{t("clans.title")}</h2>
        <p className="access-modal__subtitle">{t("clans.needAccount")}</p>
      </div>
      <button
        type="button"
        className="btn w100"
        onClick={() => {
          // An invite (link): back to it after signing in
          setResumeJoin(view === "join");
          // In "Mi cuenta": straight to its CUENTA tab, with the form
          if (embedded) {
            useNoticesStore.getState().setAskAccount(true);
            return;
          }
          close();
          setNameModalOpen(true);
        }}
      >
        {t("clans.createAccount")}
      </button>
    </>
  );
}

// ----------------------------------------------------------------------------

function ListView() {
  const { t } = useTranslation();
  const { clans, setView, openDetail } = useClanStore();

  return (
    <>
      {/* (inside "Mi usuario" the emblem and the title are left out) */}
      <ClanEmblem emblem="shield" color="yellow" size="lg" className="clans-list__emblem" />
      <div className="access-modal__header clans-list__header">
        <h2>{t("clans.title")}</h2>
        <p className="access-modal__subtitle">{t("clans.subtitle")}</p>
      </div>
      <BabelPanel label={t("clans.yours")} className="access-modal__panel">
        {clans === null ? (
          <p className="access-modal__panel-text">{t("common.loading")}</p>
        ) : clans.length === 0 ? (
          <p className="access-modal__panel-text">{t("clans.none")}</p>
        ) : (
          <div className="clan-list">
            {clans.map((c) => (
              <ClanRow key={c.id} clan={c} onClick={() => openDetail(c.id)} />
            ))}
          </div>
        )}
      </BabelPanel>
      <div className="access-modal__row">
        <button
          type="button"
          className="btn btn--sm access-modal__grow"
          onClick={() => setView("create")}
        >
          {t("clans.create")}
        </button>
        <button
          type="button"
          className="btn btn--cream btn--sm access-modal__grow"
          onClick={() => setView("join")}
        >
          {t("clans.join")}
        </button>
      </div>
    </>
  );
}

// ----------------------------------------------------------------------------

function CreateView() {
  const { t } = useTranslation();
  const { setView, upsert, openDetail } = useClanStore();
  const [name, setName] = useState("");
  const [emblem, setEmblem] = useState<string>(CLAN_EMBLEMS[0]);
  const [color, setColor] = useState<ClanColor>("yellow");
  const [ink, setInk] = useState<InkColor>("ink");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ClanErrorKey | null>(null);
  const { status, checking } = useNameStatus(name);
  const nameMsg = useNameMessage(name, status, checking, true);
  // "mine" is the player's own name: a clan needs a different one
  const usable = nameMsg.usable && status !== "mine";

  const submit = async () => {
    if (!usable || busy) return;
    setBusy(true);
    setError(null);
    try {
      const clan = await createClan(name, emblem, color, ink);
      upsert(clan);
      openDetail(clan.id);
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="access-modal__header">
        <h2>{name || t("clans.newClan")}</h2>
      </div>
      <form
        className="access-modal__form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <NameField
          id="clan-name"
          label={t("clans.nameLabel")}
          placeholder={t("clans.namePlaceholder")}
          value={name}
          onChange={(v) => {
            setName(v);
            setError(null);
          }}
          message={status === "mine" ? t("clans.notYourName") : nameMsg.message}
          tone={status === "mine" ? "bad" : nameMsg.tone}
          autoFocus
        />
        <div className="icon-editor">
          <IconCustomizer
            preview={<ClanEmblem emblem={emblem} color={color} ink={ink} size="lg" />}
            emblem={emblem}
            color={color}
            ink={ink}
            onEmblem={setEmblem}
            onColor={setColor}
            onInk={setInk}
          />
        </div>
        <ClanError_ error={error} />
        <button type="submit" className="btn w100" disabled={!usable || busy}>
          {t("clans.create")}
        </button>
      </form>
      <BackLink onClick={() => setView("list")} />
    </>
  );
}


// ----------------------------------------------------------------------------

function JoinView() {
  const { t } = useTranslation();
  const { joinCode, setView, upsert, openDetail } = useClanStore();
  const [code, setCode] = useState(joinCode);
  const [preview, setPreview] = useState<Clan | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ClanErrorKey | null>(null);
  const complete = /^[A-Z0-9]{6}$/.test(code);

  // Clan of the code, once it has its 6 characters
  useEffect(() => {
    setPreview(undefined);
    if (!complete) return;
    let cancelled = false;
    getClanByCode(code)
      .then((c) => !cancelled && setPreview(c))
      .catch(() => !cancelled && setPreview(null));
    return () => {
      cancelled = true;
    };
  }, [code, complete]);

  const join = async () => {
    if (!preview || busy) return;
    if (preview.is_member) {
      openDetail(preview.id);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const clan = await joinClan(code);
      upsert(clan);
      showToast(t("clans.joined", { name: clan.name }), "success", 3000);
      openDetail(clan.id);
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {preview ? (
        <ClanEmblem emblem={preview.emblem} color={preview.color} ink={preview.ink} size="lg" />
      ) : (
        <ClanEmblem emblem="shield" color="lilac" size="lg" />
      )}
      <div className="access-modal__header">
        <h2>{preview ? preview.name : t("clans.joinTitle")}</h2>
        <p className="access-modal__subtitle">
          {preview
            ? t("clans.members", { count: preview.members.length })
            : t("clans.joinHint")}
        </p>
      </div>
      <form
        className="access-modal__form"
        onSubmit={(e) => {
          e.preventDefault();
          void join();
        }}
      >
        <div className="access-field">
          <label className="access-field__label" htmlFor="clan-code">
            {t("clans.code")}
          </label>
          <input
            id="clan-code"
            className="access-field__input clan-code-input"
            value={code}
            maxLength={6}
            autoFocus={!code}
            autoCapitalize="characters"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            placeholder="ABC123"
            onChange={(e) => {
              setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6));
              setError(null);
            }}
          />
        </div>
        {complete && preview === null && <ClanError_ error="notFound" />}
        <ClanError_ error={error} />
        <button type="submit" className="btn w100" disabled={!preview || busy}>
          {preview?.is_member ? t("clans.alreadyMember") : t("clans.join")}
        </button>
      </form>
      <BackLink onClick={() => setView("list")} />
    </>
  );
}

// ----------------------------------------------------------------------------

function DetailView() {
  const { t } = useTranslation();
  const { clans, selectedId, setView, upsert, remove } = useClanStore();
  const myId = useAuthStore((s) => s.user?.id);
  const clan = clans?.find((c) => c.id === selectedId) ?? null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ClanErrorKey | null>(null);
  // Owner, a member's action waiting for its second tap (kick / make boss)
  const [armed, setArmed] = useState<{ id: string; action: "kick" | "boss" } | null>(null);
  const [leaving, setLeaving] = useState(false);
  // Owner: changing its name, emblem and colours
  const [editing, setEditing] = useState(false);
  const isMobile = useMobileLayout();
  const [inviteOpen, setInviteOpen] = useState(false);

  if (!clan) {
    return <BackLink onClick={() => setView("list")} />;
  }

  const url = clan.code ? clanInviteUrl(clan.code) : "";

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!url) return;
    const text = t("clans.shareText", { name: clan.name, code: clan.code });
    try {
      if (navigator.share) {
        await navigator.share({ title: clan.name, text, url });
        return;
      }
    } catch {
      return; // cancelled
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast(t("clans.linkCopied"), "info", 2000);
    } catch {
      /* the code is on screen */
    }
  };

  if (editing) return <ClanEditor clan={clan} onClose={() => setEditing(false)} />;

  const head = (
    <>
      <span className="clan-emblem-edit">
        <ClanEmblem emblem={clan.emblem} color={clan.color} ink={clan.ink} size="lg" />
        {clan.is_owner && (
          <span className="clan-emblem-edit__pen" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 20h4L19 9l-4-4L4 16z" />
            </svg>
          </span>
        )}
      </span>
      <div className="access-modal__header clan-head__text">
        <h2>{clan.name}</h2>
        <p className="access-modal__subtitle">
          {t("clans.members", { count: clan.members.length })}
        </p>
      </div>
    </>
  );

  return (
    <>
      {/* Top: the clan (emblem with the pen for its owner, name, members)
          and its buttons (play with it, invite); beside it, its QR with the
          code */}
      <div className="clan-top">
        <div className="clan-top__main">
          {/* (its owner: all of it opens the editor, as the player's name
              on top of "Mi usuario") */}
          {clan.is_owner ? (
            <button
              type="button"
              className="clan-head clan-head--edit"
              onClick={() => {
                setError(null);
                setEditing(true);
              }}
              aria-label={`${t("clans.edit")}: ${clan.name}`}
              title={t("clans.edit")}
            >
              {head}
            </button>
          ) : (
            <div className="clan-head">{head}</div>
          )}

          {/* A room for the clan: everyone on their device, the clan as the
              group (anyone can join it, from the clan or not) */}
          <div className="clan-play">
            <button
              type="button"
              className="btn btn--sm clan-play-btn"
              onClick={() => useClanStore.getState().requestPlay(clan.name)}
            >
              {t("clans.play")}
            </button>
            {/* Phones: "invite" opens a window with the QR, the code and
                the link to copy. Desktop: the code itself is the invite
                (tapping it shares the link), the QR beside */}
            {clan.code && isMobile && (
              <button
                type="button"
                className="btn btn--sm btn--cream"
                onClick={() => setInviteOpen(true)}
              >
                {t("clans.inviteButton")}
              </button>
            )}
            {clan.code && !isMobile && (
              <button
                type="button"
                className="btn btn--sm btn--cream clan-code-btn"
                onClick={share}
                aria-label={`${t("clans.inviteButton")}: ${clan.code}`}
                title={t("clans.inviteButton")}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 15V3M7 8l5-5 5 5M5 13v7h14v-7" />
                </svg>
                {clan.code}
              </button>
            )}
          </div>
        </div>
        {clan.code && !isMobile && (
          <div className="clan-qr">
            <div className="clan-invite__qr">
              <QRCodeSVG value={url} size={112} bgColor="#fff6dc" fgColor="#24004a" />
            </div>
          </div>
        )}
      </div>
      {inviteOpen && clan.code && (
        <ClanInviteModal
          name={clan.name}
          code={clan.code}
          url={url}
          onShare={share}
          onClose={() => setInviteOpen(false)}
        />
      )}

      <StatsPanel clanId={clan.id} />

      <BabelPanel
        label={t("clans.membersTitle", { count: clan.members.length })}
        className="access-modal__panel"
      >
        <ul className="clan-members">
          {clan.members.map((m) => (
            <li key={m.user_id} className="clan-members__item">
              <span className="clan-members__name">
                {m.name}
                {m.role === "owner" && (
                  <span className="clan-row__tag">{t("clans.owner")}</span>
                )}
              </span>
              {/* Owner, on the others: make them the boss / kick them out,
                  two icons; each asks for a second tap */}
              {clan.is_owner && m.user_id !== myId && (
                <span className="clan-member-actions">
                  {(["boss", "kick"] as const).map((action) => {
                    const isArmed = armed?.id === m.user_id && armed.action === action;
                    const label = isArmed
                      ? t(action === "kick" ? "clans.kickSure" : "clans.bossSure", { name: m.name })
                      : t(action === "kick" ? "clans.kick" : "clans.makeBoss");
                    return (
                      <button
                        key={action}
                        type="button"
                        className={`clan-act clan-act--${action} ${isArmed ? "is-armed" : ""}`}
                        disabled={busy}
                        aria-label={`${label}: ${m.name}`}
                        title={label}
                        onClick={() => {
                          if (!isArmed) {
                            setArmed({ id: m.user_id, action });
                            return;
                          }
                          void run(async () => {
                            upsert(
                              await (action === "kick"
                                ? kickClanMember(clan.id, m.user_id)
                                : transferClan(clan.id, m.user_id)),
                            );
                            setArmed(null);
                          });
                        }}
                      >
                        {action === "kick" ? (
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M14 4H6v16h8M10 12h10M17 9l3 3-3 3" />
                          </svg>
                        ) : (
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M3.5 18.5h17l1-11-5.5 4.5L12 5l-4 7-5.5-4.5z" />
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </span>
              )}
            </li>
          ))}
        </ul>
        {armed && (
          <p className="access-modal__subtitle clan-armed-hint">
            {t(armed.action === "kick" ? "clans.kickHint" : "clans.bossHint", {
              name: clan.members.find((x) => x.user_id === armed.id)?.name ?? "",
            })}
          </p>
        )}
      </BabelPanel>

      <ClanError_ error={error} />

      {leaving ? (
        <>
          <Note>{clan.is_owner ? t("clans.leaveOwnerNote") : t("clans.leaveNote")}</Note>
          <div className="access-modal__row">
            <button
              type="button"
              className="btn btn--ghost btn--sm access-modal__grow"
              onClick={() => setLeaving(false)}
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="btn btn--lost btn--sm access-modal__grow"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await leaveClan(clan.id);
                  remove(clan.id);
                  setView("list");
                })
              }
            >
              {t("clans.leaveYes")}
            </button>
          </div>
        </>
      ) : (
        <div className="access-modal__row">
          <button
            type="button"
            className="btn btn--ghost btn--sm access-modal__grow"
            onClick={() => setView("list")}
          >
            {t("clans.back")}
          </button>
          <button
            type="button"
            className="btn btn--sm btn--lost access-modal__grow"
            onClick={() => setLeaving(true)}
          >
            {t("clans.leave")}
          </button>
        </div>
      )}
    </>
  );
}

/** Owner: the clan's name, emblem and colours, in the same screen as a
 *  player's (EditorForm) */
function ClanEditor({ clan, onClose }: { clan: Clan; onClose: () => void }) {
  const { t } = useTranslation();
  const { upsert, embedded } = useClanStore();
  const [name, setName] = useState(clan.name);
  const [emblem, setEmblem] = useState(clan.emblem);
  const [color, setColor] = useState<ClanColor>(clan.color);
  const [ink, setInk] = useState<InkColor>((clan.ink ?? "ink") as InkColor);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ClanErrorKey | null>(null);
  const renamed = name !== clan.name;
  // Only its symbols (LOS-PEPES → LOSPEPES): the name is already the clan's
  const sameKey = isValidPlayerName(name) && playerNameKey(name) === playerNameKey(clan.name);
  const { status, checking } = useNameStatus(name, renamed && !sameKey);
  const nameMsg = useNameMessage(name, sameKey ? "free" : status, checking, true);
  const isPlayers = !sameKey && status === "mine";
  const usable = nameMsg.usable && !isPlayers;
  const sameLook =
    emblem === clan.emblem && color === clan.color && ink === (clan.ink ?? "ink");

  // Inside "Mi usuario": its "back" comes back to the clan
  useEffect(() => {
    if (!embedded) return;
    useUserSubview.getState().setBack(onClose);
    return () => useUserSubview.getState().setBack(null);
    // (once: onClose only closes this)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embedded]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      upsert(
        renamed
          ? await editClan(clan.id, name, emblem, color, ink)
          : await updateClan(clan.id, emblem, color, ink),
      );
      onClose();
    } catch (e) {
      setError(errorKey(e));
      setBusy(false);
    }
  };

  return (
    <EditorForm
      id="clan-editor"
      inSection={embedded}
      canSave={!busy && (renamed ? usable : !sameLook)}
      onSave={() => void save()}
      onCancel={onClose}
      error={error && <ClanError_ error={error} />}
    >
      <NameField
        id="clan-new-name"
        label={t("clans.nameLabel")}
        value={name}
        onChange={(v) => {
          setName(v);
          setError(null);
        }}
        message={
          !renamed ? t("auth.changeNameHint") : isPlayers ? t("clans.notYourName") : nameMsg.message
        }
        tone={!renamed ? "muted" : isPlayers ? "bad" : nameMsg.tone}
      />
      <IconCustomizer
        preview={<ClanEmblem emblem={emblem} color={color} ink={ink} size="lg" />}
        emblem={emblem}
        color={color}
        ink={ink}
        onEmblem={setEmblem}
        onColor={setColor}
        onInk={setInk}
      />
    </EditorForm>
  );
}

/** Phones: a clan's invite in a window (its QR, its code, the link) */
function ClanInviteModal({
  name,
  code,
  url,
  onShare,
  onClose,
}: {
  name: string;
  code: string;
  url: string;
  onShare: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      showToast(t("clans.linkCopied"), "info", 2000);
    } catch {
      /* the code is on screen */
    }
  };
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content clan-invite-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("clans.inviteTitle", { name })}
      >
        <h2 className="won">{t("clans.inviteTitle", { name })}</h2>
        <div className="clan-invite__qr">
          <QRCodeSVG value={url} size={180} bgColor="#fff6dc" fgColor="#24004a" />
        </div>
        <span className="clan-invite-modal__code">{code}</span>
        <div className="clan-invite-modal__actions">
          <button type="button" className="btn btn--sm" onClick={() => void copy()}>
            {t("clans.copyLink")}
          </button>
          {typeof navigator !== "undefined" && "share" in navigator && (
            <button type="button" className="btn btn--sm btn--cream" onClick={onShare}>
              {t("clans.share")}
            </button>
          )}
        </div>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
          {t("common.close")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
