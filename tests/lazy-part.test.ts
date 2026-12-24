import { describe, expect, it, vi } from "vitest";
import { lazyPart } from "@/lib/lazy-part";

const Sheet = () => null;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("lazyPart", () => {
  it("downloads once, however often it is asked", async () => {
    const download = vi.fn(() => Promise.resolve(Sheet));
    const part = lazyPart(download);
    part.load();
    part.load();
    await settle();
    part.load();

    expect(download).toHaveBeenCalledTimes(1);
    expect(part.read()).toEqual({ Part: Sheet, failed: false });
  });

  it("reports a failed download, then tries again when asked", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const download = vi
      .fn<() => Promise<typeof Sheet>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(Sheet);
    const part = lazyPart(download);
    const seen: boolean[] = [];
    part.subscribe(() => seen.push(part.read().failed));

    part.load();
    await settle();
    expect(part.read()).toEqual({ Part: null, failed: true });

    part.load();
    // The old failure is gone at once, so nobody reacts to it twice.
    expect(part.read().failed).toBe(false);
    await settle();
    expect(part.read().Part).toBe(Sheet);
    expect(seen).toEqual([true, false, false]);
  });

  it("stops telling a listener that has left", async () => {
    const part = lazyPart(() => Promise.resolve(Sheet));
    const listener = vi.fn();
    part.subscribe(listener)();
    part.load();
    await settle();
    expect(listener).not.toHaveBeenCalled();
  });
});
