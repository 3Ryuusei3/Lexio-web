import { create } from "zustand";

/** The tower's animation is on screen (components/babel/BabelClimb): what
 *  is under it waits (the floor's points don't start counting) */
export const useClimbing = create<{ on: boolean }>(() => ({ on: false }));
