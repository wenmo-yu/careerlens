import * as React from "react";
import { cn } from "@/lib/ui/cn";
import { SpotlightCard } from "./spotlight-card";

/** 12-column desktop bento grid (desktop-first; no mobile breakpoints). */
export function BentoGrid({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("grid grid-cols-12 gap-4", className)} {...props} />;
}

/** Bento cell with pointer spotlight. Pass `col-span-*` via className. */
export function BentoCard({ className, children, ...props }: React.ComponentProps<"div">) {
  return (
    <SpotlightCard className={cn("col-span-12", className)} {...props}>
      {children}
    </SpotlightCard>
  );
}
