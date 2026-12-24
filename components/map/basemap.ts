import type { StyleSpecification } from "maplibre-gl";
import { DAY_LAND, NIGHT_LAND } from "@/lib/map/brand-style";

/**
 * Basemap styles.
 *
 * MapLibre + OpenFreeMap needs no access token and has no request quota, which
 * is why this app does not depend on Mapbox. If you would rather use a hosted
 * provider, set NEXT_PUBLIC_MAP_STYLE_URL (and its dark counterpart) to any
 * style URL and nothing else has to change.
 *
 * Positron and its dark sibling are deliberately low-contrast greyscale: the
 * outage markers are the only saturated colour on screen, so severity reads at
 * a glance instead of competing with the map.
 */

const LIGHT =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ??
  "https://tiles.openfreemap.org/styles/positron";

const DARK =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL_DARK ??
  "https://tiles.openfreemap.org/styles/dark";

export function basemapUrl(theme: "light" | "dark"): string {
  return theme === "dark" ? DARK : LIGHT;
}

/**
 * An empty map in the land color, used when the tile host cannot be reached.
 * Outages, clustering and every interaction still work on it: the app loses its
 * backdrop, not the page.
 */
export const BLANK_STYLE: Record<"light" | "dark", StyleSpecification> = {
  light: blank(DAY_LAND),
  dark: blank(NIGHT_LAND),
};

function blank(color: string): StyleSpecification {
  return {
    version: 8,
    sources: {},
    layers: [{ id: "background", type: "background", paint: { "background-color": color } }],
  };
}
