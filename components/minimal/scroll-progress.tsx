/**
 * A 1px ink hairline under the nav that fills with page scroll. CSS only
 * (minimal.css): browsers without scroll timelines do not show it.
 */
export function ScrollProgress() {
  return (
    <div
      aria-hidden
      className="m-progress absolute inset-x-0 bottom-[-1px] h-px origin-left bg-[var(--m-ink)]"
    />
  );
}
