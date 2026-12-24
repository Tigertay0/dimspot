"use client";

import type { StyleSpecification } from "maplibre-gl";
import { useEffect, useState } from "react";
import { brandStyle } from "@/lib/map/brand-style";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { BLANK_STYLE, basemapUrl } from "./basemap";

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

/** How long to wait before asking for a style again after it failed. */
const RETRY_MS = 30_000;

/**
 * Returns the tinted style for `theme`, or a blank map in its land color while
 * the style cannot be fetched. `null` only before the very first answer, so the
 * map is created once with its final style (a style swap before MapLibre's
 * `load` stops `onLoad`). After that a theme switch keeps showing the previous
 * style until the new one arrives, so the map never unmounts and keeps its view;
 * the other theme is prefetched so a switch is usually instant.
 */
export function useTintedBasemap(theme: Theme): StyleSpecification | null {
  // Answers that arrived after mount, per theme; the module cache covers the rest.
  const [loaded, setLoaded] = useState<Partial<Record<Theme, StyleSpecification>>>({});
  // Until hydration ends, `theme` is the server's default, not the saved choice:
  // waiting means the map is created with the style it will keep.
  const hydrated = useHydrated();

  useEffect(() => {
    if (!hydrated) return;
    let gone = false;
    let retry: ReturnType<typeof setTimeout> | undefined;

    const get = () => {
      clearTimeout(retry);
      fetchTinted(theme)
        .then((tinted) => {
          if (gone) return;
          window.removeEventListener("online", get);
          setLoaded((prev) => ({ ...prev, [theme]: tinted }));
          fetchTinted(OTHER[theme]).catch((error: unknown) => {
            console.debug("Could not prefetch the other basemap theme", error);
          });
        })
        .catch((error: unknown) => {
          if (gone) return;
          console.warn("Could not load the basemap; outages show on a blank map", error);
          setLoaded((prev) => ({ ...prev, [theme]: BLANK_STYLE[theme] }));
          retry = setTimeout(get, RETRY_MS);
        });
    };

    window.addEventListener("online", get);
    get();
    return () => {
      gone = true;
      clearTimeout(retry);
      window.removeEventListener("online", get);
    };
  }, [theme, hydrated]);

  if (!hydrated) return null;
  const other = OTHER[theme];
  return cache.get(theme) ?? loaded[theme] ?? cache.get(other) ?? loaded[other] ?? null;
}
