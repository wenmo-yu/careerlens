"use client";

import { useEffect } from "react";

const KEY = "careerlens-motion";

/**
 * Applies the in-app reduced-motion preference (`careerlens-motion`) to
 * `<html data-motion>` on every route, including marketing pages after a
 * hard refresh. Stored as "reduced" or "normal"; missing means "normal".
 */
export function MotionRoot() {
  useEffect(() => {
    const apply = () => {
      const reduced = window.localStorage.getItem(KEY) === "reduced";
      document.documentElement.dataset.motion = reduced ? "reduced" : "normal";
    };
    apply();
    window.addEventListener("storage", apply);
    return () => window.removeEventListener("storage", apply);
  }, []);

  return null;
}
