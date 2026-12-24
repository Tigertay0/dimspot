"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * Registers the service worker (public/sw.js), which receives push alerts and
 * opens the app without a connection. Skipped in development, where a worker
 * answering requests makes hot reload behave unpredictably.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((registration) => {
          watchForUpdate(registration);
          keepForOffline();
        })
        .catch((error) => {
          console.error("[sw] registration failed", error);
        });
    };

    // Wait for load so registration never competes with the first paint.
    if (document.readyState === "complete") {
      register();
      return;
    }
    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}

/** A new version, installed and waiting for this one to let go. */
let waiting: ServiceWorker | null = null;
const listeners = new Set<() => void>();

function watchForUpdate(registration: ServiceWorkerRegistration) {
  const check = (worker: ServiceWorker | null) => {
    // With no controller this is the first install, not an update.
    if (!worker || !navigator.serviceWorker.controller) return;
    waiting = worker;
    for (const notify of listeners) notify();
  };

  check(registration.waiting);
  registration.addEventListener("updatefound", () => {
    const installing = registration.installing;
    installing?.addEventListener("statechange", () => {
      if (installing.state === "installed") check(installing);
    });
  });
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => waiting !== null,
    () => false,
  );
}

/** Lets the new version take over, then loads the page again under it. */
export function applyUpdate() {
  navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), {
    once: true,
  });
  waiting?.postMessage({ type: "take-over" });
}

/**
 * On a first visit the page and its files are downloaded before the worker
 * exists, so it has seen none of them. This tells it what they were, as soon as
 * it is in charge; from then on it sees every download itself.
 */
function keepForOffline() {
  const worker = navigator.serviceWorker.controller;
  if (!worker) {
    navigator.serviceWorker.addEventListener("controllerchange", keepForOffline, { once: true });
    return;
  }
  const urls = performance
    .getEntriesByType("resource")
    .map((entry) => entry.name)
    .filter((name) => name.startsWith(`${window.location.origin}/_next/static/`));
  worker.postMessage({ type: "keep", page: window.location.pathname, urls: [...new Set(urls)] });
}
