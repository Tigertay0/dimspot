import { useSyncExternalStore, type ComponentType } from "react";

/**
 * A part of the app that downloads separately from the page: the map, and the
 * sheets nobody has opened yet.
 *
 * Not `React.lazy`, for one reason: when its download fails, `lazy` throws for
 * good and takes the whole page down. Here a failed download is a state the
 * page can explain, and the next attempt starts a new one. That matters twice
 * for this app: on a poor connection, and just after a release, when a tab
 * opened earlier asks for a file that is no longer there.
 */
export interface LazyPart<P> {
  /** Starts the download, or does nothing if it is under way or done. */
  load: () => void;
  subscribe: (onChange: () => void) => () => void;
  read: () => LazyState<P>;
}

export interface LazyState<P> {
  /** The component, once it has arrived. */
  Part: ComponentType<P> | null;
  /** The last download failed. Cleared when another one starts. */
  failed: boolean;
}

const WAITING = { Part: null, failed: false };

export function lazyPart<P>(download: () => Promise<ComponentType<P>>): LazyPart<P> {
  let state: LazyState<P> = WAITING;
  let loading = false;
  const listeners = new Set<() => void>();

  const set = (next: LazyState<P>) => {
    state = next;
    for (const notify of listeners) notify();
  };

  return {
    load() {
      if (loading || state.Part) return;
      loading = true;
      if (state.failed) set(WAITING);
      download().then(
        (Part) => {
          loading = false;
          set({ Part, failed: false });
        },
        (error: unknown) => {
          loading = false;
          console.warn("Part of the app did not download", error);
          set({ Part: null, failed: true });
        },
      );
    },
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    read: () => state,
  };
}

/** Follows a part. Nothing is drawn for it on the server or while hydrating. */
export function useLazyPart<P>(part: LazyPart<P>): LazyState<P> {
  return useSyncExternalStore(part.subscribe, part.read, () => WAITING);
}
