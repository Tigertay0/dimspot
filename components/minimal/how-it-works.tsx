"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { MinimalPhone, type Screen } from "./phone";

const STEPS: { screen: Screen; short: string; title: string; body: string }[] = [
  {
    screen: "report",
    short: "Report",
    title: "Report what’s down",
    body: "Tap the service that dropped and place a pin. It takes about ten seconds.",
  },
  {
    screen: "confirm",
    short: "Confirm",
    title: "Confirm what others report",
    body: "One tap tells your neighbors it isn’t just them, so the map stays honest.",
  },
  {
    screen: "alerts",
    short: "Alerts",
    title: "Get an alert for your home",
    body: "Set your home, and Dimspot tells you when something nearby goes down.",
  },
];

/**
 * On a wide screen the phone stays put while the steps scroll past it, and it
 * shows the step in the middle of the screen. On a phone the steps are tabs,
 * since the two do not fit side by side.
 */
export function HowItWorks() {
  const [active, setActive] = useState(0);
  const rows = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    // A line across the middle of the screen: the step it crosses is active.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(rows.current.indexOf(entry.target as HTMLLIElement));
        }
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const row of rows.current) if (row) observer.observe(row);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="grid gap-8 md:grid-cols-2 md:gap-16">
      <div className="md:hidden">
        <div
          role="group"
          aria-label="How Dimspot works"
          className="relative grid grid-cols-3 rounded-full bg-[var(--m-surface-2)] p-1"
        >
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 w-[calc((100%-8px)/3)] rounded-full border border-[var(--m-line)] bg-[var(--m-surface)] shadow-[var(--m-shadow-btn)] transition-transform duration-300 ease-[var(--m-ease)] motion-reduce:transition-none"
            style={{ transform: `translateX(${active * 100}%)` }}
          />
          {STEPS.map((step, i) => (
            <button
              key={step.screen}
              type="button"
              aria-pressed={active === i}
              onClick={() => setActive(i)}
              className={cn(
                "relative min-h-11 rounded-full px-2 text-sm font-medium transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-ink)]",
                active === i ? "text-[var(--m-ink)]" : "text-[var(--m-muted)]",
              )}
            >
              {step.short}
            </button>
          ))}
        </div>
        <div key={active} className="m-swap mt-5 min-h-[5.5rem] text-base leading-[1.55] text-[var(--m-ink-2)]">
          <p className="text-lg font-medium text-[var(--m-ink)]">{STEPS[active].title}</p>
          <p>{STEPS[active].body}</p>
        </div>
        <noscript>
          <ul className="flex flex-col gap-4 text-base leading-[1.55] text-[var(--m-ink-2)]">
            {STEPS.slice(1).map((step) => (
              <li key={step.screen}>
                <span className="block text-lg font-medium text-[var(--m-ink)]">{step.title}</span>
                {step.body}
              </li>
            ))}
          </ul>
        </noscript>
      </div>

      <ol className="hidden md:block">
        {STEPS.map((step, i) => (
          <li
            key={step.screen}
            ref={(el) => {
              rows.current[i] = el;
            }}
            className="flex min-h-[min(70svh,600px)] items-center"
          >
            <div
              className={cn(
                // Muted ink rather than opacity, so a step still reads before its turn.
                "relative max-w-[440px] pl-8 text-[var(--m-muted)] transition-colors duration-300 ease-[var(--m-ease)]",
                active === i && "text-[var(--m-ink)]",
              )}
            >
              <span aria-hidden className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-[var(--m-line)]">
                <span
                  className={cn(
                    "block h-full origin-top rounded-full bg-[var(--m-ink)] transition-transform duration-500 ease-[var(--m-ease)] motion-reduce:transition-none",
                    active === i ? "scale-y-100" : "scale-y-0",
                  )}
                />
              </span>
              <span className="font-mono text-sm text-[var(--m-muted)]">{i + 1}</span>
              <h3 className="mt-2 text-[clamp(22px,2.2vw,28px)] leading-[1.15] font-medium tracking-[-0.025em]">
                {step.title}
              </h3>
              <p className="mt-3 text-lg leading-[1.55]">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="md:sticky md:top-16 md:flex md:h-[calc(100svh-4rem)] md:items-center md:self-start">
        <MinimalPhone
          screen={STEPS[active].screen}
          className="max-w-[min(320px,calc((100svh-9rem)*0.462))] max-md:max-w-[min(264px,calc((100svh-18rem)*0.462))]"
        />
      </div>
    </div>
  );
}
