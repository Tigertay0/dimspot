import { describe, expect, it } from "vitest";
import { STREET, YOURS, buildStreet, darkAt, darkFrom, outageOrder } from "@/lib/landing/street";

const houses = buildStreet();

describe("the homepage street", () => {
  it("draws one house per report, the same every time", () => {
    expect(houses).toHaveLength(41);
    expect(buildStreet()).toEqual(houses);
  });

  it("keeps every window inside its house", () => {
    for (const house of houses) {
      for (const pane of house.windows) {
        expect(pane.x).toBeGreaterThan(house.x);
        expect(pane.x + pane.width).toBeLessThan(house.x + house.width);
        expect(pane.y + pane.height).toBeLessThan(house.y + house.height);
      }
    }
  });

  it("puts your house in the middle, lit, and takes it first", () => {
    const yours = houses[YOURS];
    expect(yours.x + yours.width / 2).toBeCloseTo(STREET.width / 2, 0);
    expect(yours.windows.length).toBeGreaterThan(3);
    expect(outageOrder(houses)[0]).toBe(yours.id);
    expect(new Set(outageOrder(houses)).size).toBe(41);
  });

  it("counts the houses that are dark, up to all of them", () => {
    expect(darkAt(0, 41)).toBe(0);
    expect(darkAt(0.1, 41)).toBe(1);
    expect(darkAt(0.9, 41)).toBe(41);
    for (let n = 0; n < 41; n++) {
      // The house and the figure change at the same point of the scroll.
      expect(darkAt(darkFrom(n, 41) + 1e-4, 41)).toBe(n + 1);
      if (n > 0) expect(darkAt(darkFrom(n, 41) - 1e-3, 41)).toBe(n);
    }
  });
});
