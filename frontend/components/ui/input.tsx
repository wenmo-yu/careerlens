import * as React from "react";
import { cn } from "@/lib/ui/cn";

const fieldBase = [
  "w-full rounded-xl border border-line-strong bg-surface-2 text-sm text-ink",
  "placeholder:text-faint",
  "transition-[border-color,box-shadow,background-color] duration-200 ease-[var(--ease)]",
  "hover:border-line-strong",
  "focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25",
  "disabled:cursor-not-allowed disabled:opacity-50",
  "aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/25",
].join(" ");

export function Input({ className, type = "text", ...props }: React.ComponentProps<"input">) {
  return <input type={type} className={cn(fieldBase, "h-10 px-3", className)} {...props} />;
}

export function Textarea({ className, rows = 4, ...props }: React.ComponentProps<"textarea">) {
  return <textarea rows={rows} className={cn(fieldBase, "min-h-24 resize-y px-3 py-2.5", className)} {...props} />;
}

export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        fieldBase,
        "h-10 appearance-none bg-[length:14px] bg-[right_10px_center] bg-no-repeat py-0 pl-3 pr-8",
        "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%239c9384' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")]",
        className,
      )}
      {...props}
    />
  );
}
