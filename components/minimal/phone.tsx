import {
  Bell,
  CircleHelp,
  CircleUser,
  House,
  LayoutGrid,
  ListFilter,
  type LucideIcon,
  Plus,
  Search,
  Signal,
  ThumbsUp,
  Users,
  Wifi,
  X,
  Zap,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { cn } from "@/lib/utils";

/**
 * The app on a phone, drawn in code rather than recorded, so it is sharp at any
 * size and weighs next to nothing. It is an example and is labeled as one; keep
 * it in step with the real screens (components/map, components/outage).
 *
 * Everything is sized in em, and 1em is 16px of a 390px wide phone, so the whole
 * screen scales with the frame (.m-screen in minimal.css).
 */
export type Screen = "map" | "report" | "confirm" | "alerts";

const LABEL: Record<Screen, string> = {
  map: "Example of the Dimspot map on a phone: outages marked on a few streets",
  report: "Example: the report form, with Power, Internet, Cellular and Other to choose from",
  confirm: "Example: an outage on Elm Street reported by 41 neighbors, with a button to say you are affected too",
  alerts: "Example: an alert about a power outage near home, over the settings that turn it on",
};

export function MinimalPhone({ screen, className }: { screen: Screen; className?: string }) {
  return (
    <div
      role="img"
      aria-label={LABEL[screen]}
      className={cn(
        "relative mx-auto aspect-[390/844] w-full rounded-[40px] border border-[var(--m-line)] bg-[var(--m-surface)] p-2 shadow-[var(--m-shadow-phone)]",
        className,
      )}
    >
      <div aria-hidden className="m-screen relative h-full overflow-hidden rounded-[32px] bg-white select-none">
        <div className="m-screen-in absolute inset-0 flex flex-col">
          <TopBar />
          <Streets screen={screen} />
        </div>
        <span
          className={cn(
            "absolute inset-0 bg-black/40 transition-opacity duration-300 ease-[var(--m-ease)]",
            screen === "report" || screen === "confirm" ? "opacity-100" : "opacity-0",
          )}
        />
        <Sheet open={screen === "report"}>
          <ReportForm />
        </Sheet>
        <Sheet open={screen === "confirm"}>
          <OutageDetail />
        </Sheet>
        <Alert open={screen === "alerts"} />
      </div>
    </div>
  );
}

const TABS: [string, LucideIcon][] = [
  ["All", LayoutGrid],
  ["Power", Zap],
  ["Internet", Wifi],
  ["Cellular", Signal],
  ["Other", CircleHelp],
];

function TopBar() {
  return (
    <div className="relative z-10 border-b border-[#ebebeb] bg-white px-[1em] pt-[1.6em]">
      <div className="flex h-[3.4em] items-center gap-[.5em] rounded-full border border-[#ebebeb] pr-[.4em] pl-[1.1em] shadow-[0_.1em_.6em_rgb(0_0_0/.08)]">
        <Search className="size-[1.15em]" />
        <span className="flex-1 pl-[.2em] text-[#6a6a6a]">Search address, city or ZIP</span>
        {[ListFilter, CircleUser].map((Icon, i) => (
          <span key={i} className="flex size-[2.5em] items-center justify-center rounded-full border border-[#ebebeb]">
            <Icon className="size-[1.1em]" />
          </span>
        ))}
      </div>
      <div className="mt-[.7em] flex justify-between">
        {TABS.map(([name, Icon], i) => (
          <span
            key={name}
            className={cn(
              "flex w-[3.8em] flex-col items-center gap-[.35em] border-b-[.12em] pb-[.7em]",
              i === 0 ? "border-[#111]" : "border-transparent text-[#6a6a6a]",
            )}
          >
            <Icon className="size-[1.35em]" strokeWidth={1.75} />
            <span className="text-[.78em] font-medium">{name}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Positions are percentages of the map area. `n` is the order they appear in. */
const MARKERS: { x: number; y: number; text: string; Icon: LucideIcon; report?: boolean; main?: boolean }[] = [
  { x: 50, y: 43, text: "41", Icon: Users, report: true, main: true },
  { x: 23, y: 24, text: "320", Icon: Zap },
  { x: 78, y: 27, text: "6", Icon: Users, report: true },
  { x: 74, y: 62, text: "85", Icon: Wifi },
  { x: 21, y: 63, text: "3", Icon: Users, report: true },
];

function Streets({ screen }: { screen: Screen }) {
  return (
    <div className="relative flex-1 overflow-hidden bg-[#f1f1ee]">
      <svg viewBox="0 0 390 640" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <path d="M-10 470 C80 440 120 520 210 500 S340 430 400 455 V650 H-10 Z" fill="#d5e0e8" />
        <rect x="222" y="306" width="110" height="96" rx="4" fill="#e2e9dc" />
        <g stroke="#fff" fill="none" strokeLinecap="round">
          <path strokeWidth="13" d="M-10 262 L400 214 M150 -10 L196 500" />
          <path
            strokeWidth="7"
            d="M-10 92 L400 44 M-10 176 L400 128 M-10 350 L400 302 M-10 436 L400 390 M46 -10 L92 460 M262 -10 L306 470 M350 -10 L392 450"
          />
        </g>
        <g fill="#6d6d6d" fontSize="11" fontWeight="500">
          <text transform="translate(22 254) rotate(-6.6)">Elm St</text>
          <text transform="translate(308 120) rotate(-6.6)">Oak St</text>
          <text transform="translate(20 344) rotate(-6.6)">Mill Rd</text>
          <text transform="translate(212 78) rotate(84)">3rd Ave</text>
          <text x="90" y="540" fill="#5f7d94">Mill River</text>
        </g>
      </svg>

      <span className="m-zone absolute top-[43%] left-1/2 size-[10.5em] rounded-full border-[.1em] border-[#5b2fc9]/35 bg-[#5b2fc9]/10" />

      {MARKERS.map((marker, i) => (
        <span
          key={i}
          className="m-pop absolute"
          style={{ left: `${marker.x}%`, top: `${marker.y}%`, animationDelay: `${500 + i * 110}ms` }}
        >
          <Marker {...marker} selected={marker.main && screen === "confirm"} />
        </span>
      ))}

      <span className="absolute right-[1em] bottom-[5.2em] flex h-[3em] items-center gap-[.5em] rounded-full bg-[#111] px-[1.3em] font-semibold text-white shadow-[0_.2em_.8em_rgb(0_0_0/.2)]">
        <Plus className="size-[1.1em]" />
        Report outage
      </span>
      <div className="absolute inset-x-0 bottom-0 flex h-[4.2em] flex-col items-center gap-[.7em] rounded-t-[1.4em] bg-white pt-[.6em] shadow-[0_-.1em_1em_rgb(0_0_0/.1)]">
        <span className="h-[.25em] w-[2.7em] rounded-full bg-[#d9d9d9]" />
        <span className="font-semibold">5 outages in view</span>
      </div>
    </div>
  );
}

function Marker({ text, Icon, report, selected }: { text: string; Icon: LucideIcon; report?: boolean; selected?: boolean }) {
  return (
    <span
      className={cn(
        "flex h-[2em] -translate-x-1/2 -translate-y-1/2 items-center gap-[.25em] rounded-full border px-[.65em] font-semibold shadow-[0_.1em_.5em_rgb(0_0_0/.18)] tabular-nums transition-[background-color,color,transform] duration-300 ease-[var(--m-ease)]",
        selected
          ? "scale-110 border-[#111] bg-[#111] text-white"
          : report
            ? "border-[#b9a5f7] bg-[#f3efff] text-[#5b2fc9]"
            : "border-black/15 bg-white",
      )}
    >
      <Icon className={cn("size-[.95em]", !report && "text-[#c51f1f]")} strokeWidth={2.5} />
      <span className="text-[.85em]">{text}</span>
    </span>
  );
}

function Sheet({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "absolute inset-x-0 bottom-0 rounded-t-[1.5em] bg-white p-[1.5em] shadow-[0_-.2em_1.5em_rgb(0_0_0/.16)] transition-transform duration-500 ease-[var(--m-ease)] motion-reduce:transition-none",
        open ? "translate-y-0" : "translate-y-[105%]",
      )}
    >
      {children}
    </div>
  );
}

function Close() {
  return (
    <span className="flex size-[2em] items-center justify-center rounded-full bg-[#f5f5f5]">
      <X className="size-[1em]" />
    </span>
  );
}

function ReportForm() {
  return (
    <>
      <div className="flex items-center justify-between">
        <span className="text-[1.35em] font-semibold tracking-[-.02em]">What is out?</span>
        <Close />
      </div>
      <div className="mt-[1.3em] grid grid-cols-3 gap-[.5em]">
        {[0, 1, 2].map((i) => (
          <span key={i} className={cn("h-[.25em] rounded-full", i === 0 ? "bg-[#111]" : "bg-[#efefef]")} />
        ))}
      </div>
      <div className="mt-[1.9em] grid grid-cols-2 gap-[.8em]">
        {TABS.slice(1).map(([name, Icon], i) => (
          <span
            key={name}
            className={cn(
              "flex flex-col gap-[.9em] rounded-[1em] border p-[1.1em] font-semibold",
              i === 0 ? "border-[#111] shadow-[inset_0_0_0_.08em_#111]" : "border-[#d9d9d9]",
            )}
          >
            <Icon className="size-[1.5em]" strokeWidth={1.75} />
            {name}
          </span>
        ))}
      </div>
      <Buttons quiet="Cancel" main="Next" className="mt-[4em]" />
    </>
  );
}

function OutageDetail() {
  return (
    <>
      <div className="flex items-center gap-[.8em]">
        <span className="flex size-[3em] items-center justify-center rounded-full bg-[#f3efff] text-[#5b2fc9]">
          <Zap className="size-[1.35em]" />
        </span>
        <span className="flex-1">
          <span className="block text-[1.3em] leading-tight font-semibold tracking-[-.02em]">Power outage</span>
          <span className="text-[#6a6a6a]">Elm St, near 3rd Ave</span>
        </span>
        <Close />
      </div>
      <p className="mt-[1.4em] flex items-center gap-[.5em] font-semibold">
        <span className="size-[.55em] rounded-full bg-[#c51f1f]" />
        Complete outage
      </p>
      <p className="mt-[.35em] flex items-center gap-[.4em] font-medium text-[#5b2fc9]">
        <Users className="size-[1em]" />
        Reported by 41 neighbors, verified
      </p>
      <div className="mt-[1.1em]">
        {[
          ["Started", "6:14 PM"],
          ["Out for", "46 min"],
          ["Confirmed by", "41 households"],
        ].map(([name, value]) => (
          <p key={name} className="flex justify-between border-t border-[#ebebeb] py-[.95em]">
            <span className="text-[#6a6a6a]">{name}</span>
            <span className="font-semibold">{value}</span>
          </p>
        ))}
      </div>
      <Buttons main="I'm affected too" Icon={ThumbsUp} quiet="It's back" className="mt-[.6em]" reverse />
    </>
  );
}

function Buttons({
  quiet,
  main,
  Icon,
  reverse,
  className,
}: {
  quiet: string;
  main: string;
  Icon?: LucideIcon;
  reverse?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex gap-[.6em] text-center font-semibold", reverse && "flex-row-reverse", className)}>
      <span className={cn("rounded-[.9em] px-[1.2em] py-[.9em]", reverse && "border border-[#d9d9d9]")}>{quiet}</span>
      <span className="flex flex-1 items-center justify-center gap-[.5em] rounded-[.9em] bg-[#111] py-[.9em] text-white">
        {Icon ? <Icon className="size-[1.1em]" /> : null}
        {main}
      </span>
    </div>
  );
}

function Alert({ open }: { open: boolean }) {
  return (
    <>
      <div
        className={cn(
          "absolute inset-x-[.7em] top-[.9em] z-20 flex items-start gap-[.8em] rounded-[1.4em] border border-black/5 bg-white p-[1em] shadow-[0_.4em_2em_rgb(0_0_0/.22)] transition-[transform,opacity] duration-500 ease-[var(--m-ease)] motion-reduce:transition-none",
          open ? "translate-y-0 opacity-100 delay-150" : "-translate-y-[130%] opacity-0",
        )}
      >
        <span className="flex size-[2.6em] shrink-0 items-center justify-center rounded-[.7em] bg-[#fafafa]">
          <BrandMark className="h-[1.5em]" />
        </span>
        <span className="min-w-0 flex-1 leading-[1.35]">
          <span className="flex justify-between font-semibold">
            Complete outage: Power
            <span className="text-[.8em] font-normal text-[#6a6a6a]">now</span>
          </span>
          <span className="text-[.92em] text-[#4d4d4d]">Reported near you and confirmed by a neighbor.</span>
        </span>
      </div>
      <Sheet open={open}>
        <div className="flex items-center justify-between">
          <span className="text-[1.35em] font-semibold tracking-[-.02em]">Settings</span>
          <Close />
        </div>
        <Setting Icon={House} name="Home" detail="Elm St" />
        <Setting Icon={Bell} name="Alerts" detail="Within 5 mi of home">
          <span className="flex h-[1.6em] w-[2.7em] items-center justify-end rounded-full bg-[#111] p-[.2em]">
            <span className="size-[1.2em] rounded-full bg-white" />
          </span>
        </Setting>
        <Buttons quiet="Cancel" main="Save" className="mt-[1em]" />
      </Sheet>
    </>
  );
}

function Setting({
  Icon,
  name,
  detail,
  children,
}: {
  Icon: LucideIcon;
  name: string;
  detail: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-[.9em] border-b border-[#ebebeb] py-[1em]">
      <span className="flex size-[2.5em] items-center justify-center rounded-full bg-[#f5f5f5]">
        <Icon className="size-[1.1em]" />
      </span>
      <span className="flex-1">
        <span className="block font-semibold">{name}</span>
        <span className="text-[.92em] text-[#6a6a6a]">{detail}</span>
      </span>
      {children}
    </div>
  );
}
