"use client";

import { useEffect, useRef } from "react";
import { STREET, YOURS, buildStars, buildStreet, darkAt, darkFrom, outageOrder } from "@/lib/landing/street";

const HOUSES = buildStreet();
const ORDER = outageOrder(HOUSES);
const PLACE = new Map(ORDER.map((id, place) => [id, place]));
const TOTAL = HOUSES.length;
const STARS = buildStars(90);

const ROW_FILL = ["#1f1f1f", "#191919", "#151515"];

/** What the count reaches is the last line's number, so the two always agree. */
const STEPS = [
  { time: "6:14 PM", text: "Your lights go out. Is it a breaker, or everyone?" },
  { time: "6:19 PM", text: "Neighbors start to report the same thing." },
  { time: "6:31 PM", text: "It’s the whole street. Leave the breaker alone." },
];

/**
 * The page's one big scroll scene: a street at night that goes dark house by
 * house, with the reports counting up, as the page scrolls.
 *
 * The server sends the end of the story, laid out as an ordinary section with
 * every line readable. Only when GSAP has loaded, motion is welcome and the
 * section is still below the screen does it become a tall section with a
 * pinned stage (`is-live` in minimal.css). If any of that fails, the ordinary
 * section is what stays. GSAP is fetched when the visitor gets close.
 */
export function RouterBand() {
  const root = useRef<HTMLElement>(null);
  const count = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const section = root.current;
    if (!section) return;
    let gone = false;
    let revert: (() => void) | undefined;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        Promise.all([import("gsap"), import("gsap/ScrollTrigger")])
          .then(([{ gsap }, { ScrollTrigger }]) => {
            if (gone) return;
            gsap.registerPlugin(ScrollTrigger);
            const media = gsap.matchMedia();
            revert = () => media.revert();
            media.add("(prefers-reduced-motion: no-preference) and (min-height: 480px)", () =>
              play(gsap, section, count.current),
            );
          })
          .catch((error) => console.warn("The street scene stays still", error));
      },
      { rootMargin: "150% 0px" },
    );
    observer.observe(section);
    return () => {
      gone = true;
      observer.disconnect();
      revert?.();
    };
  }, []);

  return (
    <section ref={root} aria-labelledby="router-title" className="m-street bg-[var(--m-dark)] text-[var(--m-dark-ink)]">
      <div className="m-street-stage relative flex flex-col overflow-hidden">
        <div data-stars aria-hidden className="absolute inset-x-0 top-0 h-3/5">
          {STARS.map((star, i) => (
            <span
              key={i}
              className="absolute rounded-full bg-white"
              style={{ left: `${star.x}%`, top: `${star.y}%`, width: star.size, height: star.size, opacity: star.opacity }}
            />
          ))}
        </div>
        <div
          data-glow
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-3/4 bg-[radial-gradient(60%_80%_at_50%_100%,rgb(255_178_26/0.2),transparent)] opacity-0"
        />
        <div className="relative z-10 mx-auto grid w-full max-w-[1200px] gap-8 px-6 pt-20 md:grid-cols-[1.1fr_0.9fr] md:gap-12 md:pt-24">
          <div>
            <h2
              id="router-title"
              className="text-[clamp(30px,4.4vw,56px)] leading-[1.05] font-medium tracking-[-0.035em]"
            >
              Is it your router or the whole street?
            </h2>
            <p className="mt-4 max-w-[480px] text-base leading-[1.55] text-[var(--m-dark-ink-2)] md:text-lg">
              If your neighbors report the same outage, it isn&rsquo;t your setup. Dimspot shows you in one look,
              before you restart anything.
            </p>
          </div>

          <div className="md:justify-self-end md:text-right">
            <p className="flex items-baseline gap-3 md:justify-end">
              <span
                ref={count}
                className="min-w-[2ch] text-[clamp(48px,7vw,88px)] leading-none font-medium tracking-[-0.04em] tabular-nums md:text-right"
              >
                {TOTAL}
              </span>
              <span className="text-left text-sm leading-tight text-[var(--m-dark-ink-2)]">
                reports within
                <br />
                400&nbsp;m of you
              </span>
            </p>
            <ol className="m-street-steps mt-5 flex flex-col gap-3 text-base leading-[1.45] md:max-w-[340px]">
              {STEPS.map((step) => (
                <li key={step.time} data-step>
                  <span className="block font-mono text-sm text-[var(--m-dark-ink-2)]">{step.time}</span>
                  {step.text}
                </li>
              ))}
            </ol>
          </div>
        </div>

        <Street />
        <p className="absolute right-6 bottom-3 z-10 rounded-full bg-black/60 px-2.5 py-1 text-xs text-[var(--m-dark-ink-2)]">
          Example
        </p>
      </div>
    </section>
  );
}

