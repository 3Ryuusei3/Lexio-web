import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import i18n from "i18next";
import { useTranslation } from "react-i18next";

import closeIcon from "../assets/close.svg";
import userIcon from "../assets/user.svg";
import usePlayerReady from "../hooks/usePlayerReady";
import useMobileLayout from "../hooks/useMobileLayout";
import useNameStatus from "../hooks/useNameStatus";
import useNameMessage from "../hooks/useNameMessage";
import {
  AuthError,
  claimDeviceScores,
  claimName,
  deleteAccount,
  hasGoogle,
  hasPassword,
  linkGoogle,
  setProfileIcon,
  signInWithGoogle,
  signInWithUsername,
  signOut,
  signUpWithUsername,
  type AuthErrorKey,
  type Profile,
} from "../services/auth";
import type { InkColor, UserColor } from "../services/clans";
import { ICON_LETTERS, iconLetter, letterIcon } from "./userIconLetter";
import useAuthStore from "../store/useAuthStore";
import useClanStore from "../store/useClanStore";
import useGameStore from "../store/useGameStore";
import useUserSubview from "../store/useUserSubview";
import { isValidPlayerName, sanitizePlayerName } from "../utils";
import BabelPanel from "./BabelPanel";
import { IconCustomizer } from "./EmblemPicker";
import PlayerTile from "./PlayerTile";
import SegmentedTabs from "./SegmentedTabs";
import LanguageSelector from "./LanguageSelector";
import { showToast } from "./Toast";
import VerifiedBadge from "./VerifiedBadge";

const MIN_PASSWORD = 8;

type Tab = "guest" | "account";
type AccountTab = "create" | "signin";

/**
 * «¿QUIÉN JUEGA?»: the way into the game (it can't be closed until there's a
 * player). Guest (name on this device, not an account's name), username +
 * password account or Google. Signed in, it's the profile.
 */
export default function AccessModal() {
  const { t } = useTranslation();
  const { nameModalOpen, setNameModalOpen } = useGameStore();
  const authStatus = useAuthStore((s) => s.status);
  const { ready } = usePlayerReady();
  // (opened from the welcome's ENTRAR: it can always go back to it)
  const fromWelcome = useGameStore((s) => s.accessView !== "guest");

  // Signed in with Google for the first time: pick the name right away
  useEffect(() => {
    if (authStatus === "needsName") setNameModalOpen(true);
  }, [authStatus, setNameModalOpen]);

  if (!nameModalOpen) return null;

  const canClose = ready || fromWelcome;
  const close = () => {
    if (canClose) setNameModalOpen(false);
  };

  return createPortal(
    <div className="modal open" onClick={close} role="presentation">
      <div
        className="modal__content player-name-modal access-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("auth.title")}
      >
        {canClose && (
          <button
            type="button"
            className="modal__close btn btn--lost btn--xs"
            onClick={close}
            aria-label={t("common.close")}
          >
            <img src={closeIcon} alt="close" width={16} height={16} />
          </button>
        )}
        {authStatus === "account" ? (
          <ProfileView onDone={() => setNameModalOpen(false)} />
        ) : authStatus === "needsName" ? (
          <ChooseNameView onDone={() => setNameModalOpen(false)} />
        ) : (
          <EntryView onDone={() => setNameModalOpen(false)} />
        )}
      </div>
    </div>,
    document.body,
  );
}

// ----------------------------------------------------------------------------
// Pieces
// ----------------------------------------------------------------------------

import type { Tone } from "../hooks/useNameMessage";
export type { Tone };

