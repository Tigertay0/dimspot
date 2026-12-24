import { afterEach, describe, expect, it, vi } from "vitest";
import { boundsAround, isWithinBounds } from "@/lib/geo";
import { triggersToFollow } from "@/lib/map/locate";
import { placeAt } from "@/lib/report-pin";
import { ApiError, request, shouldRetryQuery } from "@/lib/request";

const place = {
  id: "1",
  label: "10 Church Street, New York",
  latitude: 40.7118,
  longitude: -74.0105,
  zoom: 16,
  city: "New York",
  state: "New York",
  zipCode: null,
};

describe("placeAt", () => {
  const at = { latitude: 40.7118, longitude: -74.0105 };

  it("gives the address only for the exact spot it was looked up for", () => {
    expect(placeAt({ at, place }, { ...at })).toBe(place);
    expect(placeAt({ at, place }, { ...at, latitude: 40.72 })).toBeUndefined();
  });

  it("tells 'no address here' from 'not known yet'", () => {
    expect(placeAt({ at, place: null }, at)).toBeNull();
    expect(placeAt(null, at)).toBeUndefined();
  });
});

describe("triggersToFollow", () => {
  it("never switches tracking off from 'Show my location'", () => {
    expect(triggersToFollow({ following: true, errored: false })).toBe(0);
    expect(triggersToFollow({ following: false, errored: false })).toBe(1);
  });

  it("clears a failed fix before asking again", () => {
    expect(triggersToFollow({ following: true, errored: true })).toBe(2);
  });
});

describe("boundsAround", () => {
  it("holds the place it is around and shrinks with zoom", () => {
    const view = { latitude: 41.88, longitude: -87.63 };
    const city = boundsAround({ ...view, zoom: 11 });
    const street = boundsAround({ ...view, zoom: 15 });
    expect(isWithinBounds(view, city)).toBe(true);
    expect(city.maxLng - city.minLng).toBeCloseTo((street.maxLng - street.minLng) * 16);
  });
});

describe("request", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the status, so a missing outage is told apart from a failed request", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ error: "That outage no longer exists" }, { status: 404 }),
    );
    const error = await request("/api/outages/x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, message: "That outage no longer exists" });
  });

  it("retries a dropped connection or a 5xx once, and never a 4xx", () => {
    expect(shouldRetryQuery(0, new TypeError("Failed to fetch"))).toBe(true);
    expect(shouldRetryQuery(0, new ApiError("down", 503))).toBe(true);
    expect(shouldRetryQuery(1, new ApiError("down", 503))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError("slow down", 429))).toBe(false);
  });
});
