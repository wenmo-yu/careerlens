"use client";

import { useSyncExternalStore } from "react";
import { useReducedMotion } from "motion/react";

function subscribe(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-motion"],
  });
  media.addEventListener("change", onChange);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", onChange);
  };
}

function getSnapshot() {
  return document.documentElement.dataset.motion === "reduced";
}

/**
 * True when motion should be reduced: either the OS preference
 * (`prefers-reduced-motion`) or the in-app toggle writes
 * `html[data-motion="reduced"]` (careerlens-motion localStorage key).
 */
export function useMotionReduced() {
  const media = useReducedMotion();
  const manual = useSyncExternalStore(subscribe, getSnapshot, () => false);
  return Boolean(media || manual);
}
