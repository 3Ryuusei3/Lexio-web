import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { GameModeId } from "../modes/types";
import useLivelyScenes from "../hooks/useLivelyScenes";
import useMobileLayout from "../hooks/useMobileLayout";
import ModeScene from "./ModeScene";
import { MODE_SYMBOL } from "./modeSymbols";
import { useSavedGames, type PausableMode, type SavedGame } from "../utils/savedGame";
import { savedPoints, savedWhere } from "../utils/savedGameInfo";
import { useOnline } from "../utils/online";

/** Home's modes as big tiles, in order (a new mode: one more here) */
const TILE_MODES: GameModeId[] = ["arcade", "babel", "sprint"];

/** The mode's name with its icon before it */
function ModeName({ mode }: { mode: GameModeId }) {
  const { t } = useTranslation();
  return (
    <>
      <span className="home-mode__symbol" aria-hidden="true">
        {MODE_SYMBOL[mode]}
      </span>
      {t(`modes.${mode}`)}
    </>
  );
}

/**
 * Phones: a mode as one wide row (its drawing, name, line). The whole row is
 * the button; only a game put aside brings one of its own, SEGUIR, on the
 * right.
 */
export function ModeRow({
  mode,
  desc,
  at,
  done,
  sticker,
  offline = false,
  onClick,
  onResume,
  resuming = false,
}: {
  mode: GameModeId;
  desc: string;
  /** Its saved game's level or floor (the drawing shows it) */
  at?: number;
  /** Today's challenge already played */
  done?: boolean;
  /** Tag hanging from its corner */
  sticker?: string;
  offline?: boolean;
  onClick: () => void;
  /** With a saved game: straight on with it (the rest of the row opens the
   *  mode's menu) */
  onResume?: () => void;
  resuming?: boolean;
}) {
  const { t } = useTranslation();
  const canResume = !!onResume && !offline;
  return (
    <div className={`home-mode-row home-mode--${mode}`}>
      {sticker && <span className="home-mode__sticker">{sticker}</span>}
      <button
        type="button"
        className={`home-row home-row--scene ${canResume ? "has-action" : ""} ${offline ? "is-offline" : ""}`}
        disabled={offline}
        onClick={onClick}
      >
        <ModeScene mode={mode} at={at} done={done} thumb />
        <span className="home-row__text">
          <span className="home-row__name">
            <ModeName mode={mode} />
          </span>
          <span className="home-row__desc">{offline ? t("offline.needsConnection") : desc}</span>
        </span>
      </button>
      {canResume && (
        <button
          type="button"
          className="home-mode__resume"
          disabled={resuming}
          aria-label={`${t("home.resume")}: ${t(`modes.${mode}`)}`}
          onClick={onResume}
        >
          {t("home.resume")}
        </button>
      )}
    </div>
  );
}

interface Props {
  onPick: (mode: GameModeId) => void;
  /** SEGUIR on a mode's tile: straight on with its saved game */
  onResume: (mode: PausableMode) => void;
  /** SEGUIR on INFINITO's tile with CLÁSICO's saved too: which one */
  onChooseSaved: () => void;
  resuming?: boolean;
  /** Desktop: the grid's last tile (joining a room) */
  lastTile?: ReactNode;
  /** Today's challenge already played (once known) */
  dailyPlayed?: boolean;
  /** Today's challenge already loaded (it can be played offline) */
  dailyReady?: boolean;
}

/**
 * Home, first step: what to play (then that mode's menu). The whole tile (a
 * row on phones) is the button, with a drawing of the mode. A game put aside
 * shows in the drawing (its level, its floor) and brings the only button of
 * its own, SEGUIR; nothing moves with zero, one or three saved games.
 */
