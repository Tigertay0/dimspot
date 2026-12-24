"use client";

import { WifiOff } from "lucide-react";
import { dayAndTime, timeAgo } from "@/lib/format";

/**
 * Says that what is on the map is old, and how old. It stays for as long as
 * that is true: there is no dismiss button, because an outage map that looks
 * live and is not is the one thing this app must not show.
 */
export function OfflineNote({ offline, at }: { offline: boolean; at: number | null }) {
  const time = at === null ? null : new Date(at).toISOString();
  return (
    <div
      role="status"
      className="panel pointer-events-auto flex max-w-sm animate-in items-start gap-2.5 rounded-2xl py-2.5 pr-4 pl-3.5 duration-200 fade-in-0 slide-in-from-top-2"
    >
      <WifiOff aria-hidden className="mt-0.5 size-4 shrink-0" />
      <p className="min-w-0 text-[13px] leading-snug text-muted-foreground">
        <span className="font-semibold text-foreground">
          {offline ? "You're offline." : "Can't reach Dimspot."}
        </span>{" "}
        {time
          ? `This is the map as of ${dayAndTime(time)}, ${timeAgo(time)}. Outages may have started or ended since.`
          : "Outages will show when the connection is back."}
      </p>
    </div>
  );
}
