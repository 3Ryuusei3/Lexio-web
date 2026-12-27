import { useShallow } from "zustand/react/shallow";

import useGameStore from "./useGameStore";

type GameState = ReturnType<typeof useGameStore.getState>;

/**
 * Several fields of the game store at once: `useGameFields("level", "role")`.
 * The component renders again only when one of those changes; a bare
 * `useGameStore()` does it with every change of the store (GameScreen, the
 * whole board, when the exit window opened).
 */
export default function useGameFields<K extends keyof GameState>(...keys: K[]): Pick<GameState, K> {
  return useGameStore(
    useShallow((s) => Object.fromEntries(keys.map((k) => [k, s[k]])) as Pick<GameState, K>),
  );
}
