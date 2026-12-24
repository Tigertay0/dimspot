/** How far from a warm spot a tap still counts as being on it, in pixels. */
export const TAP_REACH_PX = 30;

interface Placed {
  latitude: number;
  longitude: number;
}

/**
 * The outages under a tap on the heat map, which has nothing of its own to
 * press. `project` gives a place's position on screen.
 */
export function outagesNear<T extends Placed>(
  outages: T[],
  tap: { x: number; y: number },
  project: (place: Placed) => { x: number; y: number },
  reach = TAP_REACH_PX,
): T[] {
  return outages.filter((outage) => {
    const at = project(outage);
    return Math.hypot(at.x - tap.x, at.y - tap.y) <= reach;
  });
}
