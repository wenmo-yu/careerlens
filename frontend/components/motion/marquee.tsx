import * as React from "react";
import { cn } from "@/lib/ui/cn";

type MarqueeProps = {
  items: string[];
  className?: string;
  itemClassName?: string;
};

/**
 * Seamless low-contrast loop (CSS animation). Pauses on hover and under
 * reduced motion; the second copy is hidden from assistive tech.
 */
export function Marquee({ items, className, itemClassName }: MarqueeProps) {
  const copy = (hidden: boolean) => (
    <div
      aria-hidden={hidden || undefined}
      className="flex shrink-0 items-center gap-10 pr-10"
    >
      {items.map((item, index) => (
        <span
          key={`${item}-${index}`}
          className={cn(
            "inline-flex items-center gap-10 whitespace-nowrap font-mono text-[12px] uppercase tracking-[0.16em] text-muted",
            itemClassName,
          )}
        >
          {item}
          <span aria-hidden="true" className="size-1 rounded-full bg-brand/60" />
        </span>
      ))}
    </div>
  );

  return (
    <div
      className={cn(
        "group/marquee relative flex overflow-hidden",
        "[mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]",
        className,
      )}
    >
      <div className="flex w-max animate-marquee group-hover/marquee:[animation-play-state:paused] motion-reduce:animate-none">
        {copy(false)}
        {copy(true)}
      </div>
    </div>
  );
}
