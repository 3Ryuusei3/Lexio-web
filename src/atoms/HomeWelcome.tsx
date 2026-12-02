import { useState } from "react";
import { useTranslation } from "react-i18next";

import { signInWithGoogle } from "../services/auth";
import useGameStore from "../store/useGameStore";
import { GoogleLogo, Icon } from "./AccessModal";
import { showToast } from "./Toast";

/**
 * The home the first time (no player yet): instead of the modes, how to
 * come in. With an account (what it gives, create / sign in / Google) or
 * as a guest (a name and play). Each opens the access modal on its part.
 */
export default function HomeWelcome() {
  const { t } = useTranslation();
  const openAccess = useGameStore((s) => s.openAccess);
  const [busy, setBusy] = useState(false);

  const google = async () => {
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch {
      showToast(t("auth.errors.generic"), "error");
      setBusy(false);
    }
  };

  const perks = ["perkName", "perkVerified", "perkClans", "perkDevices"] as const;

  return (
    <div className="home-welcome">
      <h2 className="mode-picker__title home-welcome__title">{t("welcome.title")}</h2>
      <p className="home-welcome__lead">{t("welcome.lead")}</p>
      <div className="home-welcome__options">
        {/* With an account: what it gives, then its ways in */}
        <section className="home-welcome__option home-welcome__option--account">
          <span className="home-welcome__badge">{t("welcome.recommended")}</span>
          <header className="home-welcome__head">
            <span className="home-welcome__icon" aria-hidden="true">
              <Icon name="lock" />
            </span>
            <span className="home-welcome__name">{t("welcome.account")}</span>
          </header>
          <ul className="home-welcome__perks">
            {perks.map((p) => (
              <li key={p}>
                <Icon name="check" />
                {t(`welcome.${p}`)}
              </li>
            ))}
          </ul>
          <div className="home-welcome__actions">
            <button type="button" className="btn btn--sm w100" onClick={() => openAccess("create")}>
              {t("auth.create")}
            </button>
            <button
              type="button"
              className="btn btn--sm btn--cream w100 home-welcome__google"
              onClick={google}
              disabled={busy}
            >
              <GoogleLogo />
              <span>{t("welcome.google")}</span>
            </button>
            <p className="home-welcome__switch">
              {t("auth.switchToSignIn")}{" "}
              <button type="button" className="access-modal__link" onClick={() => openAccess("signin")}>
                {t("auth.switchSignInAction")}
              </button>
            </p>
          </div>
        </section>
        {/* As a guest: a name and play (the account can come later) */}
        <section className="home-welcome__option home-welcome__option--guest">
          <header className="home-welcome__head">
            <span className="home-welcome__icon" aria-hidden="true">
              <Icon name="user" />
            </span>
            <span className="home-welcome__name">{t("welcome.guest")}</span>
          </header>
          <p className="home-welcome__text">{t("welcome.guestText")}</p>
          <div className="home-welcome__actions">
            <button
              type="button"
              className="btn btn--sm btn--ghost w100 home-welcome__guest-btn"
              onClick={() => openAccess("guest")}
            >
              {t("welcome.guestPlay")}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
