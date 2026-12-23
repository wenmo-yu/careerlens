"use client";

import * as React from "react";
import { createContext, useContext } from "react";
import { motion, type HTMLMotionProps, type Variants } from "motion/react";
import { useMotionReduced } from "@/lib/hooks/use-reduced-motion";
import { EASE_SIGNAL, revealVariants, staggerContainer } from "@/lib/motion/presets";
import { cn } from "@/lib/ui/cn";

const StaggerContext = createContext(false);

const reducedContainer: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0, delayChildren: 0 } },
};

const reducedItem: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0, ease: EASE_SIGNAL, delay: 0 },
  },
};

// Keep a real "visible" variant even under reduced motion: SSR renders the
// initial hidden state, so dropping the variant after hydration would leave
// cards at opacity 0 forever. Instead, reveal them with zero duration.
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
        variants={reduced ? reducedContainer : staggerContainer}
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
    <motion.div
      className={cn(className)}
      variants={reduced ? reducedItem : revealVariants}
      {...props}
    >
      {children}
    </motion.div>
  );
}
