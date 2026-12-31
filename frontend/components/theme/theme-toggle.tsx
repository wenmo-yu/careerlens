"use client";

import { Moon, Sun } from "lucide-react";

import { useTheme } from "@/components/theme/theme-provider";
import { cn } from "@/lib/ui/cn";

export function ThemeToggle({
  className,
  variant = "shell",
}: {
  className?: string;
  variant?: "shell" | "hero";
}) {
  const { resolved, toggle } = useTheme();
  const isDark = resolved === "dark";
  const label = isDark ? "切换浅色外观" : "切换深色外观";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={cn(
        "grid size-9 cursor-pointer place-items-center rounded-xl border p-0 transition-colors",
        variant === "shell"
          ? "border-line-strong bg-surface-2 text-muted hover:border-brand-line hover:bg-brand-soft hover:text-ink"
          : "border-line-strong bg-[var(--inset-hairline)] text-ink-2 hover:border-brand-line hover:text-ink",
        className,
      )}
    >
      {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}
