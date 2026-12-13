import { Component, type ErrorInfo, type ReactNode } from "react";
import i18n from "../i18n/config";
import useGameStore from "../store/useGameStore";
import { isChunkLoadError, reloadForNewBuild, reportError } from "../utils/errorReporting";

interface State {
  failed: boolean;
}

/**
 * A screen that crashes shows this instead of a blank page: the error is
 * reported and the player goes back to the start. A lazy screen whose file
 * is gone (deploy while the page was open) reloads once instead.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    if (isChunkLoadError(error) && reloadForNewBuild()) return;
    reportError("render", error, info.componentStack ?? undefined);
  }

  private goHome = () => {
    // The saved screen may be the one that crashed: start from the home
    try {
      useGameStore.getState().setMode("start");
    } catch {
      // the store itself may be what broke
    }
    location.assign("/");
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="error-screen">
        <div className="game__container error-screen__box" role="alert">
          <h2 className="highlight">{i18n.t("errorScreen.title")}</h2>
          <p>{i18n.t("errorScreen.text")}</p>
          <button type="button" className="btn" onClick={this.goHome}>
            {i18n.t("errorScreen.home")}
          </button>
        </div>
      </div>
    );
  }
}