/** Stroke icons, same weight as the rest of the LEXIO design */
export function Icon({ name }: { name: "check" | "cross" | "info" | "lock" | "arrow" | "eye" | "eyeOff" | "key" | "users" | "user" }) {
  const paths: Record<typeof name, ReactNode> = {
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4.5 20.5c0-4.1 3.4-7.5 7.5-7.5s7.5 3.4 7.5 7.5" />
      </>
    ),
    check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
    cross: <path d="M6 6l12 12M18 6 6 18" />,
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="11" width="14" height="10" rx="2.5" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </>
    ),
    arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
    eye: (
      <>
        <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    eyeOff: (
      <>
        <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
        <path d="M4 4l16 16" />
      </>
    ),
    users: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5" />
        <path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 13.8c2.1.8 3.5 2.9 3.5 5.2" />
      </>
    ),
    key: (
      <>
        <circle cx="8" cy="15" r="4" />
        <path d="M11 12l8-8M16 7l2.5 2.5M14 9l2 2" />
      </>
    ),
  };
  return (
    <svg
      className="access-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function Avatar({ verified }: { verified?: boolean }) {
  return (
    <span className="player-name-modal__avatar access-modal__avatar" aria-hidden="true">
      <img src={userIcon} alt="" />
      {verified && <VerifiedBadge className="access-modal__avatar-badge" />}
    </span>
  );
}

function Header({ title, hint }: { title: ReactNode; hint?: ReactNode }) {
  return (
    <div className="access-modal__header">
      <h2>{title}</h2>
      {hint && <p className="access-modal__subtitle">{hint}</p>}
    </div>
  );
}

/** Small line under a field: icon + text, colour by tone. Keeps its height */
export function StatusLine({ message, tone }: { message: string; tone: Tone }) {
  return (
    <small
      className={`access-modal__status access-modal__status--${tone} ${message ? "" : "is-empty"}`}
      aria-live="polite"
    >
      {message && tone !== "muted" && <Icon name={tone === "ok" ? "check" : "cross"} />}
      <span>{message || " "}</span>
    </small>
  );
}

/** Label above a control, status line under it */
export function Field({
  id,
  label,
  status,
  children,
}: {
  id: string;
  label: string;
  status?: { message: string; tone: Tone };
  children: ReactNode;
}) {
  return (
    <div className="access-field">
      <label className="access-field__label" htmlFor={id}>
        {label}
      </label>
      {children}
      {status && <StatusLine message={status.message} tone={status.tone} />}
    </div>
  );
}

/** Name input with its live state under it (free / taken / …) */
export function NameField({
  id,
  label,
  value,
  onChange,
  message,
  tone,
  autoFocus,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  message: string;
  tone: Tone;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  const { t } = useTranslation();
  return (
    <Field id={id} label={label} status={{ message, tone }}>
      <input
        id={id}
        type="text"
        className={`access-field__input access-field__input--${value ? tone : "muted"}`}
        placeholder={placeholder ?? t("common.enterName")}
        value={value}
        maxLength={12}
        autoFocus={autoFocus}
        autoComplete="username"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="next"
        onChange={(e) => onChange(sanitizePlayerName(e.target.value))}
      />
    </Field>
  );
}

/** Password input with a show / hide button inside */
function PasswordField({
  value,
  onChange,
  creating,
}: {
  value: string;
  onChange: (v: string) => void;
  creating: boolean;
}) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const ok = value.length >= MIN_PASSWORD;
  const status = creating
    ? value
      ? ok
        ? { message: t("auth.passwordOk"), tone: "ok" as const }
        : { message: t("auth.passwordMin"), tone: "bad" as const }
      : { message: t("auth.passwordMin"), tone: "muted" as const }
    : undefined;

  return (
    <Field id="access-password" label={t("auth.password")} status={status}>
      <div className="access-field__password">
        <input
          id="access-password"
          type={visible ? "text" : "password"}
          className="access-field__input"
          placeholder="••••••••"
          value={value}
          autoComplete={creating ? "new-password" : "current-password"}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="access-field__eye"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t("auth.hidePassword") : t("auth.showPassword")}
          aria-pressed={visible}
        >
          <Icon name={visible ? "eyeOff" : "eye"} />
        </button>
      </div>
    </Field>
  );
}

/** Server error: a pink sticker, only when there is one */
function ErrorLine({ error }: { error: AuthErrorKey | null }) {
  const { t } = useTranslation();
  if (!error) return null;
  return (
    <div className="access-modal__error" role="alert">
      <Icon name="cross" />
      <span>{t(`auth.errors.${error}`)}</span>
    </div>
  );
}

