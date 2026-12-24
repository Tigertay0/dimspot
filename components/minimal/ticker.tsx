"use client";

import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/lib/landing/use-prefers-reduced-motion";

const DURATION_MS = 900;

/**
 * Counts up to a value once `start` is true. The server HTML holds the final
 * value, so the figure is right without scripting.
 */
export function Ticker({ target, start, decimals = 0 }: { target: number; start: boolean; decimals?: number }) {
  const reduce = usePrefersReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || reduce || !start) return;
    const from = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, now - from) / DURATION_MS);
      el.textContent = (target * (1 - (1 - t) ** 4)).toFixed(decimals);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = target.toFixed(decimals);
    };
  }, [start, reduce, target, decimals]);

  return <span ref={ref}>{target.toFixed(decimals)}</span>;
}
