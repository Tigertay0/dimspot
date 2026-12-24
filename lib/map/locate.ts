/**
 * What the shell's locate button should do to MapLibre's GeolocateControl.
 *
 * The control's trigger() is a toggle: pressed while it is following (or still
 * waiting for a fix) it switches tracking off and removes the dot, and after a
 * failed fix the first press only switches it off. "Show my location" is not a
 * toggle, so the button counts how many triggers get it to "following":
 * none when it already is, two when it has to be cleared first.
 */
export interface LocateState {
  /** Between trackuserlocationstart and trackuserlocationend. */
  following: boolean;
  /** The last fix failed for a reason other than a refusal. */
  errored: boolean;
}

export function triggersToFollow({ following, errored }: LocateState): 0 | 1 | 2 {
  if (errored) return 2;
  return following ? 0 : 1;
}