/** Calm note with an info icon (the "tooltip" piece of the design) */
export function Note({ children }: { children: ReactNode }) {
  return (
    <div className="access-modal__note">
      <span className="access-modal__note-icon">
        <Icon name="info" />
      </span>
      <p>{children}</p>
    </div>
  );
}

function Divider({ label }: { label: string }) {
  return <div className="access-modal__or">{label}</div>;
}

function LegalLine() {
  const { t } = useTranslation();
  return (
    <p className="access-modal__legal">
      {t("auth.legalPrefix")}{" "}
      <a href="/terminos.html" target="_blank" rel="noopener">
        {t("auth.terms")}
      </a>{" "}
      {t("auth.legalAnd")}{" "}
      <a href="/privacidad.html" target="_blank" rel="noopener">
        {t("auth.privacy")}
      </a>
    </p>
  );
}

export function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" width="20" height="20">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function GoogleButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="btn btn--cream w100 access-modal__google"
      onClick={onClick}
      disabled={disabled}
    >
      <GoogleLogo />
      <span>{label}</span>
    </button>
  );
}

/** «¿YA TIENES CUENTA? ENTRAR»: muted question + yellow action */
function SwitchLine({
  question,
  action,
  onClick,
}: {
  question: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <p className="access-modal__switch">
      <span>{question}</span>{" "}
      <button type="button" className="access-modal__link" onClick={onClick}>
        {action}
      </button>
    </p>
  );
}

const errorKey = (e: unknown): AuthErrorKey =>
  e instanceof AuthError ? e.key : "generic";

/** After getting an account on this device: its guest games join it */
async function adoptDeviceGames() {
  const count = await claimDeviceScores();
  if (count > 0) showToast(i18n.t("auth.claimed", { count }), "success", 4000);
}

// ----------------------------------------------------------------------------
// Guest / account entry
// ----------------------------------------------------------------------------

/** inSection: inside "Mi usuario" (not the window): nothing takes the focus
 *  on its own (the phone's keyboard would pop up) */
/** guestOnly (desktop "Mi cuenta"): just the guest part; the account form
 *  sits in the box on the right (UserNoticesBox), so nothing jumps */
