"use client";

import { useSyncExternalStore } from "react";

const getServerSnapshot = () => "⌘K";
const subscribe = () => () => {};

function readShortcut() {
  const platform = navigator.platform || navigator.userAgent || "";
  return /Mac|iPhone|iPad|iPod/i.test(platform) ? "⌘K" : "Ctrl K";
}

/**
 * Platform-aware modifier label for the command palette shortcut.
 * Server rendering and hydration use the macOS glyph; on Windows/Linux the
 * client immediately reports "Ctrl K" to match the actual handler
 * (`metaKey || ctrlKey` in CommandPalette).
 */
export function useCommandShortcut() {
  return useSyncExternalStore(subscribe, readShortcut, getServerSnapshot);
}
