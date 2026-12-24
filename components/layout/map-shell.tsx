"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { House, Minus, Navigation, Plus } from "lucide-react";
import { DEFAULT_VIEW, HOME_BOUNDS, PRECISE_ZOOM } from "@/lib/constants";
import {
  useAdvisories,
  useOutageArea,
  useOutageDetail,
  useOutages,
  useSession,
} from "@/lib/hooks/use-outages";
import { boundsAround } from "@/lib/geo";
import { activeFilterCount, matchesFilters, useFilters } from "@/lib/store/filters";
import type { Advisory, BoundingBox, GeocodeResult, Outage } from "@/lib/types";
import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/use-toast";
import { CoverageNote, TypeTabs } from "@/components/filters/type-chips";
import { Button } from "@/components/ui/button";
import { SheetDockTarget } from "@/components/ui/sheet-dock";
import type { MapControls, MapView } from "@/components/map/outage-map";
import { preloadBasemap } from "@/components/map/use-tinted-basemap";
import { NearbyPanel } from "@/components/layout/nearby-panel";
import { OutagePreview } from "@/components/outage/outage-preview";
import { SearchBar } from "@/components/search/search-bar";
import { DemoBanner } from "./demo-banner";
import { OfflineNote } from "./offline-note";
import { NetworkAlerts } from "./network-alerts";
import { LazySheet } from "./lazy-sheet";
import {
  accountPart,
  advisoryPart,
  detailPart,
  filterPart,
  loadSheets,
  mapPart,
  reportPart,
  settingsPart,
} from "./parts";
import { useAppearance } from "@/lib/hooks/use-appearance";
import { usePreferences } from "@/lib/hooks/use-preferences";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { useIsDesktop } from "@/lib/hooks/use-is-desktop";
import { useNow } from "@/lib/hooks/use-now";
import { useOnline } from "@/lib/hooks/use-online";
import { useLazyPart } from "@/lib/lazy-part";
import { knownBefore, rememberOutages, useLastOutages } from "@/lib/offline/last-outages";
import { locationAllowed, rememberLocationUse } from "@/lib/location";

// Asked for as soon as this file runs, not once the page has been drawn.
if (typeof window !== "undefined") mapPart.load();

/** Stable identity: a new empty list each render would rebuild the marker index. */
const NO_OUTAGES: Outage[] = [];
const NO_ADVISORIES: Advisory[] = [];

/** How close a link to one outage opens: its neighborhood and what is around it. */
const LINKED_ZOOM = 12;

const [WEST, SOUTH, EAST, NORTH] = HOME_BOUNDS;
const COUNTRY_BOUNDS: BoundingBox = { minLng: WEST, minLat: SOUTH, maxLng: EAST, maxLat: NORTH };

/**
 * The application shell.
 *
 * Owns the pieces of state that more than one child needs — viewport, current
 * selection, which sheet is open — and nothing else. Data fetching lives in the
 * hooks; each sheet manages its own form state.
 */
