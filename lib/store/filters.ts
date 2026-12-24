"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { SERVICE_TYPES, SEVERITIES } from "@/lib/types";
import type { Outage, ServiceType, Severity } from "@/lib/types";

/**
 * Filter state (PRD section 4.2).
 *
 * Persisted to localStorage so a returning visitor sees their own view
 * immediately, before the server round-trip that loads saved preferences. The
 * server copy wins once it arrives — `hydrateFromServer` merges it in.
 */

interface FilterState {
  serviceTypes: ServiceType[];
  severities: Severity[];
  /**
   * Empty means "all providers", which keeps new providers visible by default.
   * [NO_PROVIDERS] means none; see toggleProviders.
   */
  providerIds: string[];
  /** Hours of recently-resolved outages to keep on the map. 0 hides them. */
  resolvedHours: number;
  /** Storm and hazard warnings layer. On by default: it is usually the only
   *  thing on the map in a quiet area, and it explains outages that follow. */
  showAdvisories: boolean;

  toggleServiceType: (type: ServiceType) => void;
  /** Replace the whole selection — the map's one-tap type chips. */
  setServiceTypes: (types: ServiceType[]) => void;
  toggleSeverity: (severity: Severity) => void;
  setSeverities: (severities: Severity[]) => void;
  setProviders: (ids: string[]) => void;
  setResolvedHours: (hours: number) => void;
  setShowAdvisories: (show: boolean) => void;
  selectAll: () => void;
  deselectAll: () => void;
  hydrateFromServer: (partial: {
    serviceTypes?: ServiceType[];
    severities?: Severity[];
    providerIds?: string[];
  }) => void;
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((v) => v !== value)
    : [...list, value];
}

/** Stands for "no provider at all": an empty list already means "all of them". */
export const NO_PROVIDERS = "none";

/**
 * Tick or untick `ids` in the provider list, given every provider there is.
 *
 * The stored list has two ends that an ordinary list cannot tell apart, so both
 * are normalized here: everything ticked goes back to the empty "all" (a full
 * list would hide providers added later, and count as an active filter), and
 * nothing ticked is NO_PROVIDERS rather than an empty list, which would tick
 * everything again.
 *
 * Several ids act as one group: if any of them is ticked they all come off.
 */
export function toggleProviders(current: string[], ids: string[], all: string[]): string[] {
  const selected = new Set(current.length === 0 ? all : current.filter((id) => all.includes(id)));
  const anySelected = ids.some((id) => selected.has(id));
  for (const id of ids) {
    if (anySelected) selected.delete(id);
    else selected.add(id);
  }

  if (selected.size === 0) return [NO_PROVIDERS];
  if (all.every((id) => selected.has(id))) return [];
  return all.filter((id) => selected.has(id));
}

type Selection = Pick<FilterState, "serviceTypes" | "severities" | "providerIds">;

/** True when some dimension has everything switched off, so nothing can match. */
export function nothingSelected({ serviceTypes, severities, providerIds }: Selection): boolean {
  return (
    serviceTypes.length === 0 || severities.length === 0 || providerIds.includes(NO_PROVIDERS)
  );
}

/**
 * The server's filter, applied again in the browser. While a new list loads the
 * old one stays on screen, and without this it kept showing outages the person
 * had just filtered out.
 */
export function matchesFilters(
  outage: Pick<Outage, "serviceType" | "severity" | "providerId">,
  { serviceTypes, severities, providerIds }: Selection,
): boolean {
  return (
    serviceTypes.includes(outage.serviceType) &&
    severities.includes(outage.severity) &&
    (providerIds.length === 0 ||
      (outage.providerId !== null && providerIds.includes(outage.providerId)))
  );
}

export const useFilters = create<FilterState>()(
  persist(
    (set) => ({
      serviceTypes: [...SERVICE_TYPES],
      severities: [...SEVERITIES],
      providerIds: [],
      resolvedHours: 0,
      showAdvisories: true,

      toggleServiceType: (type) =>
        set((s) => ({ serviceTypes: toggle(s.serviceTypes, type) })),

      setServiceTypes: (types) => set({ serviceTypes: types }),

      toggleSeverity: (severity) =>
        set((s) => ({ severities: toggle(s.severities, severity) })),

      setSeverities: (severities) => set({ severities }),

      setProviders: (ids) => set({ providerIds: ids }),

      setResolvedHours: (hours) => set({ resolvedHours: hours }),

      setShowAdvisories: (show) => set({ showAdvisories: show }),

      selectAll: () =>
        set({
          serviceTypes: [...SERVICE_TYPES],
          severities: [...SEVERITIES],
          // Back to the implicit "all", rather than pinning today's list.
          providerIds: [],
        }),

      deselectAll: () => set({ serviceTypes: [], severities: [] }),

      hydrateFromServer: (partial) =>
        set((s) => ({
          serviceTypes: partial.serviceTypes ?? s.serviceTypes,
          severities: partial.severities ?? s.severities,
          providerIds: partial.providerIds ?? s.providerIds,
        })),
    }),
    {
      // Bumped when showAdvisories was added; a v1 blob rehydrates with the
      // default rather than an undefined toggle.
      name: "outage-filters",
      version: 2,

      /**
       * "Nothing selected" is a legitimate thing to do in the filter sheet for
       * a moment, and a terrible thing to come back to a week later: the map
       * loads empty with no indication that a saved filter is the reason. It
       * is cleared on rehydrate, so a stored blank selection cannot outlive the
       * session that made it. Within a session the state is still allowed, and
       * the map says so — see TypeTabs.
       */
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        if (state.serviceTypes.length === 0) {
          state.setServiceTypes([...SERVICE_TYPES]);
        }
        if (state.severities.length === 0) {
          state.setSeverities([...SEVERITIES]);
        }
        if (state.providerIds.includes(NO_PROVIDERS)) {
          state.setProviders([]);
        }
      },
    },
  ),
);

/** True when nothing is filtered out — used to label the filter button. */
export function isDefaultFilter(state: {
  serviceTypes: ServiceType[];
  severities: Severity[];
  providerIds: string[];
}): boolean {
  return (
    state.serviceTypes.length === SERVICE_TYPES.length &&
    state.severities.length === SEVERITIES.length &&
    state.providerIds.length === 0
  );
}

/** How many dimensions are narrowed, for the badge on the filter button. */
export function activeFilterCount(state: {
  severities: Severity[];
  providerIds: string[];
}): number {
  // The service type is not counted: the tabs under the search bar show it,
  // and a badge on the filter button would mark the same choice twice.
  let count = 0;
  if (state.severities.length !== SEVERITIES.length) count += 1;
  if (state.providerIds.length > 0) count += 1;
  return count;
}
