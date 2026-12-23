"use client";

import * as React from "react";
import { createContext, useContext } from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { useMotionReduced } from "@/lib/hooks/use-reduced-motion";
import { revealVariants, staggerContainer } from "@/lib/motion/presets";
import { cn } from "@/lib/ui/cn";

const StaggerContext = createContext(false);

/** Parent that staggers direct `StaggerItem` children (60ms) on first view. */
export function Stagger({
  className,
  children,
  ...props
}: Omit<HTMLMotionProps<"div">, "variants" | "initial" | "whileInView" | "viewport">) {
  const reduced = useMotionReduced();
  return (
    <StaggerContext.Provider value={reduced}>
      <motion.div
        className={cn(className)}
        variants={reduced ? undefined : staggerContainer}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        {...props}
      >
        {children}
      </motion.div>
    </StaggerContext.Provider>
  );
}

export function StaggerItem({
  className,
  children,
  ...props
}: Omit<HTMLMotionProps<"div">, "variants">) {
  const reduced = useContext(StaggerContext);
  return (
    <motion.div className={cn(className)} variants={reduced ? undefined : revealVariants} {...props}>
      {children}
    </motion.div>
  );
}
