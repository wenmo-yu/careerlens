import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
import { cn } from "@/lib/ui/cn";

/**
 * Ember-led action system. One primary action per view area.
 * Use `buttonVariants()` when styling a link (`<a className={buttonVariants(...)}>`).
 * The cva output is merged through tailwind-merge here so callers that pass the
 * result straight to `className` (without `cn`) still get variant classes to
 * replace the base resets (e.g. `bg-brand` beats `bg-transparent`).
 */
const buttonVariantStyles = cva(
  [
    "inline-flex cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-transparent bg-transparent px-0 py-0 font-semibold leading-none",
    "transition-[color,background-color,border-color,box-shadow,transform] duration-200 ease-[var(--ease)]",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
    "disabled:pointer-events-none disabled:opacity-45",
    "active:[transform:scale(0.98)] motion-reduce:transition-none motion-reduce:active:[transform:none]",
    "[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  ].join(" "),
  {
    variants: {
      variant: {
        primary:
          "bg-brand text-on-brand shadow-[inset_0_1px_0_rgba(255,255,255,.22),0_10px_28px_-14px_rgba(255,106,61,.75)] hover:bg-brand-hover",
        secondary:
          "border border-line-strong bg-surface-2 text-ink hover:border-brand-line hover:bg-surface-3",
        ghost: "text-ink-2 hover:bg-surface-2 hover:text-ink",
        subtle: "bg-brand-soft text-brand hover:bg-brand/15",
        danger:
          "border border-danger/40 bg-danger-soft text-danger hover:border-danger/60 hover:bg-danger/20",
        link: "h-auto px-0 text-brand underline-offset-4 hover:text-brand-hover hover:underline active:scale-100",
      },
      size: {
        sm: "h-9 px-3.5 text-[13px]",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-5 text-[15px]",
        icon: "size-10 p-0",
        "icon-sm": "size-8 rounded-lg p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export function buttonVariants(options?: VariantProps<typeof buttonVariantStyles>) {
  return twMerge(buttonVariantStyles(options));
}

export type ButtonProps = React.ComponentProps<"button"> & VariantProps<typeof buttonVariantStyles>;

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
