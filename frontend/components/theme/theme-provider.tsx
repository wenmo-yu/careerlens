"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";

export type ThemePreference = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";

export const THEME_STORAGE_KEY = "careerlens:theme";
export const THEME_EVENT = "careerlens:theme-change";
const DEFAULT_THEME: ThemePreference = "dark";

/** Runs before first paint so web and Tauri clients never flash the wrong theme. */
export const THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var p=localStorage.getItem(k);var m=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;var t=p==='light'?'light':p==='system'?(m?'dark':'light'):'dark';document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;}catch(e){document.documentElement.dataset.theme='dark';}})();`;

function readPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "dark" || stored === "light" || stored === "system") return stored;
  } catch {
    /* storage unavailable */
  }
  return DEFAULT_THEME;
}

function systemTheme(): ResolvedTheme {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "dark";
  }
}

function resolve(preference: ThemePreference): ResolvedTheme {
  return preference === "system" ? systemTheme() : preference;
}

function applyTheme(resolved: ResolvedTheme) {
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(THEME_EVENT, callback);
  const media = window.matchMedia?.("(prefers-color-scheme: dark)");
  media?.addEventListener("change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(THEME_EVENT, callback);
    media?.removeEventListener("change", callback);
  };
}

type ThemeContextValue = {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setTheme: (next: ThemePreference) => void;
  toggle: () => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  preference: DEFAULT_THEME,
  resolved: "dark",
  setTheme: () => {},
  toggle: () => {},
});

/** 快照 = 偏好 + 解析后的生效主题：跟随系统时 matchMedia 变化也会改变快照，
 * 让 storage、自定义事件、matchMedia 三处订阅的任一变化都触发重渲染。 */
type ThemeSnapshot = { preference: ThemePreference; resolved: ResolvedTheme };

// useSyncExternalStore 要求 getSnapshot 返回稳定引用，仅在值变化时换新对象。
let cachedSnapshot: ThemeSnapshot = { preference: DEFAULT_THEME, resolved: "dark" };

function readSnapshot(): ThemeSnapshot {
  const preference = readPreference();
  const resolved = resolve(preference);
  if (cachedSnapshot.preference !== preference || cachedSnapshot.resolved !== resolved) {
    cachedSnapshot = { preference, resolved };
  }
  return cachedSnapshot;
}

const SERVER_SNAPSHOT: ThemeSnapshot = { preference: DEFAULT_THEME, resolved: "dark" };

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const snapshot = useSyncExternalStore(subscribe, readSnapshot, () => SERVER_SNAPSHOT);
  const { preference, resolved } = snapshot;

  useEffect(() => {
    applyTheme(resolved);
  }, [resolved]);

  const setTheme = useCallback((next: ThemePreference) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* storage unavailable: apply for this session only */
    }
    window.dispatchEvent(new Event(THEME_EVENT));
    applyTheme(resolve(next));
  }, []);

  const toggle = useCallback(() => {
    setTheme(resolve(readPreference()) === "dark" ? "light" : "dark");
  }, [setTheme]);

  const value = useMemo(
    () => ({ preference, resolved, setTheme, toggle }),
    [preference, resolved, setTheme, toggle],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
