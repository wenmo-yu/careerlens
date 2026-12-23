import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/ui/cn";

/**
 * Status labels. Evidence tones always pair colour with icon + text in usage
 * (`strong` 证据充分, `partial` 部分支持, `unknown` 待核实, `gap` 已确认缺口).
 */
export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-5 tracking-wide whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "border-line bg-surface-2 text-ink-2",
        brand: "border-brand-line bg-brand-soft text-brand",
        strong: "border-lime/30 bg-lime-soft text-lime",
        partial: "border-warn/30 bg-warn-soft text-warn",
        unknown: "border-unknown/35 bg-unknown-soft text-unknown",
        gap: "border-danger/35 bg-danger-soft text-danger",
        info: "border-info/30 bg-info-soft text-info",
        paper: "border-transparent bg-paper font-mono text-paper-ink tracking-[0.08em]",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

export type BadgeProps = React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>;

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