export function EntryView({
  onDone,
  inSection = false,
  guestOnly = false,
  initialTab,
}: {
  onDone: () => void;
  inSection?: boolean;
  guestOnly?: boolean;
  /** Which part to open on (CREAR CUENTA elsewhere in "Mi cuenta": account) */
  initialTab?: Tab;
}) {
  const { t } = useTranslation();
  // (the home's welcome may open it on the account part)
  const accessView = useGameStore((s) => s.accessView);
  const [tab, setTab] = useState<Tab>(initialTab ?? (accessView === "guest" ? "guest" : "account"));
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  // From the home's ENTRAR (or CREAR CUENTA): just that, no tabs
  if (!inSection && !initialTab && (accessView === "signin" || accessView === "create"))
    return <AccountForm onDone={onDone} split />;

  if (guestOnly)
    return (
      <>
        <Avatar />
        <Header title={t("auth.title")} hint={t("auth.subtitle")} />
        <GuestForm onDone={onDone} onWantAccount={focusAccountBox} autoFocus={false} />
      </>
    );

  return (
    <>
      <Avatar />
      <Header title={t("auth.title")} hint={t("auth.subtitle")} />
      <SegmentedTabs
        className="w100 access-modal__tabs"
        tabs={[
          { key: "guest", label: t("auth.tabGuest") },
          { key: "account", label: t("auth.tabAccount") },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === "guest" ? (
        <GuestForm
          onDone={onDone}
          onWantAccount={() => setTab("account")}
          autoFocus={!inSection}
        />
      ) : (
        <AccountForm onDone={onDone} />
      )}
    </>
  );
}

/** Desktop "Mi cuenta": "reserva tu nombre" points at the account box on
 *  the right (its username field, and a little shake so it's seen) */
export function focusAccountBox() {
  const box = document.querySelector<HTMLElement>(".user-account-box");
  const field = document.getElementById("access-username") as HTMLInputElement | null;
  field?.focus();
  if (box) {
    box.classList.remove("is-called");
    void box.offsetWidth;
    box.classList.add("is-called");
  }
}

function GuestForm({
  onDone,
  onWantAccount,
  autoFocus = true,
}: {
  onDone: () => void;
  onWantAccount: () => void;
  autoFocus?: boolean;
}) {
  const { t } = useTranslation();
  const { playerName, setPlayerName } = useGameStore();
  const [draft, setDraft] = useState(() => sanitizePlayerName(playerName));
  const { status, checking } = useNameStatus(draft);
  const { message, tone, usable } = useNameMessage(draft, status, checking, false);
  // The saved name became an account's: say so
  const savedTaken = draft === playerName && status === "taken";

  const play = () => {
    if (!usable) return;
    setPlayerName(draft);
    onDone();
  };

  return (
    <form
      className="access-modal__form"
      onSubmit={(e) => {
        e.preventDefault();
        play();
      }}
    >
      <NameField
        id="access-guest-name"
        label={t("auth.nameLabel")}
        value={draft}
        onChange={setDraft}
        message={savedTaken ? t("auth.guestTaken", { name: draft }) : message}
        tone={tone}
        autoFocus={autoFocus}
      />
      {/* At the foot, always: keeping the name (an account), then JUGAR */}
      <div className="access-modal__foot">
        <button type="button" className="access-modal__promo" onClick={onWantAccount}>
          <span className="access-modal__promo-icon">
            <Icon name="lock" />
          </span>
          <span className="access-modal__promo-text">
            <strong>{t("auth.promoTitle")}</strong>
            <small>{t("auth.promoText")}</small>
          </span>
          <Icon name="arrow" />
        </button>
        <button type="submit" className="btn w100 access-modal__primary" disabled={!usable}>
          {t("common.play")}
        </button>
      </div>
    </form>
  );
}

export function AccountForm({ onDone, split = false }: { onDone: () => void; split?: boolean }) {
  const { t } = useTranslation();
  const setProfile = useAuthStore((s) => s.setProfile);
  const playerName = useGameStore((s) => s.playerName);
  const accessView = useGameStore((s) => s.accessView);
  const [mode, setMode] = useState<AccountTab>(
    accessView === "signin" ? "signin" : "create",
  );
  const [name, setName] = useState(() => sanitizePlayerName(playerName));
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const creating = mode === "create";
  const { status, checking } = useNameStatus(name, creating);
  const nameMsg = useNameMessage(name, status, checking, true);

  const passwordOk = password.length >= MIN_PASSWORD;
  const canSubmit =
    !busy &&
    isValidPlayerName(name) &&
    (creating ? nameMsg.usable && passwordOk : password.length > 0);

  const submit = async () => {
    if (!canSubmit) {
      if (creating && password && !passwordOk) setError("weakPassword");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (creating) {
        const profile = await signUpWithUsername(name, password);
        setProfile(profile);
      } else {
        await signInWithUsername(name, password);
        await useAuthStore.getState().refresh();
      }
      await adoptDeviceGames();
      onDone();
    } catch (e) {
      setError(errorKey(e));
      // Account created but the name was taken meanwhile: the store moves to
      // "needsName" and the modal asks for another one
      await useAuthStore.getState().refresh();
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(errorKey(e));
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode(creating ? "signin" : "create");
    setError(null);
  };

  return (
    <>
      {/* From the home's ENTRAR: the window is one thing, creating or
          signing in, and everything in it says which */}
      {split && (
        <>
          <span className={`access-modal__kind access-modal__kind--${mode}`}>
            {creating ? t("auth.createTag") : t("auth.signInTag")}
          </span>
          <Header
            title={creating ? t("auth.createTitle") : t("auth.signInTitle")}
            hint={creating ? t("auth.createHint") : t("auth.signInHint")}
          />
        </>
      )}
      <GoogleButton
        label={creating ? t("auth.googleCreate") : t("auth.googleSignIn")}
        onClick={google}
        disabled={busy}
      />
      <Divider label={t("auth.orUser")} />
      <form
        id="access-account-form"
        className="access-modal__form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <NameField
          id="access-username"
          label={t("auth.username")}
          value={name}
          onChange={(v) => {
            setName(v);
            setError(null);
          }}
          message={creating ? nameMsg.message : ""}
          tone={creating ? nameMsg.tone : "muted"}
        />
        <PasswordField
          value={password}
          creating={creating}
          onChange={(v) => {
            setPassword(v);
            setError(null);
          }}
        />
        {creating && <Note>{t("auth.passwordWarning")}</Note>}
        <ErrorLine error={error} />
        <SwitchLine
          question={creating ? t("auth.switchToSignIn") : t("auth.switchToCreate")}
          action={creating ? t("auth.switchSignInShort") : t("auth.switchCreateShort")}
          onClick={switchMode}
        />
      </form>
      {creating && <LegalLine />}
      {/* The button that finishes it: at the foot, the whole width (phones:
          stuck to the bottom of the screen) */}
      <div className={split ? "access-modal__bar" : "w100"}>
        <button
          type="submit"
          form="access-account-form"
          className="btn w100 access-modal__primary"
          disabled={!canSubmit}
        >
          {creating ? t("auth.create") : t("auth.signIn")}
        </button>
      </div>
    </>
  );
}

// ----------------------------------------------------------------------------
// Signed in without a name (Google, first time)
// ----------------------------------------------------------------------------

function ChooseNameView({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const setProfile = useAuthStore((s) => s.setProfile);
  const playerName = useGameStore((s) => s.playerName);
  const [name, setName] = useState(() => sanitizePlayerName(playerName));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const { status, checking } = useNameStatus(name);
  const { message, tone, usable } = useNameMessage(name, status, checking, true);

  const save = async () => {
    if (!usable || busy) return;
    setBusy(true);
    setError(null);
    try {
      setProfile(await claimName(name));
      await adoptDeviceGames();
      onDone();
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Avatar />
      <Header title={t("auth.chooseTitle")} hint={t("auth.chooseHint")} />
      <form
        className="access-modal__form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <NameField
          id="access-choose-name"
          label={t("auth.nameLabel")}
          value={name}
          onChange={(v) => {
            setName(v);
            setError(null);
          }}
          message={message}
          tone={tone}
          autoFocus
        />
        <LanguageSelector />
        <ErrorLine error={error} />
        <button
          type="submit"
          className="btn w100 access-modal__primary"
          disabled={!usable || busy}
        >
          {t("common.save")}
        </button>
      </form>
      <LegalLine />
      <button type="button" className="access-modal__link access-modal__link--muted" onClick={() => void signOut()}>
        {t("auth.signOut")}
      </button>
    </>
  );
}

// ----------------------------------------------------------------------------
// Profile
// ----------------------------------------------------------------------------

/** The letters to pick for a letter icon (a window: the picker stays short) */
function LetterModal({
  letter,
  color,
  ink,
  onPick,
  onClose,
}: {
  letter: string;
  color: UserColor;
  ink: InkColor;
  onPick: (l: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content letter-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("user.icon.pickLetter")}
      >
        <h2 className="won">{t("user.icon.pickLetter")}</h2>
        <div className="letter-modal__grid">
          {ICON_LETTERS.map((l) => (
            <button
              key={l}
              type="button"
              className={`user-icon user-icon--letter clan-tone--${color} icon-ink--${ink} letter-modal__item ${l === letter ? "is-active" : ""}`}
              onClick={() => {
                onPick(l);
                onClose();
              }}
              aria-pressed={l === letter}
            >
              <span className="user-icon__letter">{l}</span>
            </button>
          ))}
        </div>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
          {t("common.cancel")}
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** The account's name and icon, together. The icon: a drawing (the clans')
 *  or a letter, on a square tile of any colour, the drawing itself in any
 *  colour too. The name's initial on cream (dark ink) is everyone's tile:
 *  saved as no icon. */
function ProfileEditor({
  profile,
  onClose,
  inSection,
}: {
  profile: Profile;
  onClose: () => void;
  inSection: boolean;
}) {
  const { t } = useTranslation();
  // Phones: its buttons in the bottom bar, instead of the menu
  const inBar = useMobileLayout() && inSection;
  useEffect(() => {
    useUserSubview.getState().setEditing(inBar);
    return () => useUserSubview.getState().setEditing(false);
  }, [inBar]);
  const setProfile = useAuthStore((s) => s.setProfile);
  const [name, setName] = useState(profile.name);
  const renamed = name !== profile.name;
  const { status, checking } = useNameStatus(name, renamed);
  const nameMsg = useNameMessage(name, status, checking, true);
  const initial = (name.trim()[0] ?? profile.name.trim()[0] ?? "?").toUpperCase();
  const savedLetter = iconLetter(profile.icon);
  // "" = a letter tile (the picked one, or the initial of the name as it's
  // being written)
  const [emblem, setEmblem] = useState(profile.icon && !savedLetter ? profile.icon : "");
  const [pickedLetter, setPickedLetter] = useState(savedLetter);
  const letter = pickedLetter ?? initial;
  const [color, setColor] = useState<UserColor>(
    profile.icon ? (profile.icon_color ?? "yellow") : "cream",
  );
  const [ink, setInk] = useState<InkColor>(profile.icon ? (profile.icon_ink ?? "ink") : "ink");
  const [letters, setLetters] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const isDefault = !emblem && letter === initial && color === "cream" && ink === "ink";
  const icon = emblem || (isDefault ? null : letterIcon(letter));
  const sameIcon =
    icon === (profile.icon ?? null) &&
    (icon === null ||
      (color === (profile.icon_color ?? "yellow") && ink === (profile.icon_ink ?? "ink")));
  const canSave = !busy && (renamed ? nameMsg.usable : !sameIcon);

  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    setError(null);
    try {
      // The name first: it's the one that can be refused (taken, changed not
      // long ago), and then nothing is saved
      if (renamed) setProfile(await claimName(name));
      if (!sameIcon)
        setProfile(await setProfileIcon(icon, icon ? color : "cream", icon ? ink : "ink"));
      onClose();
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  };

  // (out of the form when in the bar: `form` ties them)
  const actions = (
    <>
      <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
        {t("common.cancel")}
      </button>
      <button
        type="submit"
        form="profile-editor"
        className="btn btn--sm access-modal__grow"
        disabled={!canSave}
      >
        {t("common.save")}
      </button>
    </>
  );
  // Phones: the error may be under the bar or out of the screen
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error && inBar) errorRef.current?.scrollIntoView({ block: "center" });
  }, [error, inBar]);
  const main = document.querySelector("main");

  return (
    <form
      id="profile-editor"
      className="access-modal__form icon-editor profile-editor"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <NameField
        id="access-new-name"
        label={t("auth.nameLabel")}
        value={name}
        onChange={(v) => {
          setName(v);
          setError(null);
        }}
        // (its own name: when it can be changed)
        message={renamed ? nameMsg.message : t("auth.changeNameHint")}
        tone={renamed ? nameMsg.tone : "muted"}
      />
      <IconCustomizer
        preview={<PlayerTile size="lg" preview={{ icon: emblem || letterIcon(letter), color, ink }} />}
        emblem={emblem}
        color={color}
        ink={ink}
        onEmblem={setEmblem}
        onColor={setColor}
        onInk={setInk}
        letter={letter}
        onLetter={() => setLetters(true)}
        label={t("user.icon.label")}
      />
      {letters && (
        <LetterModal
          letter={letter}
          color={color}
          ink={ink}
          onPick={setPickedLetter}
          onClose={() => setLetters(false)}
        />
      )}
      <div ref={errorRef}>
        <ErrorLine error={error} />
      </div>
      {inBar && main ? (
        createPortal(<div className="screen-actions profile-editor__actions">{actions}</div>, main)
      ) : (
        <div className="access-modal__row access-modal__row--even profile-editor__actions">
          {actions}
        </div>
      )}
    </form>
  );
}

/** inSection: inside "Mi usuario" (its title is there; clans have their own
 *  section) */
export function ProfileView({ onDone, inSection = false }: { onDone: () => void; inSection?: boolean }) {
  const { t } = useTranslation();
  const { user, profile } = useAuthStore();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Inside one of its views (editing, deleting): "Mi usuario" hides its
  // tabs and its "back" comes back here
  const inSubview = editing || confirmDelete;
  useEffect(() => {
    if (!inSection || !inSubview) return;
    useUserSubview.getState().setBack(() => {
      setEditing(false);
      setConfirmDelete(false);
    });
    return () => useUserSubview.getState().setBack(null);
  }, [inSection, inSubview]);
  // "Mi cuenta" (the section's heading) asks for the editor
  const wantEdit = useUserSubview((s) => s.wantEdit);
  useEffect(() => {
    if (!wantEdit) return;
    useUserSubview.getState().setWantEdit(false);
    setConfirmDelete(false);
    setError(null);
    setEditing(true);
  }, [wantEdit]);

  const google = hasGoogle(user);
  const password = hasPassword(user);
  const kind =
    google && password
      ? t("auth.accountBoth")
      : google
        ? t("auth.accountGoogle")
        : t("auth.accountPassword");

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

  if (!profile) return null;

  return (
    <>
      {!inSection && <Avatar verified />}
      {!inSubview && (
        <div className={`access-modal__header ${google ? "" : "access-modal__header--password"}`}>
          {!inSection && <h2 className="access-modal__name">{profile.name}</h2>}
          <span className="access-modal__kind">
            {google ? <GoogleLogo /> : <Icon name="key" />}
            {kind}
          </span>
        </div>
      )}

      {editing ? (
        <ProfileEditor
          profile={profile}
          onClose={() => setEditing(false)}
          inSection={inSection}
        />
      ) : confirmDelete ? (
        <BabelPanel label={t("auth.deleteTitle")} tone="pink" className="access-modal__panel">
          <p className="access-modal__panel-text">{t("auth.deleteBody")}</p>
          <ErrorLine error={error} />
          <div className="access-modal__row">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={busy}
              onClick={() => {
                setConfirmDelete(false);
                setError(null);
              }}
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="btn btn--lost btn--sm access-modal__grow"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await deleteAccount();
                  showToast(t("auth.deleted"), "info", 4000);
                })
              }
            >
              {t("auth.deleteYes")}
            </button>
          </div>
        </BabelPanel>
      ) : (
        <>
          {!google && (
            <BabelPanel label={t("auth.recovery")} className="access-modal__panel access-modal__recovery">
              <p className="access-modal__panel-text">{t("auth.linkGoogleHint")}</p>
              <GoogleButton
                label={t("auth.linkGoogle")}
                disabled={busy}
                onClick={() => run(linkGoogle)}
              />
            </BabelPanel>
          )}
          {!inSection && <button
            type="button"
            className="btn w100 access-modal__clans"
            onClick={() => {
              onDone();
              useClanStore.getState().openList();
            }}
          >
            <Icon name="users" />
            {t("clans.myClans")}
          </button>}
          <ErrorLine error={error} />
          <div className="access-modal__row access-modal__row--even">
            {/* The name and the icon */}
            <button
              type="button"
              className="btn btn--cream btn--sm access-modal__icon-btn"
              onClick={() => {
                setError(null);
                setEditing(true);
              }}
            >
              <PlayerTile size="sm" />
              {t("user.editProfile")}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await signOut();
                  onDone();
                })
              }
            >
              {t("auth.signOut")}
            </button>
          </div>
          <button
            type="button"
            className="btn btn--sm btn--lost w100 access-modal__delete"
            disabled={busy}
            onClick={() => {
              setError(null);
              setConfirmDelete(true);
            }}
          >
            {t("auth.deleteAccount")}
          </button>
        </>
      )}
    </>
  );
}
