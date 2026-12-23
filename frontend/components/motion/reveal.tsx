"use client";

import * as React from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { useMotionReduced } from "@/lib/hooks/use-reduced-motion";
import { DURATION, EASE_SIGNAL } from "@/lib/motion/presets";
import { cn } from "@/lib/ui/cn";

type RevealProps = Omit<HTMLMotionProps<"div">, "initial" | "whileInView" | "viewport"> & {
  /** Seconds to delay the reveal. */
  delay?: number;
  /** Rise distance in px (default 16). */
  y?: number;
};

/** Fade + rise once when scrolled into view. Honours reduced motion. */
export function Reveal({ className, children, delay = 0, y = 16, ...props }: RevealProps) {
  const reduced = useMotionReduced();
  return (
    <motion.div
      className={cn(className)}
      initial={{ opacity: reduced ? 1 : 0, y: reduced ? 0 : y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: reduced ? 0 : DURATION.reveal, ease: EASE_SIGNAL, delay: reduced ? 0 : delay }}
      {...props}
    >
      {children}
    </motion.div>
  );
}
