import type { OutageArea } from "@/lib/types";

/**
 * One short line saying what the shaded area is, for the card over the map.
 * Short enough not to be cut off on a phone; the detail sheet has the total.
 */
export function areaNote(area: OutageArea | undefined | null): string | null {
  if (!area) return null;
  if (area.kind === "outline") {
    const { customersAffected: out, customersServed: total } = area;
    if (out !== null && total) return `${sharePercent(out / total)} of customers here are out`;
    return "Area reported by the utility";
  }
  return "Shaded area is approximate";
}

export function sharePercent(share: number): string {
  return share < 0.01 ? "Under 1%" : `${Math.round(Math.min(1, share) * 100)}%`;
}
