/**
 * Service worker: push alerts, and opening the app without a connection.
 *
 * What it keeps: the app's pages and the built files they use. What it never
 * keeps: anything from /api. A stale outage served as if it were an answer is
 * worse than none, so the page itself holds the last list it was given and
 * shows it with its time (lib/offline/last-outages.ts).
 *
 * A new version waits until the open tabs are closed or the person accepts it
 * (components/layout/update-prompt.tsx). Bump VERSION when this file changes
 * what it keeps or how.
 */

const VERSION = "v4";
const PAGES = `dimspot-pages-${VERSION}`;
const FILES = `dimspot-files-${VERSION}`;

const OFFLINE_PAGE = "/offline.html";
/** Kept as they are visited, under their path: their HTML is the same for everyone. */
const KEPT_PAGES = ["/", "/map"];
/** How long a page may take before the kept copy is shown instead. */
const PATIENCE_MS = 4000;
/** Built files kept. One release of the app uses about 50. */
const MAX_FILES = 200;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((cache) => cache.add(OFFLINE_PAGE))
      // On a first install nothing is running yet, so there is nothing to wait for.
      .then(() => (self.registration.active ? undefined : self.skipWaiting())),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("dimspot-") && key !== PAGES && key !== FILES)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "take-over") self.skipWaiting();
  if (event.data?.type === "keep" && Array.isArray(event.data.urls)) {
    event.waitUntil(Promise.all([keepPage(event.data.page), keepFiles(event.data.urls)]));
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") event.respondWith(openPage(event, url.pathname));
  else if (isBuiltFile(url)) event.respondWith(builtFile(event));
});

/** The page from the network, or the kept copy when that fails or drags on. */
async function openPage(event, path) {
  const cache = await caches.open(PAGES);
  const kept = KEPT_PAGES.includes(path) ? await cache.match(path) : undefined;

  const fresh = fetch(event.request);
  // Registered now, so a page that arrives after the kept one was shown is
  // still stored. Only a page that worked: an error page kept here would come
  // back every time the connection drops.
  event.waitUntil(
    fresh.then(
      (response) =>
        response.ok && KEPT_PAGES.includes(path) ? cache.put(path, response.clone()) : undefined,
      () => undefined,
    ),
  );

  if (!kept) {
    return fresh.catch(async () => (await cache.match(OFFLINE_PAGE)) ?? Response.error());
  }
  return Promise.race([
    fresh.then(
      (response) => (response.status >= 500 ? kept : response),
      () => kept,
    ),
    new Promise((resolve) => setTimeout(() => resolve(kept), PATIENCE_MS)),
  ]);
}

/** Built files have a hash of their contents in the name, so a kept one is never out of date. */
function isBuiltFile(url) {
  return url.pathname.startsWith("/_next/static/");
}

async function builtFile(event) {
  const cache = await caches.open(FILES);
  const kept = await cache.match(event.request.url);
  if (kept) return kept;
  const response = await fetch(event.request);
  if (response.ok) event.waitUntil(cache.put(event.request.url, response.clone()));
  return response;
}

async function keepPage(path) {
  if (!KEPT_PAGES.includes(path)) return;
  const cache = await caches.open(PAGES);
  if (await cache.match(path)) return;
  const response = await fetch(path).catch(() => null);
  if (response?.ok) await cache.put(path, response);
}

async function keepFiles(urls) {
  const wanted = urls.filter((url) => {
    try {
      const parsed = new URL(url);
      return parsed.origin === self.location.origin && isBuiltFile(parsed);
    } catch {
      return false;
    }
  });
  const cache = await caches.open(FILES);
  await Promise.all(
    wanted.map(async (url) => {
      if (await cache.match(url)) return;
      const response = await fetch(url).catch(() => null);
      if (response?.ok) await cache.put(url, response);
    }),
  );

  // Oldest first, but never one the open page is using.
  const files = await cache.keys();
  const spare = files.filter((file) => !wanted.includes(file.url));
  const excess = Math.max(0, files.length - MAX_FILES);
  await Promise.all(spare.slice(0, excess).map((file) => cache.delete(file)));
}

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "Dimspot", body: event.data.text(), url: "/map" };
  }

  event.waitUntil(
    self.registration.showNotification(payload.title ?? "Dimspot", {
      body: payload.body ?? "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-72.png",
      // Re-notifying about the same outage replaces the previous alert rather
      // than stacking a second one.
      tag: payload.tag ?? "outage",
      renotify: false,
      data: { url: payload.url ?? "/map" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(show(event.notification.data?.url ?? "/map"));
});

/** Opens the address in a tab that is already there, or in a new one. */
async function show(target) {
  const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const tab = tabs.find((client) => new URL(client.url).pathname === "/map") ?? tabs[0];
  if (tab) {
    try {
      // Focus first: a browser only allows it straight after the tap.
      await tab.focus();
      if (await tab.navigate(target)) return;
    } catch {
      // A tab this worker does not control cannot be sent anywhere.
    }
  }
  await self.clients.openWindow(target);
}
