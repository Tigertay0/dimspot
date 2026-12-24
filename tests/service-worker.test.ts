import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const SOURCE = readFileSync(path.resolve(import.meta.dirname, "../public/sw.js"), "utf8");
const ORIGIN = "https://dimspot.test";

/** Just enough of a browser to run public/sw.js and ask it things. */
function start() {
  const stores = new Map<string, Map<string, Response>>();
  const key = (request: string | Request) =>
    new URL(typeof request === "string" ? request : request.url, ORIGIN).href;
  const network = vi.fn<(request: Request | string) => Promise<Response>>();

  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      match: async (request: string | Request) => store.get(key(request))?.clone(),
      put: async (request: string | Request, response: Response) => void store.set(key(request), response),
      add: async (url: string) => void store.set(key(url), await network(url)),
      keys: async () => [...store.keys()].map((url) => ({ url })),
      delete: async (request: { url: string }) => store.delete(request.url),
    };
  };

  const handlers = new Map<string, (event: unknown) => void>();
  const self = {
    location: { origin: ORIGIN },
    registration: { active: null as unknown },
    clients: { claim: vi.fn(async () => {}) },
    skipWaiting: vi.fn(async () => {}),
    addEventListener: (type: string, handler: (event: unknown) => void) => handlers.set(type, handler),
  };
  vm.runInNewContext(SOURCE, {
    self,
    caches: { open, keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name) },
    fetch: network,
    Response,
    URL,
    // Looked up when called, so a test can stand in its own clock.
    setTimeout: (run: () => void, ms: number) => setTimeout(run, ms),
  });

  const send = async (type: string, fields: object = {}) => {
    const work: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    handlers.get(type)!({
      ...fields,
      waitUntil: (promise: Promise<unknown>) => work.push(promise),
      respondWith: (promise: Promise<Response>) => (answer = promise),
    });
    const response = await answer;
    await Promise.all(work);
    return response;
  };
  const get = (url: string, mode = "navigate") =>
    send("fetch", { request: { url: ORIGIN + url, method: "GET", mode } });

  return { self, stores, network, send, get };
}

const page = (body: string, status = 200) => new Response(body, { status });

describe("service worker", () => {
  let worker: ReturnType<typeof start>;
  beforeEach(async () => {
    worker = start();
    worker.network.mockImplementation(async (request) =>
      page(String(typeof request === "string" ? request : new URL(request.url).pathname)),
    );
    await worker.send("install");
    await worker.send("message", { data: { type: "keep", page: "/map", urls: [] } });
  });

  it("leaves the API alone, so an outage is never served from a cache", async () => {
    expect(await worker.get("/api/outages", "cors")).toBeUndefined();
  });

  it("opens the map without a connection, and explains any other page", async () => {
    worker.network.mockRejectedValue(new TypeError("offline"));
    expect(await (await worker.get("/map?outage=1"))!.text()).toBe("/map");
    expect(await (await worker.get("/somewhere"))!.text()).toBe("/offline.html");
  });

  it("does not keep an error page", async () => {
    worker.network.mockResolvedValue(page("broken", 500));
    // The kept copy stands in for it, too.
    expect(await (await worker.get("/map"))!.text()).toBe("/map");
    worker.network.mockRejectedValue(new TypeError("offline"));
    expect(await (await worker.get("/map"))!.text()).toBe("/map");
  });

  it("shows the kept page when the network takes too long", async () => {
    vi.useFakeTimers();
    let arrive: (response: Response) => void = () => {};
    worker.network.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    const answer = worker.get("/map");
    await vi.advanceTimersByTimeAsync(4000);
    vi.useRealTimers();
    arrive(page("newer"));
    expect(await (await answer)!.text()).toBe("/map");

    // The late one was kept for next time.
    worker.network.mockRejectedValue(new TypeError("offline"));
    expect(await (await worker.get("/map"))!.text()).toBe("newer");
  });

  it("keeps the built files a page reports, and nothing else it names", async () => {
    await worker.send("message", {
      data: {
        type: "keep",
        page: "/lights-out",
        urls: [`${ORIGIN}/_next/static/a.js`, `${ORIGIN}/api/session`, "https://elsewhere.test/_next/static/b.js", "?"],
      },
    });
    expect([...worker.stores.get("dimspot-files-v4")!.keys()]).toEqual([`${ORIGIN}/_next/static/a.js`]);
    expect([...worker.stores.get("dimspot-pages-v4")!.keys()]).toEqual([
      `${ORIGIN}/offline.html`,
      `${ORIGIN}/map`,
    ]);

    worker.network.mockRejectedValue(new TypeError("offline"));
    expect(await (await worker.get("/_next/static/a.js", "cors"))!.text()).toContain("/_next/static/a.js");
  });

  it("takes over at once when first installed, and waits to be asked after that", async () => {
    expect(worker.self.skipWaiting).toHaveBeenCalledTimes(1);

    const update = start();
    update.network.mockImplementation(async () => page("x"));
    update.self.registration.active = {};
    await update.send("install");
    expect(update.self.skipWaiting).not.toHaveBeenCalled();
    await update.send("message", { data: { type: "take-over" } });
    expect(update.self.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it("clears out caches from older versions, and only its own", async () => {
    worker.stores.set("dimspot-shell-v3", new Map());
    worker.stores.set("someone-elses", new Map());
    await worker.send("activate");
    expect([...worker.stores.keys()].sort()).toEqual([
      "dimspot-files-v4",
      "dimspot-pages-v4",
      "someone-elses",
    ]);
  });
});
