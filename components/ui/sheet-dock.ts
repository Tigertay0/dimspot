"use client";

import { createContext } from "react";

/**
 * Where a docked sheet is drawn on a wide screen: the list column beside the
 * map. The shell provides the element; without one, nothing docks. In a file of
 * its own so the shell can provide it without downloading the sheets.
 */
export const SheetDockTarget = createContext<HTMLElement | null>(null);
