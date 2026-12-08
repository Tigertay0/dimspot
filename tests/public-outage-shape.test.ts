import { describe, expect, it } from "vitest";
import { LocalRepository } from "@/lib/data/local-repo";

// Reports are shown as anonymous ("Neighbor"), so what the public API returns
// must not let a reader group them by author.
describe("public outage objects", () => {
  it("carry no author id, while the server can still look the reporter up", async () => {
    const repo = new LocalRepository();
    const reporter = "guest_3f0c2a4e-6b1d-4c8e-9a57-0d2e4f6a8b1c";

    const outage = await repo.createOutage(
      {
        providerId: null,
        serviceType: "power",
        severity: "complete",
        latitude: 38.9072,
        longitude: -77.0369,
      },
      reporter,
    );
    const comment = await repo.addComment(outage.id, reporter, "Still out on our block", "update");

    const wire = JSON.stringify({
      created: outage,
      comment,
      detail: await repo.getOutage(outage.id, null),
      list: await repo.listOutages({}),
    });

    expect(wire).not.toContain(reporter);
    expect(wire).not.toMatch(/"(reportedBy|userId)"/);
    expect(await repo.reporterOf(outage.id)).toBe(reporter);
  });
});
