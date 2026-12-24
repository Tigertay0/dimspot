"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Drives the reveal classes in minimal.css. "rest" is how the server sends the
 * element: fully visible, so nothing is ever hidden waiting for a script that
 * may not arrive. Once this runs, an element still below the screen is put in
 * its starting position ("armed"), and plays when it scrolls into view.
 */
export type Reveal = "rest" | "armed" | "shown";

export function useShown<T extends Element>(amount = 0.4) {
  const ref = useRef<T>(null);
  const [reveal, setReveal] = useState<Reveal>("rest");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let first = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setReveal("shown");
          observer.disconnect();
        } else if (first && entry.boundingClientRect.top > window.innerHeight) {
          setReveal("armed");
        }
        first = false;
      },
      { threshold: amount },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [amount]);

  return { ref, reveal, shown: reveal === "shown" };
}
