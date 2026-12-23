import * as React from "react";
import { cn } from "@/lib/ui/cn";

/** Keyboard shortcut chip (e.g. ⌘K in the command palette trigger). */
export function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-line-strong bg-surface-2 px-1.5",
        "font-mono text-[10px] font-medium leading-none text-muted",
        className,
      )}
      {...props}
    />
  );
}
