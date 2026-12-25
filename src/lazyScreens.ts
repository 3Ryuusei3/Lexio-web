import { lazy } from "react";

/**
 * Screens and windows that aren't needed to show the start screen: each in
 * its own file, loaded when first shown. prefetchScreens() fetches them all
 * once the start screen is up (when the browser is idle), so by the time
 * one is needed it's already there.
 */
const loaders = {
  GameLost: () => import("./components/GameLost"),
  GameLobby: () => import("./components/GameLobby"),
  GameRoom: () => import("./components/GameRoom"),
  BabelChoice: () => import("./components/babel/BabelChoice"),
  BabelShop: () => import("./components/babel/BabelShop"),
  BabelNextFloor: () => import("./components/babel/BabelNextFloor"),
  BabelFloorSummary: () => import("./components/babel/BabelFloorSummary"),
  BabelFloorScore: () => import("./components/babel/BabelFloorScore"),
  BabelSummary: () => import("./components/babel/BabelSummary"),
  BabelRoomStarting: () => import("./components/babel/BabelRoomStarting"),
  BabelEvent: () => import("./components/babel/BabelEvent"),
  BabelLifeUsed: () => import("./components/babel/BabelLifeUsed"),
  BabelRevealLayer: () => import("./components/babel/BabelRevealLayer"),
  FiestaScreen: () => import("./components/fiesta/FiestaScreen"),
  SprintScreen: () => import("./components/sprint/SprintScreen"),
  ClansModal: () => import("./atoms/ClansModal"),
  UserSection: () => import("./atoms/UserSection"),
  HistoryScreen: () => import("./atoms/HistoryView"),
  ModeOnboarding: () => import("./atoms/ModeOnboarding"),
  RoomInvitePanel: () => import("./atoms/RoomInvitePanel"),
};

export const GameLost = lazy(loaders.GameLost);
export const GameLobby = lazy(loaders.GameLobby);
export const GameRoom = lazy(loaders.GameRoom);
export const BabelChoice = lazy(loaders.BabelChoice);
export const BabelShop = lazy(loaders.BabelShop);
export const BabelNextFloor = lazy(loaders.BabelNextFloor);
export const BabelFloorSummary = lazy(loaders.BabelFloorSummary);
export const BabelFloorScore = lazy(loaders.BabelFloorScore);
export const BabelSummary = lazy(loaders.BabelSummary);
export const BabelRoomStarting = lazy(loaders.BabelRoomStarting);
export const BabelEvent = lazy(loaders.BabelEvent);
export const BabelLifeUsed = lazy(loaders.BabelLifeUsed);
export const BabelRevealLayer = lazy(loaders.BabelRevealLayer);
export const FiestaScreen = lazy(loaders.FiestaScreen);
export const SprintScreen = lazy(loaders.SprintScreen);
export const ClansModal = lazy(loaders.ClansModal);
export const UserSection = lazy(loaders.UserSection);
export const HistoryScreen = lazy(loaders.HistoryScreen);
export const UserNoticesBox = lazy(() =>
  loaders.UserSection().then((m) => ({ default: m.UserNoticesBox })),
);
export const ModeOnboarding = lazy(loaders.ModeOnboarding);
export const RoomInvitePanel = lazy(loaders.RoomInvitePanel);

let prefetched = false;
/** All of them, in the background (once) */
export function prefetchScreens() {
  if (prefetched) return;
  prefetched = true;
  const run = () => {
    for (const load of Object.values(loaders)) void load().catch(() => {});
  };
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void })
    .requestIdleCallback;
  if (idle) idle(run);
  else window.setTimeout(run, 1500);
}
