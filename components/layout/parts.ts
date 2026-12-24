import { lazyPart } from "@/lib/lazy-part";

/**
 * What the map page downloads after its first paint. The map library alone is
 * larger than the rest of the app, and most visits open none of the sheets.
 */
export const mapPart = lazyPart(() => import("@/components/map/outage-map").then((m) => m.OutageMap));

export const detailPart = lazyPart(() =>
  import("@/components/outage/outage-detail-sheet").then((m) => m.OutageDetailSheet),
);
export const reportPart = lazyPart(() =>
  import("@/components/report/report-sheet").then((m) => m.ReportSheet),
);
export const filterPart = lazyPart(() =>
  import("@/components/filters/filter-sheet").then((m) => m.FilterSheet),
);
export const settingsPart = lazyPart(() =>
  import("./settings-sheet").then((m) => m.SettingsSheet),
);
export const advisoryPart = lazyPart(() =>
  import("@/components/outage/advisory-sheet").then((m) => m.AdvisorySheet),
);
export const accountPart = lazyPart(() =>
  import("@/components/auth/auth-sheet").then((m) => m.AuthSheet),
);

const SHEETS = [detailPart, reportPart, filterPart, settingsPart, advisoryPart, accountPart];

/** Fetches every sheet, so the first tap on one opens it at once. */
export function loadSheets() {
  for (const sheet of SHEETS) sheet.load();
}
