"use client";

import { useEffect } from "react";
import { safeGetItem } from "@/lib/safe-storage";

const KEY = "careerlens-motion";

/**
 * Applies the in-app reduced-motion preference (`careerlens-motion`) to
 * `<html data-motion>` on every route, including marketing pages after a
 * hard refresh. Stored as "reduced" or "normal"; missing means "normal".
 */
export function MotionRoot() {
  useEffect(() => {
    const apply = () => {
      // localStorage 可能被禁用（隐私模式）：读取失败按 "normal" 处理。
      const reduced = safeGetItem(KEY) === "reduced";
      document.documentElement.dataset.motion = reduced ? "reduced" : "normal";
    };
    apply();
    window.addEventListener("storage", apply);
    return () => window.removeEventListener("storage", apply);
  }, []);

  return null;
}
