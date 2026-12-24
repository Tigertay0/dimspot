import { describe, expect, it } from "vitest";
import {
  NO_PROVIDERS,
  activeFilterCount,
  matchesFilters,
  nothingSelected,
  toggleProviders,
} from "@/lib/store/filters";
import { SERVICE_TYPES, SEVERITIES } from "@/lib/types";

const ALL = ["comed", "pepco", "xfinity"];
const everything = { serviceTypes: [...SERVICE_TYPES], severities: [...SEVERITIES], providerIds: [] };

describe("toggleProviders", () => {
  it("leaves 'all' by listing everyone but the one unticked", () => {
    expect(toggleProviders([], ["pepco"], ALL)).toEqual(["comed", "xfinity"]);
  });

  it("does not tick everything again when the last one is unticked", () => {
    const result = toggleProviders(["comed"], ["comed"], ALL);
    expect(result).toEqual([NO_PROVIDERS]);
    expect(nothingSelected({ ...everything, providerIds: result })).toBe(true);
  });

  it("goes back to 'all' when the last missing one is ticked, so no filter counts as active", () => {
    const result = toggleProviders(["comed", "xfinity"], ["pepco"], ALL);
    expect(result).toEqual([]);
    expect(activeFilterCount({ severities: [...SEVERITIES], providerIds: result })).toBe(0);
  });

  it("starts from nothing after everything was unticked", () => {
    expect(toggleProviders([NO_PROVIDERS], ["pepco"], ALL)).toEqual(["pepco"]);
  });

  it("clears a partly ticked group, and forgets providers that no longer exist", () => {
    expect(toggleProviders(["comed", "retired", "xfinity"], ["comed", "pepco"], ALL)).toEqual([
      "xfinity",
    ]);
  });
});

describe("matchesFilters", () => {
  const outage = { serviceType: "power", severity: "degraded", providerId: null } as const;

  it("keeps an outage with no provider only while every provider is shown", () => {
    expect(matchesFilters(outage, everything)).toBe(true);
    expect(matchesFilters(outage, { ...everything, providerIds: ["comed"] })).toBe(false);
  });

  it("drops a type or severity that was just switched off", () => {
    expect(matchesFilters(outage, { ...everything, serviceTypes: ["internet"] })).toBe(false);
    expect(matchesFilters(outage, { ...everything, severities: ["complete"] })).toBe(false);
  });
});
