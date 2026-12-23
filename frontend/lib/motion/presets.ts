import type { Transition, Variants } from "motion/react";

/** Canonical easing curve for CareerLens (matches --ease). */
export const EASE_SIGNAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Canonical durations in seconds. Keep components on these values. */
export const DURATION = {
  hover: 0.18,
  base: 0.3,
  reveal: 0.55,
  dialog: 0.22,
  count: 0.9,
} as const;

/** Shared spring for layout/tab/dialog snaps. */
export const springSnap: Transition = {
  type: "spring",
  stiffness: 320,
  damping: 30,
  mass: 0.8,
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: DURATION.base, ease: EASE_SIGNAL } },
};

/** Enter reveal: 16px rise + fade, once per element. */
export const revealVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: DURATION.reveal, ease: EASE_SIGNAL },
  },
};

/** Parent variant that staggers direct `StaggerItem` children. */
export const staggerContainer: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.06, delayChildren: 0.04 },
  },
};

export const staggerItem: Variants = revealVariants;

/** Dialog / overlay entry. */
export const dialogTransition: Transition = {
  duration: DURATION.dialog,
  ease: EASE_SIGNAL,
};

/** Hero headline word-level reveal. */
export const blurWord: Variants = {
  hidden: { opacity: 0, y: 12, filter: "blur(8px)" },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: DURATION.reveal, ease: EASE_SIGNAL },
  },
};
