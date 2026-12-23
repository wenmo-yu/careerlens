import * as React from "react";
import { cn } from "@/lib/ui/cn";

export function Progress({
  value = 0,
  max = 100,
  className,
  indicatorClassName,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  value?: number;
  max?: number;
  indicatorClassName?: string;
}) {
  const safeMax = max > 0 ? max : 100;
  const clamped = Math.min(safeMax, Math.max(0, Number.isFinite(value) ? value : 0));
  const percent = (clamped / safeMax) * 100;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-surface-3", className)}
      {...props}
    >
      <div
        className={cn("h-full rounded-full bg-brand transition-[width] duration-500 ease-[var(--ease)]", indicatorClassName)}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
