import { useSyncExternalStore } from "react";
import { isWithinBounds } from "@/lib/geo";
import { matchesFilters, NO_PROVIDERS } from "@/lib/store/filters";
import type { BoundingBox, Outage, ServiceType, Severity } from "@/lib/types";

/**
 * The last outage list the server gave this browser, kept for when there is no
 * connection. A power cut often takes the home internet with it, so "what did
 * the map say an hour ago" is a fair question exactly when it cannot be asked.
 *
 * It is never mixed with live data and never shown without its time.
 */
export interface LastOutages {
  /** When the server answered, in milliseconds. */
  at: number;
  /** The area that was asked for. Nothing is known outside it. */
  bounds: BoundingBox;
  /** Where the map was, so the app can open on the same place. */
  view: { latitude: number; longitude: number; zoom: number };
  /** The filters it was asked with. What they left out is not known either. */
  filters: Filters;
  outages: Outage[];
}

interface Filters {
  serviceTypes: ServiceType[];
  severities: Severity[];
  providerIds: string[];
}

/** After a day the list says nothing about now, so it is not shown at all. */
export const KEEP_FOR_MS = 24 * 60 * 60 * 1000;

const KEY = "dimspot-last-outages";

export interface KnownBefore {
  at: number;
  /** The outages known then that are in this area and pass these filters. */
  outages: Outage[];
  /** False when the area or the filters reach past what was saved. */
  covered: boolean;
}

/** What the saved list can say about an area, or null if it is no use. */
export function knownBefore(
  last: LastOutages | null,
  area: BoundingBox | null,
  filters: Filters,
  now: number,
): KnownBefore | null {
  if (!last || !area || now - last.at > KEEP_FOR_MS) return null;

  const outages = last.outages.filter(
    (outage) =>
      (outage.scope === "national" || isWithinBounds(outage, area)) &&
      matchesFilters(outage, filters),
  );
  return {
    at: last.at,
    outages,
    covered: contains(last.bounds, area) && asWide(last.filters, filters),
  };
}

/** Room for the rounding between the area asked for and the one on screen. */
const SLACK_DEGREES = 0.002;

function contains(outer: BoundingBox, inner: BoundingBox): boolean {
  return (
    inner.minLat >= outer.minLat - SLACK_DEGREES &&
    inner.maxLat <= outer.maxLat + SLACK_DEGREES &&
    inner.minLng >= outer.minLng - SLACK_DEGREES &&
    inner.maxLng <= outer.maxLng + SLACK_DEGREES
  );
}

function asWide(saved: Filters, asked: Filters): boolean {
  const all = <T>(wanted: T[], had: T[]) => wanted.every((value) => had.includes(value));
  return (
    all(asked.serviceTypes, saved.serviceTypes) &&
    all(asked.severities, saved.severities) &&
    // An empty provider list means every provider.
    (saved.providerIds.length === 0 ||
      asked.providerIds.includes(NO_PROVIDERS) ||
      (asked.providerIds.length > 0 && all(asked.providerIds, saved.providerIds)))
  );
}

let current: LastOutages | null | undefined;
const listeners = new Set<() => void>();
let writing: ReturnType<typeof setTimeout> | undefined;

export function rememberOutages(last: LastOutages) {
  current = last;
  for (const notify of listeners) notify();
  // Panning brings a new list every second or so; only the one it rests on
  // is worth writing out.
  clearTimeout(writing);
  writing = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(last));
    } catch {
      // Storage is full or blocked: it still works until the page is closed.
    }
  }, 1000);
}

function read(): LastOutages | null {
  if (current === undefined) {
    current = null;
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as LastOutages | null;
      if (saved && typeof saved.at === "number" && saved.bounds && saved.view && saved.filters && Array.isArray(saved.outages)) {
        current = saved;
      }
    } catch {
      // Unreadable, so there is nothing saved.
    }
  }
  return current;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function useLastOutages(): LastOutages | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
