"use client";

import * as React from "react";
import { createContext, useContext } from "react";
import { motion, type HTMLMotionProps, type Variants } from "motion/react";
import { useMotionReduced } from "@/lib/hooks/use-reduced-motion";
import { EASE_SIGNAL, staggerContainer } from "@/lib/motion/presets";
import { cn } from "@/lib/ui/cn";

const StaggerContext = createContext(false);

/** Gentle rise without opacity changes: content is never hidden. */
const riseItem: Variants = {
  hidden: { y: 14 },
  visible: {
    y: 0,
    transition: { duration: 0.4, ease: EASE_SIGNAL, delay: 0 },
  },
};

const reducedContainer: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0, delayChildren: 0 } },
};

const reducedItem: Variants = {
  hidden: { y: 0 },
  visible: { y: 0, transition: { duration: 0, ease: EASE_SIGNAL, delay: 0 } },
};

// Items stay visible the whole time (opacity 1) and only slide up a few
// pixels when the container enters the viewport, so anchor jumps, slow
// scrolls and prints never show a blank region where cards should be.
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
      variants={reduced ? reducedItem : riseItem}
      {...props}
    >
      {children}
    </motion.div>
  );
}
