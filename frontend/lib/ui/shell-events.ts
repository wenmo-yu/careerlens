const OPEN_COMMAND_EVENT = "careerlens-open-command";

/** Open the global workspace command palette from anywhere in the product shell. */
export function openCommandPalette() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(OPEN_COMMAND_EVENT));
}

export function subscribeCommandPalette(listener: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(OPEN_COMMAND_EVENT, listener);
  return () => window.removeEventListener(OPEN_COMMAND_EVENT, listener);
}
