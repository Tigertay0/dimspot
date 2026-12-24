import type { GeocodeResult } from "@/lib/types";

export interface Point {
  latitude: number;
  longitude: number;
}

/** An address together with the exact spot it was looked up for. */
export interface PlaceLookup {
  at: Point;
  place: GeocodeResult | null;
}

/**
 * The address for `point`, or undefined while it is not known yet.
 *
 * An address only describes the spot it was looked up for. Showing or sending
 * the last one that came back put the previous street's name on a report whose
 * pin had already moved.
 */
export function placeAt(
  lookup: PlaceLookup | null,
  point: Point | null,
): GeocodeResult | null | undefined {
  if (!lookup || !point) return undefined;
  const same =
    lookup.at.latitude === point.latitude && lookup.at.longitude === point.longitude;
  return same ? lookup.place : undefined;
}
