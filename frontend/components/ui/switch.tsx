"use client";

import * as React from "react";
import { Switch as SwitchPrimitive } from "radix-ui";
import { cn } from "@/lib/ui/cn";

export function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-line-strong bg-surface-3",
        "transition-colors duration-200 ease-[var(--ease)]",
        "data-[state=checked]:border-brand data-[state=checked]:bg-brand",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "pointer-events-none block size-[18px] translate-x-0.5 rounded-full bg-ink shadow-sm",
          "transition-transform duration-200 ease-[var(--ease)] data-[state=checked]:translate-x-[20px]",
        )}
      />
    </SwitchPrimitive.Root>
  );
}
