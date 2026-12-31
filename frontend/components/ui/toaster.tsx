"use client";

import { Toaster as SonnerToaster } from "sonner";
import { useTheme } from "@/components/theme/theme-provider";

/** Global toast outlet (Sonner), following the active theme. */
export function Toaster() {
  const { resolved } = useTheme();
  return (
    <SonnerToaster
      theme={resolved}
      position="bottom-right"
      offset={20}
      gap={10}
      toastOptions={{
        style: {
          background: "var(--surface-2)",
          border: "1px solid var(--line-strong)",
          color: "var(--ink)",
          borderRadius: "14px",
          boxShadow: "var(--shadow-lg)",
          fontFamily: "var(--sans)",
        },
      }}
    />
  );
}