export default function ModePicker({
  onPick,
  onResume,
  onChooseSaved,
  resuming = false,
  lastTile,
  dailyPlayed,
  dailyReady,
}: Props) {
  const { t, i18n } = useTranslation();
  // No connection: FIESTA (rooms only) and a daily challenge not loaded yet
  // can't be played
  const online = useOnline();
  const needsServer = (m: GameModeId) =>
    !online && (m === "fiesta" || (m === "daily" && !dailyReady));
  const isMobile = useMobileLayout();
  const listRef = useRef<HTMLDivElement>(null);
  useLivelyScenes(listRef);
  const allSaved = useSavedGames();
  // A mode's saved games (INFINITO's tile: CLÁSICO's too)
  const savedOf = (m: GameModeId) =>
    allSaved.filter((g) => g.gameMode === m || (m === "arcade" && g.gameMode === "infinite"));

  const where = (g: SavedGame) => {
    const at = savedWhere(g);
    const text = `${t(at.label)} ${at.value}`;
    return g.gameMode === "infinite" ? `${t("modes.infinite")} · ${text}` : text;
  };
  const savedLine = (saved: SavedGame[]) =>
    saved.length > 1 ? t("home.savedCount", { count: saved.length }) : where(saved[0]);
  // Computers have two lines: both games, or the one and its points
  const savedLines = (saved: SavedGame[]) => {
    const second =
      saved.length > 1
        ? where(saved[1])
        : t("home.points", {
            points: new Intl.NumberFormat(i18n.language).format(savedPoints(saved[0])),
          });
    return (
      <>
        {where(saved[0])}
        <br />
        {second}
      </>
    );
  };

  const modes: GameModeId[] = [...TILE_MODES, "daily", "fiesta"];
  const isPending = (m: GameModeId) => m === "daily" && dailyPlayed === false && !needsServer(m);
  const resume = (saved: SavedGame[]) =>
    saved.length > 1 ? onChooseSaved() : onResume(saved[0].gameMode);

  const row = (m: GameModeId) => {
    const saved = savedOf(m);
    const played = m === "daily" && !!dailyPlayed;
    return (
      <ModeRow
        key={m}
        mode={m}
        desc={saved.length ? savedLine(saved) : t(played ? "home.dailyPlayed" : `home.short.${m}`)}
        at={saved.length ? savedWhere(saved[0]).value : undefined}
        done={played}
        sticker={isPending(m) ? t("home.tags.pending") : undefined}
        offline={needsServer(m)}
        onClick={() => onPick(m)}
        onResume={saved.length ? () => resume(saved) : undefined}
        resuming={resuming}
      />
    );
  };

  const tile = (m: GameModeId) => {
    const saved = savedOf(m);
    const offline = needsServer(m);
    return (
      <div key={m} className={`home-mode home-mode--${m} ${offline ? "is-offline" : ""}`}>
        {(offline || isPending(m)) && (
          <span className="home-mode__sticker">
            {t(offline ? "offline.needsConnection" : "home.tags.pending")}
          </span>
        )}
        <button
          type="button"
          className="home-mode__open"
          disabled={offline}
          onClick={() => onPick(m)}
        >
          <ModeScene
            mode={m}
            at={saved.length ? savedWhere(saved[0]).value : undefined}
            done={m === "daily" && dailyPlayed}
          />
          <span className={`home-mode__foot ${saved.length ? "has-action" : ""}`}>
            <span className="home-mode__text">
              <span className="home-mode__name">
                <ModeName mode={m} />
              </span>
              <span className="home-mode__desc">
                {saved.length
                  ? savedLines(saved)
                  : t(m === "daily" && dailyPlayed ? "home.dailyPlayed" : `home.modeDesc.${m}`)}
              </span>
            </span>
          </span>
        </button>
        {saved.length > 0 && (
          <button
            type="button"
            className="home-mode__resume"
            disabled={resuming}
            aria-label={`${t("home.resume")}: ${t(`modes.${m}`)}`}
            onClick={() => resume(saved)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 3.6v16.8a1.6 1.6 0 0 0 2.4 1.4l14-8.4a1.6 1.6 0 0 0 0-2.8l-14-8.4A1.6 1.6 0 0 0 5 3.6z" />
            </svg>
            {t("home.resume")}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="mode-picker">
      <h2 className="mode-picker__title">{t("home.whatToPlay")}</h2>
      {/* Phones: one mode per row; computers: a tile each */}
      <div ref={listRef} className="mode-picker__list">
        {modes.map(isMobile ? row : tile)}
        {!isMobile && lastTile}
      </div>
    </div>
  );
}

/** How often the drawing of a mode's menu moves again */
const SCENE_EVERY_MS = 5000;

/**
 * A mode's menu, its top: the home's tile, opened. The mode's drawing across
 * the box (with "back" on its corner), its icon and name with "cómo jugar"
 * beside them, and what it is. The same on every tab of the menu, so nothing
 * moves when switching. Phones: the drawing takes what the screen leaves
 * (home.scss) and goes away before anything has to scroll.
 */
export function ModeHeader({
  mode,
  at,
  done = false,
  flat = false,
  explain,
  shown = 0,
  howTo,
  onBack,
}: {
  mode: GameModeId;
  /** Its saved game's level or floor (the drawing shows it) */
  at?: number;
  /** Today's challenge already played */
  done?: boolean;
  /** No drawing */
  flat?: boolean;
  /** What it is. Several texts (SPRINT's ways of playing in a room) share the
   *  place, as tall as the longest; `shown` says which one is read */
  explain?: ReactNode[];
  shown?: number;
  howTo?: ReactNode;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  // Its pieces move once on entering (home.scss), and again now and then:
  // the same finished animations, replayed (an endless one would keep the
  // phone drawing in between)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      ref.current?.querySelectorAll(".mode-scene__move").forEach((piece) =>
        piece.getAnimations?.().forEach((a) => {
          a.currentTime = 0;
          a.play();
        }),
      );
    }, SCENE_EVERY_MS);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div ref={ref} className={`mode-top home-mode--${mode} ${flat ? "mode-top--flat" : ""} ${at ? "is-saved" : ""} ${explain ? "" : "is-bare"}`}>
      {!flat && <ModeScene mode={mode} at={at} done={done} wide />}
      <div className="mode-top__row">
        {/* (just the arrow: its name for screen readers and as a tooltip) */}
        <button
          type="button"
          className="btn btn--xs mode-top__back"
          onClick={onBack}
          aria-label={t("home.changeMode")}
          title={t("home.changeMode")}
        >
          <span aria-hidden="true">‹</span>
        </button>
        <h2 className={`mode-top__name mode-head__badge--${mode}`}>
          <span className="mode-top__symbol" aria-hidden="true">
            {MODE_SYMBOL[mode]}
          </span>
          {t(`modes.${mode}`)}
        </h2>
        {howTo}
      </div>
      {explain && (
        <div className="mode-top__explain">
          {explain.map((text, i) => (
            <p key={i} className={i === shown ? "" : "is-hidden"} aria-hidden={i !== shown}>
              {text}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
