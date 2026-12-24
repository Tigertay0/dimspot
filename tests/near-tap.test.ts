import { describe, expect, it } from "vitest";
import { heatLayer } from "@/components/map/heat-layer";
import { outagesNear } from "@/lib/map/near-tap";

const project = ({ latitude, longitude }: { latitude: number; longitude: number }) => ({
  x: longitude * 10,
  y: latitude * 10,
});
const at = (longitude: number, latitude: number) => ({ longitude, latitude });

describe("tapping the heat map", () => {
  it("finds every outage in the warm spot, and only those", () => {
    const spot = [at(10, 10), at(12, 11)];
    expect(outagesNear([...spot, at(20, 10)], { x: 105, y: 105 }, project)).toEqual(spot);
  });

  it("finds nothing on bare map", () => {
    expect(outagesNear([at(10, 10)], { x: 300, y: 300 }, project)).toEqual([]);
  });

  it("fades out through amber, not through gray", () => {
    const ramp = (heatLayer as unknown as { paint: Record<string, unknown[]> }).paint["heatmap-color"];
    // The stop at zero density must share the color of the next one: from
    // transparent black, every spot gets a dirty edge.
    expect(String(ramp[4])).toMatch(/^rgba\(255, 178, 26, 0\)$/);
  });
});
