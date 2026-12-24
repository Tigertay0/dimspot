"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { VERIFICATION_THRESHOLD } from "@/lib/constants";
import { request } from "@/lib/request";
import { nothingSelected, useFilters } from "@/lib/store/filters";
import type {
  Advisory,
  BoundingBox,
  CreateOutageInput,
  Outage,
  OutageArea,
  OutageComment,
  OutageDetail,
  Provider,
} from "@/lib/types";

/**
 * Round the viewport before it becomes a cache key. Panning by a few pixels
 * would otherwise miss the cache on every frame; three decimals is roughly
 * 100m, far finer than the map ever needs.
 */
function roundBounds(bounds: BoundingBox): BoundingBox {
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return {
    minLat: r(bounds.minLat),
    minLng: r(bounds.minLng),
    maxLat: r(bounds.maxLat),
    maxLng: r(bounds.maxLng),
  };
}

export function useProviders() {
  return useQuery({
    queryKey: ["providers"],
    queryFn: () => request<{ providers: Provider[] }>("/api/providers"),
    staleTime: 60 * 60 * 1000,
    select: (data) => data.providers,
  });
}

export interface SessionInfo {
  identity: {
    id: string;
    isAuthenticated: boolean;
    isAnonymous: boolean;
    email: string | null;
  };
  capabilities: {
    accounts: boolean;
    push: boolean;
    demoData: boolean;
    /** False when the backend cannot accept writes from this visitor. */
    write: boolean;
    /** Why, when write is false. */
    writeBlockedReason: string | null;
  };
  /** City-level position from the network address, or null off Cloudflare. */
  approxLocation?: { latitude: number; longitude: number; country: string | null } | null;
}

export function useSession() {
  return useQuery({
    queryKey: ["session"],
    queryFn: () => request<SessionInfo>("/api/session"),
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Outages in the current viewport, under the current filters.
 *
 * `bounds` is deliberately allowed to be null on first render — the map has not
 * reported a viewport yet, and querying the whole world would fetch data that
 * is immediately discarded.
 */
export function useOutages(bounds: BoundingBox | null) {
  const serviceTypes = useFilters((s) => s.serviceTypes);
  const severities = useFilters((s) => s.severities);
  const providerIds = useFilters((s) => s.providerIds);
  const resolvedHours = useFilters((s) => s.resolvedHours);

  const rounded = bounds ? roundBounds(bounds) : null;
  const empty = nothingSelected({ serviceTypes, severities, providerIds });

  return useQuery({
    queryKey: [
      "outages",
      rounded,
      serviceTypes,
      severities,
      providerIds,
      resolvedHours,
    ],
    enabled: rounded !== null && !empty,
    // Outages are live data; refetch often enough to feel current without
    // hammering the API while someone reads a detail sheet.
    refetchInterval: 60_000,
    // Not when everything is filtered out: the query never runs then, so the
    // last list would stay on the map as if it still applied.
    placeholderData: empty ? undefined : (previous) => previous,
    queryFn: () => {
      const params = new URLSearchParams({
        services: serviceTypes.join(","),
        severities: severities.join(","),
      });

      if (rounded) {
        params.set(
          "bbox",
          [rounded.minLng, rounded.minLat, rounded.maxLng, rounded.maxLat].join(","),
        );
      }
      if (providerIds.length > 0) params.set("providers", providerIds.join(","));
      if (resolvedHours > 0) params.set("resolvedHours", String(resolvedHours));

      return request<{ outages: Outage[] }>(`/api/outages?${params}`);
    },
    select: (data) => data.outages,
  });
}

/**
 * Hazard advisories in view.
 *
 * Separate query from useOutages so the layer can be toggled off without
 * disturbing the outage fetch, and because advisories change far more slowly —
 * the ingest run polls upstream every fifteen minutes.
 */
export function useAdvisories(bounds: BoundingBox | null, enabled: boolean) {
  const rounded = bounds ? roundBounds(bounds) : null;

  return useQuery({
    queryKey: ["advisories", rounded],
    enabled: enabled && rounded !== null,
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    placeholderData: (previous) => previous,
    queryFn: () => {
      const params = new URLSearchParams();
      if (rounded) {
        params.set(
          "bbox",
          [rounded.minLng, rounded.minLat, rounded.maxLng, rounded.maxLat].join(","),
        );
      }
      return request<{ advisories: Advisory[] }>(`/api/advisories?${params}`);
    },
    select: (data) => data.advisories,
  });
}

export function useOutageDetail(id: string | null) {
  return useQuery({
    queryKey: ["outage", id],
    enabled: id !== null,
    queryFn: () => request<{ outage: OutageDetail }>(`/api/outages/${id}`),
    select: (data) => data.outage,
  });
}

/** The selected outage as an area to draw (components/map/area-layer.tsx). */
export function useOutageArea(id: string | null) {
  return useQuery({
    queryKey: ["outage-area", id],
    enabled: id !== null,
    // Feeds refresh every 20 minutes; reselecting the same outage reuses this.
    staleTime: 5 * 60 * 1000,
    queryFn: () => request<{ area: OutageArea }>(`/api/outages/${id}/area`),
    select: (data) => data.area,
  });
}

export function useCreateOutage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateOutageInput) =>
      // `merged`: the same outage was already reported within a block, so this
      // report was added to that one as a confirmation instead of a second pin.
      request<{ outage: Outage; merged?: boolean }>("/api/outages", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["outages"] });
    },
  });
}

