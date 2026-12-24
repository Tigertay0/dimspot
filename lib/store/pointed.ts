import { create } from "zustand";
import type { Outage } from "@/lib/types";

/**
 * The outage whose list row is under the mouse or the keyboard, shown on the
 * map. A store of its own, read only by the marker that draws it, so moving
 * down the list does not render the whole app for every row.
 */
export const usePointed = create<{ outage: Outage | null; point: (outage: Outage | null) => void }>()(
  (set) => ({ outage: null, point: (outage) => set({ outage }) }),
);