function Street() {
  // Far rows first, so the near ones cover them.
  const rows = [2, 1, 0] as const;
  return (
    <svg
      viewBox={`0 0 ${STREET.width} ${STREET.height}`}
      preserveAspectRatio="xMidYMax slice"
      className="relative mt-10 block h-[clamp(260px,46svh,420px)] w-full shrink-0 md:mt-auto md:h-[clamp(300px,60svh,680px)]"
      role="img"
      aria-label={`Drawing of a street at night with all ${TOTAL} houses dark, each marked with a report`}
    >
      {rows.map((row) => (
        <g key={row} data-row={row}>
          {HOUSES.filter((house) => house.row === row).map((house) => (
            <HouseShape key={house.id} house={house} />
          ))}
        </g>
      ))}
    </svg>
  );
}

function HouseShape({ house }: { house: (typeof HOUSES)[number] }) {
  const { x, y, width, height, roof, windows, id, row } = house;
  const yours = id === YOURS;
  const middle = x + width / 2;
  const place = PLACE.get(id) ?? 0;
  return (
    <g>
      <path
        d={`M${x} ${y + height}V${y}L${middle} ${y - roof}L${x + width} ${y}V${y + height}Z`}
        fill={ROW_FILL[row]}
        stroke={yours ? "#4a4a4a" : "#2b2b2b"}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {windows.map((pane, i) => (
        <rect key={i} {...pane} rx="1.5" fill="#0c0c0c" />
      ))}
      <g data-lights={place} className="m-lights">
        {windows.map((pane, i) => (
          <rect key={i} {...pane} rx="1.5" fill="var(--m-amber)" />
        ))}
      </g>
      <g data-report={place} className="m-report">
        <circle cx={middle} cy={y - roof - 15} r={yours ? 9 : 6} fill={yours ? "var(--m-amber)" : "#cbbcff"} />
        {yours ? (
          <text x={middle} y={y - roof - 32} textAnchor="middle" fontSize="17" fontWeight="500" fill="#ededed">
            You
          </text>
        ) : null}
      </g>
    </g>
  );
}

type Gsap = typeof import("gsap").gsap;

/** Builds the timeline. Everything on it is a transform or an opacity; one second is the whole scroll. */
function play(gsap: Gsap, section: HTMLElement, count: HTMLElement | null) {
  // Growing a section that is already on screen, or above it, would move the
  // page under the reader. It stays still for this visit instead.
  if (section.getBoundingClientRect().top < window.innerHeight) return;
  section.classList.add("is-live");

  const all = (selector: string) => gsap.utils.toArray<SVGElement | HTMLElement>(selector, section);
  const place = (el: Element, name: string) => Number(el.getAttribute(name));
  let shown = -1;
  const timeline = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: { trigger: section, start: "top top", end: "bottom bottom", scrub: 0.4 },
    onUpdate() {
      const dark = darkAt(timeline.progress(), TOTAL);
      if (count && dark !== shown) count.textContent = String(dark);
      shown = dark;
    },
  });

  for (const lights of all("[data-lights]")) {
    const at = darkFrom(place(lights, "data-lights"), TOTAL);
    // A flicker, then dark.
    timeline.fromTo(lights, { opacity: 1 }, { opacity: 0.25, duration: 0.008 }, at);
    timeline.to(lights, { opacity: 0.8, duration: 0.006 }, at + 0.01);
    timeline.to(lights, { opacity: 0, duration: 0.01 }, at + 0.018);
  }
  for (const report of all("[data-report]")) {
    const at = darkFrom(place(report, "data-report"), TOTAL) + 0.02;
    timeline.fromTo(
      report,
      { opacity: 0, scale: 0.2, y: 14, transformOrigin: "50% 100%" },
      { opacity: 1, scale: 1, y: 0, duration: 0.035, ease: "back.out(2.2)" },
      at,
    );
  }

  const steps = all("[data-step]");
  const starts = [0.06, 0.28, 0.74];
  steps.forEach((step, i) => {
    timeline.fromTo(step, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.05 }, starts[i]);
    if (i < steps.length - 1) timeline.to(step, { opacity: 0, y: -16, duration: 0.04 }, starts[i + 1] - 0.04);
  });

  // The street's own light goes, and the sky it was hiding shows.
  timeline.fromTo(all("[data-glow]"), { opacity: 1 }, { opacity: 0, duration: 0.56 }, 0.24);
  timeline.fromTo(all("[data-stars]"), { opacity: 0.1 }, { opacity: 1, duration: 0.5 }, 0.36);

  // The rows drift at different speeds, which gives the drawing depth.
  for (const row of all("[data-row]")) {
    const depth = place(row, "data-row");
    timeline.fromTo(row, { y: 26 * depth }, { y: -6 * depth, duration: 1 }, 0);
  }
  timeline.set({}, {}, 1);

  return () => {
    section.classList.remove("is-live");
    if (count) count.textContent = String(TOTAL);
  };
}