/**
 * The three writes below take the outage's id with the call, not from the hook.
 * One detail sheet serves every outage in turn, and TanStack Query hands a
 * mutation still in flight the options of the latest render: with the id
 * closed over, a slow answer for one outage updated, or rolled back, the one
 * opened after it.
 */
export function useConfirmOutage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, confirmed }: { id: string; confirmed: boolean }) =>
      request<{ verificationCount: number; confirmedByMe: boolean }>(
        `/api/outages/${id}/confirm`,
        { method: confirmed ? "POST" : "DELETE" },
      ),

    // Optimistic: the confirm button is the app's most-tapped control and a
    // round-trip of latency on it reads as a broken button.
    onMutate: async ({ id, confirmed }) => {
      await queryClient.cancelQueries({ queryKey: ["outage", id] });
      const previous = queryClient.getQueryData<{ outage: OutageDetail }>(["outage", id]);

      if (previous) {
        const verificationCount = Math.max(
          0,
          previous.outage.verificationCount + (confirmed ? 1 : -1),
        );
        queryClient.setQueryData(["outage", id], {
          outage: {
            ...previous.outage,
            confirmedByMe: confirmed,
            verificationCount,
            // The same rule the server applies, so the third household sees
            // "verified" with its own tap rather than a moment later.
            isVerified:
              previous.outage.origin === "crowdsourced"
                ? verificationCount >= VERIFICATION_THRESHOLD
                : previous.outage.isVerified,
          },
        });
      }

      return { previous };
    },

    onError: (_error, { id }, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["outage", id], context.previous);
      }
    },

    onSettled: (_data, _error, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["outage", id] });
      queryClient.invalidateQueries({ queryKey: ["outages"] });
    },
  });
}

export function useAddComment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, comment }: { id: string; comment: string }) =>
      request<{ comment: OutageComment }>(`/api/outages/${id}/comments`, {
        method: "POST",
        body: JSON.stringify({ comment, commentType: "update" }),
      }),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["outage", id] });
    },
  });
}

export function useResolveOutage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id }: { id: string }) =>
      request<{ outage: OutageDetail }>(`/api/outages/${id}/resolve`, {
        method: "POST",
      }),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["outage", id] });
      queryClient.invalidateQueries({ queryKey: ["outages"] });
    },
  });
}