export function MapShell() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [bounds, setBounds] = useState<BoundingBox | null>(null);
  const [center, setCenter] = useState({
    latitude: DEFAULT_VIEW.latitude,
    longitude: DEFAULT_VIEW.longitude,
  });
  const [zoom, setZoom] = useState(DEFAULT_VIEW.zoom);
  const [flyTo, setFlyTo] = useState<MapView | null>(null);
  const mapControls = useRef<MapControls | null>(null);

  // Deep links are read once, when state is created, rather than in an effect:
  // /map?outage=<id> comes from a push notification, /map?action=report from the
  // manifest's app shortcut. Doing this in an effect would render the closed
  // state first and then immediately re-render with the sheet open.
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get("outage"),
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("action") === "report",
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  // /?auth=reset&token=… is where a password reset email's link lands.
  const [resetToken, setResetToken] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    return params.get("auth") === "reset" && !params.get("error")
      ? params.get("token")
      : null;
  });
  const [authOpen, setAuthOpen] = useState(() => resetToken !== null);
  const [selectedAdvisory, setSelectedAdvisory] = useState<Advisory | null>(null);
  const [picking, setPicking] = useState(false);
  const [listExpanded, setListExpanded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // From 1024px the list is a column beside the map, and detail and report
  // open in that column instead of over the map.
  const desktop = useIsDesktop();
  const [dockTarget, setDockTarget] = useState<HTMLElement | null>(null);
  /**
   * Resolved before the map mounts, not in an effect.
   *
   * Deciding the theme afterwards meant the map was created with the light
   * style and immediately handed a dark one. A style swap that lands before
   * MapLibre's `load` event supersedes it, so `onLoad` never fired, the
   * viewport was never reported, and the app fetched nothing until the user
   * panned. Picking the right style up front removes the swap entirely.
   */
  const { theme } = useAppearance();
  const hydrated = useHydrated();
  useEffect(() => {
    if (hydrated) preloadBasemap(theme);
  }, [hydrated, theme]);
  const { Part: OutageMap, failed: mapFailed } = useLazyPart(mapPart);

  const { data: session, isFetched: sessionKnown } = useSession();
  const { data: saved, isFetched: preferencesKnown } = usePreferences();
  const home = saved?.preferences.home ?? null;
  const approx = session?.approxLocation ?? null;
  const last = useLastOutages();

  /**
   * Where the map opens, decided once.
   *
   * Someone opening an outage map is asking about their own street, not the
   * country. In order: the outage a link or notification points at; the saved
   * home; the visitor's region as the network address gives it (city-level, no
   * prompt). After that, an effect below swaps the region for the device's
   * real position when that will not raise a first-time permission prompt.
   */
  // Decided while rendering, as the report sheet does for its reset: an
  // effect would paint the country view first and then set state from it.
  const [opened, setOpened] = useState(false);
  const [deepLinkId] = useState(selectedId);
  const deepLinked = deepLinkId !== null;
  if (!opened && (home || (sessionKnown && preferencesKnown))) {
    setOpened(true);
    if (!deepLinked) {
      if (home) {
        setFlyTo({ latitude: home.latitude, longitude: home.longitude, zoom: PRECISE_ZOOM });
      } else if (approx && approx.country === "US") {
        setFlyTo({ latitude: approx.latitude, longitude: approx.longitude, zoom: 9 });
      } else if (!session && last) {
        // No connection: open where the saved outages are.
        setFlyTo(last.view);
      }
    }
  }

  // A link to an outage opens the map on that outage. Reading it from the list
  // is not enough: a saved filter can leave it out, and the map then stayed on
  // the whole country behind the open sheet.
  const { data: linked } = useOutageDetail(deepLinkId);
  const [linkShown, setLinkShown] = useState(false);
  if (linked && !linkShown) {
    setLinkShown(true);
    if (linked.scope !== "national") {
      setFlyTo({
        latitude: linked.latitude,
        longitude: linked.longitude,
        zoom: Math.max(zoom, LINKED_ZOOM),
      });
    }
  }

  const [mapReady, setMapReady] = useState(false);
  // No WebGL means no map, but the list, search and reporting do not need one:
  // the area to list is then taken from the last place asked for.
  // The same goes for a map library that did not download.
  const [noWebgl, setNoWebgl] = useState(false);
  const mapUnavailable = noWebgl || mapFailed;
  // The sheets come once the map is up and the browser has a quiet moment.
  const settled = mapReady || mapUnavailable;
  useEffect(() => {
    if (!settled) return;
    if (typeof requestIdleCallback !== "function") {
      const timer = setTimeout(loadSheets, 1000);
      return () => clearTimeout(timer);
    }
    const idle = requestIdleCallback(loadSheets, { timeout: 4000 });
    return () => cancelIdleCallback(idle);
  }, [settled]);
  const area = useMemo(
    () => (mapUnavailable ? (flyTo ? boundsAround(flyTo) : COUNTRY_BOUNDS) : bounds),
    [mapUnavailable, flyTo, bounds],
  );
  const reportCenter = mapUnavailable && flyTo ? flyTo : center;
  const reportZoom = mapUnavailable && flyTo ? flyTo.zoom : zoom;
  // The next location failure came from the app, not a button: say nothing.
  const quietLocate = useRef(false);
  const autoLocate = opened && mapReady && !deepLinked && !home;
  useEffect(() => {
    if (!autoLocate) return;
    let cancelled = false;
    void locationAllowed().then((allowed) => {
      if (cancelled || !allowed) return;
      quietLocate.current = true;
      mapControls.current?.locate();
    });
    return () => {
      cancelled = true;
    };
  }, [autoLocate]);

  // What a search landed on, marked when it is a street or an address; a dot
  // on the centre of a city says nothing.
  const [searchPin, setSearchPin] = useState<{ latitude: number; longitude: number } | null>(null);
  const zoomRef = useRef(zoom);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);
  const {
    data: loadedOutages = NO_OUTAGES,
    isFetching,
    isSuccess: outagesAnswered,
    // A failed fetch must not reach the list as an empty one: "no outages
    // reported nearby" is the one answer this app must never guess at.
    isError: outagesFailed,
    isPlaceholderData: outagesFromBefore,
    dataUpdatedAt: outagesAt,
    refetch: refetchOutages,
  } = useOutages(area);

  // Selected field by field. A selector returning a new object every call has
  // no stable identity, which makes useSyncExternalStore re-render forever.
  const selectedServiceTypes = useFilters((s) => s.serviceTypes);
  const selectedSeverities = useFilters((s) => s.severities);
  const selectedProviderIds = useFilters((s) => s.providerIds);
  // While the next list loads the last one stays up; what was just filtered
  // out of it goes at once rather than when the new list arrives.
  const filters = useMemo(
    () => ({
      serviceTypes: selectedServiceTypes,
      severities: selectedSeverities,
      providerIds: selectedProviderIds,
    }),
    [selectedServiceTypes, selectedSeverities, selectedProviderIds],
  );
  const current = useMemo(
    () => loadedOutages.filter((outage) => matchesFilters(outage, filters)),
    [loadedOutages, filters],
  );

  // Without a connection, what is on screen is old and says so. Either this
  // very area was answered earlier, or the last list saved on this device is
  // searched for it; the previous area's list is never passed off as this one's.
  const online = useOnline();
  const cutOff = !online || outagesFailed;
  const answeredHere = loadedOutages !== NO_OUTAGES && !outagesFromBefore;
  const now = useNow(60_000);
  const known = useMemo(() => {
    if (!cutOff) return null;
    if (answeredHere) return { at: outagesAt, outages: current, covered: true };
    return knownBefore(last, area, filters, now);
  }, [cutOff, answeredHere, outagesAt, current, last, area, filters, now]);
  const outages = cutOff ? (known?.outages ?? NO_OUTAGES) : current;

  useEffect(() => {
    if (!answeredHere || !outagesAnswered || !area) return;
    rememberOutages({
      at: outagesAt,
      bounds: area,
      view: { ...center, zoom },
      filters,
      outages: loadedOutages,
    });
  }, [answeredHere, outagesAnswered, outagesAt, area, center, zoom, filters, loadedOutages]);
  // Outages of a place go on the map; outages of a whole network have no place
  // and are listed as alerts instead.
  const { placed, networkAlerts } = useMemo(
    () => ({
      placed: outages.filter((o) => o.scope !== "national"),
      networkAlerts: outages.filter((o) => o.scope === "national" && o.status === "active"),
    }),
    [outages],
  );
  const showAdvisories = useFilters((s) => s.showAdvisories);
  const { data: loadedAdvisories = NO_ADVISORIES } = useAdvisories(area, showAdvisories);
  const advisories = showAdvisories ? loadedAdvisories : NO_ADVISORIES;

  const filterCount = activeFilterCount({
    severities: selectedSeverities,
    providerIds: selectedProviderIds,
  });
  // One type alone: say what that layer can see, in place of the alert pill.
  const coverageNote = selectedServiceTypes.length === 1;

  // Night is the default; dusk and "match system" are chosen in settings.
  useEffect(() => {
    // The pre-paint script in the root layout already set the right class; the
    // hydration pass still reports the server default, so leave it alone until then.
    if (!hydrated) return;
    document.documentElement.classList.toggle("dark", theme === "dark");
    // Leaving the map (e.g. to the landing page) restores the default night class.
    return () => document.documentElement.classList.add("dark");
  }, [theme, hydrated]);

  /**
   * Report the outcome of an email confirmation or password reset link.
   *
   * Both emails link through /api/auth, which redirects back here with
   * `?auth=confirmed` or `?auth=reset&token=…` — plus `&error=…` when the link
   * was expired or already used — so the person lands on the map either way.
   * The params are stripped afterwards so a refresh does not repeat the toast.
   */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("auth");
    if (!result) return;

    if (params.get("error")) {
      toast({
        variant: "destructive",
        title: "That link did not work",
        description: "It has expired or was already used. Request a new one.",
      });
    } else if (result === "confirmed") {
      toast({
        title: "Email confirmed",
        description: "Your account is ready. Sign in with your email and password on any device.",
      });
      queryClient.invalidateQueries();
    }

    params.delete("auth");
    params.delete("error");
    params.delete("token");
    const query = params.toString();
    window.history.replaceState(
      {},
      "",
      window.location.pathname + (query ? `?${query}` : ""),
    );
  }, [toast, queryClient]);

  const handleBoundsChange = useCallback(
    (
      next: BoundingBox,
      nextZoom: number,
      nextCenter: { latitude: number; longitude: number },
    ) => {
      setBounds(next);
      setZoom(nextZoom);
      setCenter(nextCenter);
    },
    [],
  );

  // A marker opens the preview card; the card, a list row or a network alert
  // opens the full sheet.
  const [previewId, setPreviewId] = useState<string | null>(null);

  // The position a report asked for. Bumped by anything that overtakes it, so
  // an answer that arrives late cannot pull the map away from where the person
  // has since put it, or from a spot they already confirmed.
  const reportFix = useRef(0);
  const dropReportFix = useCallback(() => {
    reportFix.current += 1;
  }, []);
  const handlePicking = useCallback(
    (next: boolean) => {
      setPicking(next);
      if (!next) dropReportFix();
    },
    [dropReportFix],
  );

  const handlePick = useCallback((result: GeocodeResult) => {
    reportFix.current += 1;
    setFlyTo({
      latitude: result.latitude,
      longitude: result.longitude,
      zoom: result.zoom,
    });
    setSearchPin(
      result.zoom >= 14 ? { latitude: result.latitude, longitude: result.longitude } : null,
    );
    setPreviewId(null);
  }, []);

  const handleLocated = useCallback(() => {
    quietLocate.current = false;
    rememberLocationUse(true);
  }, []);

  const handleLocateError = useCallback(
    (message: string, denied: boolean) => {
      if (denied) rememberLocationUse(false);
      if (quietLocate.current) {
        quietLocate.current = false;
        return;
      }
      toast({ variant: "destructive", title: "Location unavailable", description: message });
    },
    [toast],
  );

  /**
   * Put the report pin somewhere sensible when the "where" step opens.
   *
   * At country zoom the middle of the map is a field in Kansas, and a report
   * pinned there is wrong by a thousand miles. If the map is not already on a
   * neighbourhood, go to the saved home, or ask the device where it is: a
   * report is the one moment asking for a position needs no explaining.
   */
  const locateForReport = useCallback(
    (always: boolean) => {
      if (!always && zoomRef.current >= 13) return;
      if (!always && home) {
        setFlyTo({ latitude: home.latitude, longitude: home.longitude, zoom: 16 });
        return;
      }
      if (!navigator.geolocation) return;
      reportFix.current += 1;
      const fix = reportFix.current;
      navigator.geolocation.getCurrentPosition(
        (position) => {
          rememberLocationUse(true);
          if (fix !== reportFix.current) return;
          setFlyTo({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            zoom: 16,
          });
        },
        (error) => {
          if (error.code === error.PERMISSION_DENIED) rememberLocationUse(false);
          // Pressed the button: say why nothing moved. Opening the step: the
          // step itself already asks them to zoom in.
          if (always && fix === reportFix.current) {
            toast({
              variant: "destructive",
              title: "Location unavailable",
              description: "Search for the address instead.",
            });
          }
        },
        { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
      );
    },
    [home, toast],
  );
  const handleLocate = useCallback(() => {
    quietLocate.current = false;
    if (mapUnavailable) locateForReport(true);
    else mapControls.current?.locate();
  }, [mapUnavailable, locateForReport]);
  const placeReportPin = useCallback(() => locateForReport(false), [locateForReport]);
  const locateReportPin = useCallback(() => locateForReport(true), [locateForReport]);

  const handleMarker = useCallback((outage: Outage) => {
    setPreviewId(outage.id);
    setListExpanded(false);
  }, []);

  const handleSelect = useCallback((outage: Outage) => {
    setSelectedId(outage.id);
    setListExpanded(false);
  }, []);

  const preview = previewId ? (placed.find((o) => o.id === previewId) ?? null) : null;

  // The tapped (phone) or opened outage, drawn as an area on the map, but
  // only while that outage is itself on the map.
  const highlightId = previewId ?? selectedId;
  const highlighted = highlightId ? (placed.find((o) => o.id === highlightId) ?? null) : null;
  const { data: selectedArea } = useOutageArea(highlighted?.id ?? null);

  // Changing what the map shows puts away the card for the tapped outage: it
  // belonged to the old view. An opened outage stays open in its sheet.
  useEffect(
    () =>
      useFilters.subscribe((state, previous) => {
        if (
          state.serviceTypes !== previous.serviceTypes ||
          state.severities !== previous.severities ||
          state.providerIds !== previous.providerIds
        ) {
          setPreviewId(null);
        }
      }),
    [],
  );

  const openReport = useCallback(() => setReportOpen(true), []);

  // Keep the address in step with the open outage, so it can be copied, and so
  // a refresh neither reopens one that was closed nor starts a second report.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const before = params.toString();
    params.delete("action");
    if (selectedId) params.set("outage", selectedId);
    else params.delete("outage");
    const query = params.toString();
    if (query === before) return;
    window.history.replaceState({}, "", window.location.pathname + (query ? `?${query}` : ""));
  }, [selectedId]);

  // The page is drawn on the server without knowing the screen, so until it is
  // hydrated both places for the list are there and CSS shows the right one.
  // Adding the column afterwards pushed the map and everything on it aside.
  const listFor = (docked: boolean) => (
    <NearbyPanel
      docked={docked}
      outages={placed}
      networkAlerts={networkAlerts}
      advisories={advisories}
      loading={isFetching}
      answered={outagesAnswered}
      failed={cutOff}
      asOf={known}
      onRetry={refetchOutages}
      center={reportCenter}
      expanded={listExpanded}
      onExpandedChange={setListExpanded}
      onSelect={handleSelect}
      onSelectAdvisory={setSelectedAdvisory}
      onReport={openReport}
    />
  );

  return (
    // data-app-shell: globals.css keeps the landing's blanket 44px touch rule
    // out of the app, where every control sizes itself.
    <main data-app-shell className="fixed inset-0 flex flex-col overflow-hidden bg-background">
      <h1 className="sr-only">Dimspot live outage map</h1>

      {/* One solid header, as in the reference apps: search, then the service
          tabs. It is in the flow, so the map starts under it and nothing on the
          map can show through. The top inset keeps it under the status bar
          when installed as an app. */}
      <header className="relative z-30 shrink-0 bg-card pt-[max(0.75rem,env(safe-area-inset-top))] shadow-[0_1px_0_var(--border)]">
        <Link
          href="/"
          // Few people leave the map for the homepage: not worth its download.
          prefetch={false}
          className="absolute left-5 top-[max(0.75rem,env(safe-area-inset-top))] hidden h-14 items-center gap-2 text-base font-semibold tracking-[-0.02em] lg:flex focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <BrandMark />
          Dimspot
        </Link>

        <div className="mx-auto max-w-lg px-4">
          {session?.capabilities.demoData && <DemoBanner />}
          <SearchBar
            onPick={handlePick}
            onOpenFilters={() => setFiltersOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenChange={setSearchOpen}
            onClear={() => setSearchPin(null)}
            onLocate={handleLocate}
            home={home}
            bias={{ ...center, zoom }}
            activeFilterCount={filterCount}
            signedIn={Boolean(session?.identity.email)}
          />
          <TypeTabs className="mt-1" />
        </div>

        {/* On a wide screen the report button lives here; on a phone it floats
            over the map, within thumb reach. */}
        <div className="absolute right-5 top-[max(0.75rem,env(safe-area-inset-top))] hidden h-14 items-center lg:flex">
          <Button onClick={openReport} className="gap-2 rounded-full pr-5 pl-4">
            <Plus className="size-[18px]" strokeWidth={2.5} />
            Report outage
          </Button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* The list column. Detail and report open inside it (Sheet dock), so
            the map beside it is never covered. */}
        <aside
          ref={setDockTarget}
          className="relative z-20 hidden w-[400px] shrink-0 flex-col border-r bg-card lg:flex"
        >
          {(desktop || !hydrated) && listFor(true)}
        </aside>

        <div
          className="relative min-w-0 flex-1 bg-[var(--map-land)]"
          data-preview={preview ? "" : undefined}
          data-stale={cutOff ? "" : undefined}
        >
          {OutageMap && (
            <OutageMap
              outages={placed}
              advisories={advisories}
              onSelectAdvisory={setSelectedAdvisory}
              selectedId={previewId ?? selectedId}
              onSelect={desktop ? handleSelect : handleMarker}
              // A tap on the map itself puts the outage away: the card, the docked
              // detail on a wide screen, and the shaded area with them.
              onBackgroundClick={() => {
                setPreviewId(null);
                setSelectedId(null);
              }}
              onBoundsChange={handleBoundsChange}
              flyTo={flyTo}
              picking={picking}
              onPickMove={setCenter}
              theme={theme}
              controls={mapControls}
              onLocateError={handleLocateError}
              onLocated={handleLocated}
              onReady={() => setMapReady(true)}
              onUnavailable={() => setNoWebgl(true)}
              onUserMove={dropReportFix}
              searchPin={searchPin}
              selectedArea={selectedArea ?? null}
            />
          )}

          {mapUnavailable && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-secondary px-8 pb-32 text-center lg:pb-0">
              <p className="text-base font-semibold">
                {noWebgl ? "The map can't be drawn here" : "The map did not load"}
              </p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                {noWebgl ? "This browser has WebGL turned off. " : ""}The outage list, search and
                reporting still work: search for a place to see what is out there.
              </p>
              {!noWebgl && (
                <Button variant="outline" className="mt-4 rounded-full" onClick={mapPart.load}>
                  Try again
                </Button>
              )}
            </div>
          )}

          {/* The pin for report mode, fixed over the map's centre so the user
              aims by moving the map. On a phone the map is padded by the
              sheet's height while picking (outage-map.tsx), so its centre is
              the middle of the part still showing; the pin is raised by half
              of that to sit on it. Beside the docked sheet nothing is covered. */}
          {picking && !mapUnavailable && (
            <div
              aria-hidden
              className="pointer-events-none absolute left-1/2 top-[calc(50%-min(140px,25%))] z-10 -translate-x-1/2 -translate-y-full drop-shadow-[0_4px_6px_rgba(0,0,0,0.3)] lg:top-1/2"
            >
              <svg width="36" height="44" viewBox="0 0 36 44" fill="none">
                <path
                  d="M18 42.5C18 42.5 33.5 26.6 33.5 17C33.5 8.4 26.6 1.5 18 1.5S2.5 8.4 2.5 17C2.5 26.6 18 42.5 18 42.5Z"
                  fill="#111111"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <circle cx="18" cy="17" r="5.5" fill="#ffffff" />
              </svg>
            </div>
          )}

          {/* Over the map's top edge: what the map has to say on the left (a
              network alert, or what a layer can see: one at a time), the
              controls on the right. Out of the way while search results show. */}
          <div
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start gap-2 px-3 pt-3",
              searchOpen && "invisible",
            )}
          >
            <div className="min-w-0 flex-1">
              {!picking &&
                (cutOff ? (
                  <OfflineNote offline={!online} at={known?.at ?? null} />
                ) : coverageNote ? (
                  <CoverageNote />
                ) : (
                  <NetworkAlerts
                    alerts={networkAlerts}
                    onSelect={handleSelect}
                    onShowAll={() => setListExpanded(true)}
                  />
                ))}
            </div>

            <div className="panel pointer-events-auto flex shrink-0 flex-col overflow-hidden rounded-xl [&>button+button]:border-t">
              {home && (
                <ControlButton
                  label="Go to my home"
                  onClick={() =>
                    // A new object each time, so pressing it again after panning
                    // away flies back.
                    setFlyTo({ latitude: home.latitude, longitude: home.longitude, zoom: PRECISE_ZOOM })
                  }
                >
                  <House />
                </ControlButton>
              )}
              <ControlButton label="Show my location" onClick={handleLocate}>
                <Navigation />
              </ControlButton>
              <ControlButton
                label="Zoom in"
                onClick={() => mapControls.current?.zoomBy(1)}
                className="hidden [@media(pointer:fine)]:flex"
              >
                <Plus />
              </ControlButton>
              <ControlButton
                label="Zoom out"
                onClick={() => mapControls.current?.zoomBy(-1)}
                className="hidden [@media(pointer:fine)]:flex"
              >
                <Minus />
              </ControlButton>
            </div>
          </div>

          {!desktop && !picking && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 lg:hidden">
              <div className="mx-auto max-w-lg">
                {/* Above the sheet: the preview of the tapped marker, or else
                    the report button. Neither shows while the list is open,
                    which rises to 62% of the screen. */}
                {!listExpanded && (
                  <div className="px-3 pb-3">
                    {preview ? (
                      <OutagePreview
                        // A different outage rises in afresh rather than swapping text.
                        key={preview.id}
                        outage={preview}
                        onOpen={() => setSelectedId(preview.id)}
                        onClose={() => setPreviewId(null)}
                      />
                    ) : (
                      <div className="flex justify-end">
                        <Button
                          onClick={openReport}
                          className="pointer-events-auto gap-2 rounded-full pr-5 pl-4 shadow-[var(--shadow-float)]"
                        >
                          <Plus className="size-[18px]" strokeWidth={2.5} />
                          Report outage
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {listFor(false)}
              </div>
            </div>
          )}
        </div>
      </div>

      <SheetDockTarget.Provider value={dockTarget}>
      <LazySheet
        part={filterPart}
        wanted={filtersOpen}
        onFailed={() => setFiltersOpen(false)}
        props={{ open: filtersOpen, onOpenChange: setFiltersOpen }}
      />

      <LazySheet
        part={reportPart}
        wanted={reportOpen}
        onFailed={() => setReportOpen(false)}
        props={{
          open: reportOpen,
          onOpenChange: setReportOpen,
          pickedLocation: reportCenter,
          mapZoom: reportZoom,
          mapUnavailable,
          onPlacePin: placeReportPin,
          onLocate: locateReportPin,
          onRequestPicking: handlePicking,
          onReported: setSelectedId,
        }}
      />

      <LazySheet
        part={advisoryPart}
        wanted={selectedAdvisory !== null}
        onFailed={() => setSelectedAdvisory(null)}
        props={{
          advisory: selectedAdvisory,
          onOpenChange: (open) => {
            if (!open) setSelectedAdvisory(null);
          },
        }}
      />

      <LazySheet
        part={accountPart}
        wanted={authOpen}
        onFailed={() => setAuthOpen(false)}
        props={{
          open: authOpen,
          onOpenChange: (open) => {
            setAuthOpen(open);
            if (!open) setResetToken(null);
          },
          session,
          resetToken,
          onResetTokenUsed: () => setResetToken(null),
        }}
      />

      <LazySheet
        part={settingsPart}
        wanted={settingsOpen}
        onFailed={() => setSettingsOpen(false)}
        props={{
          open: settingsOpen,
          onOpenChange: setSettingsOpen,
          currentView: { ...center, zoom },
          onGoToPlace: (place) =>
            setFlyTo({ latitude: place.latitude, longitude: place.longitude, zoom: place.zoom }),
          onShowHome: (place) =>
            setFlyTo({ latitude: place.latitude, longitude: place.longitude, zoom: PRECISE_ZOOM }),
          onAccount: session?.capabilities.accounts
            ? () => {
                setSettingsOpen(false);
                setAuthOpen(true);
              }
            : undefined,
        }}
      />

      <LazySheet
        part={detailPart}
        wanted={selectedId !== null}
        onFailed={() => setSelectedId(null)}
        props={{
          outageId: selectedId,
          onOpenChange: (open) => {
            if (!open) setSelectedId(null);
          },
        }}
      />
      </SheetDockTarget.Provider>
    </main>
  );
}

/** One cell of the map-control stack. */
function ControlButton({
  label,
  onClick,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "flex size-11 items-center justify-center text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none [&_svg]:size-[18px] [&_svg]:transition-transform [&_svg]:duration-150 active:bg-accent active:[&_svg]:scale-90",
        className,
      )}
    >
      {children}
    </button>
  );
}
