"use client";

import type { StyleSpecification } from "maplibre-gl";
import { useEffect, useState } from "react";
import { brandStyle } from "@/lib/map/brand-style";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { basemapUrl } from "./basemap";

type Theme = "light" | "dark";

/**
 * The basemap in the app's palette (the same night navy and dusk cream as the
 * landing page). OpenFreeMap's greyscale styles are fetched once and recoloured
 * layer by layer; see lib/map/brand-style.ts for what each group is given.
 */
const cache = new Map<Theme, StyleSpecification>();
const OTHER: Record<Theme, Theme> = { dark: "light", light: "dark" };

const pending = new Map<Theme, Promise<StyleSpecification>>();

function fetchTinted(theme: Theme): Promise<StyleSpecification> {
  const ready = cache.get(theme);
  if (ready) return Promise.resolve(ready);
  const running = pending.get(theme);
  if (running) return running;
  const request = fetch(basemapUrl(theme))
    .then((res) => {
      if (!res.ok) throw new Error(`basemap style ${res.status}`);
      return res.json() as Promise<StyleSpecification>;
    })
    .then((raw) => {
      const tinted = brandStyle(raw, theme);
      cache.set(theme, tinted);
      return tinted;
    })
    .finally(() => pending.delete(theme));
  pending.set(theme, request);
  return request;
}

/**
 * Starts the download of the basemap's style without waiting for the map
 * library, so the two arrive side by side instead of one after the other.
 */
export function preloadBasemap(theme: Theme) {
  // The map asks again when it mounts and deals with a failure there.
  fetchTinted(theme).catch(() => {});
}

/**
 * Returns the tinted style for `theme`, or the plain style URL if the style
 * cannot be fetched. `null` only before the very first answer, so the map is
 * created once with its final style (a style swap before MapLibre's `load`
 * stops `onLoad`). After that a theme switch keeps showing the previous style
 * until the new one arrives, so the map never unmounts and keeps its view; the
 * other theme is prefetched so a switch is usually instant.
 */
export function useTintedBasemap(theme: Theme): StyleSpecification | string | null {
  // Answers that arrived after mount, per theme; the module cache covers the rest.
  const [loaded, setLoaded] = useState<Partial<Record<Theme, StyleSpecification | string>>>({});
  // Until hydration ends, `theme` is the server's default, not the saved choice:
  // waiting means the map is created with the style it will keep.
  const hydrated = useHydrated();

  useEffect(() => {
    if (!hydrated) return;
    let gone = false;
    const leave = () => {
      gone = true;
    };
    const prefetchOther = () => {
      const other = OTHER[theme];
      if (!cache.has(other)) {
        fetchTinted(other).catch((error: unknown) => {
          console.debug("Could not prefetch the other basemap theme", error);
        });
      }
    };
    if (cache.has(theme)) {
      prefetchOther();
      return leave;
    }
    const url = basemapUrl(theme);
    fetchTinted(theme)
      .then((tinted) => {
        if (gone) return;
        setLoaded((prev) => ({ ...prev, [theme]: tinted }));
        prefetchOther();
      })
      .catch((error: unknown) => {
        if (gone) return;
        // The untinted style still works; the map just keeps its greyscale look.
        console.warn("Could not tint the basemap, using the plain style", error);
        setLoaded((prev) => ({ ...prev, [theme]: url }));
      });
    return leave;
  }, [theme, hydrated]);

  if (!hydrated) return null;
  const other = OTHER[theme];
  return cache.get(theme) ?? loaded[theme] ?? cache.get(other) ?? loaded[other] ?? null;
}
