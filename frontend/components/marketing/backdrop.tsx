import * as React from "react";
import { cn } from "@/lib/ui/cn";

const NOISE_URL =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E";

/** Subtle paper-grain overlay (inline SVG noise, no remote assets). */
export function PaperGrain({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 opacity-[0.035] mix-blend-soft-light", className)}
      style={{ backgroundImage: `url("${NOISE_URL}")`, backgroundSize: "160px 160px" }}
    />
  );
}

/** Warm Ember glow used behind hero cards and CTA bands. */
export function SoftGlow({
  className,
  tone = "brand",
}: {
  className?: string;
  tone?: "brand" | "lime";
}) {
  const rgb = tone === "lime" ? "201,242,122" : "255,106,61";
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute rounded-full blur-3xl", className)}
      style={{ background: `radial-gradient(closest-side, rgba(${rgb},0.22), transparent)` }}
    />
  );
}

/** Hero backdrop: warm radial glow, fine grid with radial mask, hairline beam, grain. */
export function PageBackdrop({
  className,
  grid = true,
}: {
  className?: string;
  grid?: boolean;
}) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <div
        className="absolute inset-0"
        style={{ background: "radial-gradient(75% 55% at 50% -10%, rgba(255,106,61,0.16), transparent 62%)" }}
      />
      {grid && (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(242,236,223,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(242,236,223,0.045) 1px, transparent 1px)",
            backgroundSize: "64px 64px",
            maskImage: "radial-gradient(ellipse 70% 60% at 50% 30%, black, transparent)",
            WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 50% 30%, black, transparent)",
          }}
        />
      )}
      <div
        className="absolute left-1/2 top-0 h-px w-[72%] -translate-x-1/2"
        style={{ background: "linear-gradient(to right, transparent, rgba(255,106,61,0.5), transparent)" }}
      />
      <PaperGrain />
    </div>
  );
}
