import * as React from "react";
import { cn } from "@/lib/ui/cn";

/** Loading placeholder. Pair with a matching layout height to avoid jumps. */
export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-lg bg-surface-2 motion-reduce:animate-none", className)}
      {...props}
    />
  );
}
