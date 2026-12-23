"use client";

import * as React from "react";
import { useRef } from "react";
import { cn } from "@/lib/ui/cn";

type SpotlightCardProps = React.ComponentProps<"div"> & {
  /** Warm glow strength (default 0.13). */
  glow?: number;
};

/**
 * Glass card whose Ember spotlight follows the pointer (CSS variables only,
 * no WebGL). Touch devices simply never show the spotlight.
 */
export function SpotlightCard({
  className,
  children,
  glow = 0.13,
  onPointerMove,
  ...props
}: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const element = ref.current;
    if (element) {
      const rect = element.getBoundingClientRect();
      element.style.setProperty("--mx", `${event.clientX - rect.left}px`);
      element.style.setProperty("--my", `${event.clientY - rect.top}px`);
    }
    onPointerMove?.(event);
  }

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      className={cn(
        "group/spotlight relative overflow-hidden rounded-[18px] border border-line bg-surface",
        "shadow-[inset_0_1px_0_rgba(242,236,223,0.05),0_2px_10px_rgba(0,0,0,0.22)]",
        "transition-[border-color,transform] duration-200 ease-[var(--ease)] hover:border-line-strong",
        "motion-reduce:transition-none",
        className,
      )}
      {...props}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 ease-[var(--ease)] group-hover/spotlight:opacity-100"
        style={{
          background: `radial-gradient(420px circle at var(--mx, 50%) var(--my, 50%), rgba(255, 106, 61, ${glow}), transparent 62%)`,
        }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}
