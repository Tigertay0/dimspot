import { describe, expect, it } from "vitest";
import { KEEP_FOR_MS, knownBefore, type LastOutages } from "@/lib/offline/last-outages";
import { NO_PROVIDERS } from "@/lib/store/filters";
import { SERVICE_TYPES, SEVERITIES, type Outage } from "@/lib/types";

const NOW = Date.UTC(2026, 11, 24, 12);
const everything = { serviceTypes: [...SERVICE_TYPES], severities: [...SEVERITIES], providerIds: [] };
const newYork = { minLat: 40, maxLat: 42, minLng: -75, maxLng: -73 };

const outage = (id: string, over: Partial<Outage> = {}) =>
  ({
    id,
    latitude: 40.7,
    longitude: -74,
    serviceType: "power",
    severity: "complete",
    providerId: "con-ed",
    scope: "local",
    ...over,
  }) as Outage;

const saved = (over: Partial<LastOutages> = {}): LastOutages => ({
  at: NOW - 60 * 60 * 1000,
  bounds: newYork,
  view: { latitude: 41, longitude: -74, zoom: 8 },
  filters: everything,
  outages: [outage("city"), outage("albany", { latitude: 41.9 })],
  ...over,
});

describe("knownBefore", () => {
  it("gives the saved outages of the area on screen, with their time", () => {
    const city = { minLat: 40.5, maxLat: 41, minLng: -74.5, maxLng: -73.5 };
    const known = knownBefore(saved(), city, everything, NOW);
    expect(known?.outages.map((o) => o.id)).toEqual(["city"]);
    expect(known).toMatchObject({ at: NOW - 60 * 60 * 1000, covered: true });
  });

  it("does not call an area it never asked about clear", () => {
    const denver = { minLat: 39, maxLat: 40, minLng: -105.5, maxLng: -104.5 };
    expect(knownBefore(saved(), denver, everything, NOW)).toMatchObject({ outages: [], covered: false });
  });

  it("knows less when the saved list was filtered", () => {
    const powerOnly = saved({ filters: { ...everything, serviceTypes: ["power"] } });
    expect(knownBefore(powerOnly, newYork, everything, NOW)?.covered).toBe(false);
    expect(
      knownBefore(powerOnly, newYork, { ...everything, serviceTypes: ["power"] }, NOW)?.covered,
    ).toBe(true);

    const oneProvider = saved({ filters: { ...everything, providerIds: ["con-ed"] } });
    expect(knownBefore(oneProvider, newYork, everything, NOW)?.covered).toBe(false);
    expect(
      knownBefore(oneProvider, newYork, { ...everything, providerIds: [NO_PROVIDERS] }, NOW)?.covered,
    ).toBe(true);
  });

  it("applies the filters chosen since", () => {
    const list = saved({ outages: [outage("p"), outage("i", { serviceType: "internet" })] });
    const known = knownBefore(list, newYork, { ...everything, serviceTypes: ["internet"] }, NOW);
    expect(known?.outages.map((o) => o.id)).toEqual(["i"]);
  });

  it("keeps a network-wide outage wherever the map is", () => {
    const list = saved({ outages: [outage("carrier", { scope: "national", latitude: 39, longitude: -98 })] });
    expect(knownBefore(list, newYork, everything, NOW)?.outages).toHaveLength(1);
  });

  it("drops a list older than a day, and copes with none", () => {
    expect(knownBefore(saved({ at: NOW - KEEP_FOR_MS - 1 }), newYork, everything, NOW)).toBeNull();
    expect(knownBefore(null, newYork, everything, NOW)).toBeNull();
    expect(knownBefore(saved(), null, everything, NOW)).toBeNull();
  });
});
