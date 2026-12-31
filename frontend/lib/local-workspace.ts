"use client";

import { useSyncExternalStore } from "react";
import { activeDemoUserId, publicDemoForced, resetDemoStore } from "./demo-case";
import { resetCaseGuide } from "./demo-guide";
import { siteHref } from "./workspace-routes";

const storageKey = "careerlens-local-workspace";
const demoKey = "careerlens-demo-mode";
export const DEMO_INTRO_KEY = "careerlens-demo-intro-ack";
const initialUser = "demo-user";
const listeners = new Set<() => void>();
let currentUser = initialUser;

function current() {
  if (publicDemoForced()) return "public-case";
  try {
    return window.sessionStorage.getItem(storageKey) ?? currentUser;
  } catch {
    return currentUser;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function setLocalWorkspaceUser(value: string) {
  currentUser = value;
  try {
    window.sessionStorage.setItem(storageKey, value);
  } catch {
    // Keep the selection for the current page when session storage is disabled.
  }
  listeners.forEach((listener) => listener());
}

export function useLocalWorkspaceUser() {
  return useSyncExternalStore(subscribe, current, () => publicDemoForced() ? "public-case" : initialUser);
}

function currentDemo() {
  if (publicDemoForced()) return true;
  try {
    return window.sessionStorage.getItem(demoKey) === "1";
  } catch {
    return false;
  }
}

export function setDemoMode(active: boolean) {
  try {
    if (active) window.sessionStorage.setItem(demoKey, "1");
    else window.sessionStorage.removeItem(demoKey);
  } catch {
    // Session storage can be disabled; the in-page state still follows the caller.
  }
  listeners.forEach((listener) => listener());
}

export function useDemoMode() {
  return useSyncExternalStore(subscribe, currentDemo, publicDemoForced);
}

export function enterDemoCase() {
  if (currentDemo()) return;
  window.sessionStorage.removeItem("careerlens-exit-case-lock");
  window.sessionStorage.setItem("careerlens-user-before-demo", current());
  const user = `demo-${crypto.randomUUID().slice(0, 8)}`;
  window.sessionStorage.setItem("careerlens-demo-user", user);
  setDemoMode(true);
  setLocalWorkspaceUser(user);
}

export function exitDemoCase(pane = "profile"): boolean {
  // 重置会清空本窗口的案例资料、画像与引导进度，误触代价高，先确认。
  if (!window.confirm("重置会清空这个窗口里的案例资料、画像与引导进度。要继续吗？")) return false;
  resetCaseGuide(activeDemoUserId());
  // Public static site: "exit" means reset the fictional case and return to
  // its landing page, never a real work area. demoCaseActive() stays forced
  // true by NEXT_PUBLIC_PUBLIC_DEMO, so no real backend is reachable either way.
  if (publicDemoForced()) {
    resetDemoStore();
    window.sessionStorage.removeItem(DEMO_INTRO_KEY);
    window.sessionStorage.removeItem("careerlens-demo-user");
    window.location.assign(siteHref("/demo"));
    return true;
  }
  const current = window.location;
  const path = current.pathname.endsWith("/") && current.pathname !== "/" ? "/workspace/" : "/workspace";
  const target = new URL(path, current.href);
  target.hash = pane;
  // 先把 URL 上的 demo=1 去掉：否则 setLocalWorkspaceUser 触发的 effect 重跑
  // 会在 URL 还是 ?demo=1 时重新生成临时账号，导致退出后又进入案例。
  window.history.replaceState(null, "", target.href);

  resetDemoStore();
  const previous = window.sessionStorage.getItem("careerlens-user-before-demo");
  window.sessionStorage.removeItem("careerlens-demo-user");
  window.sessionStorage.removeItem(DEMO_INTRO_KEY);
  window.sessionStorage.removeItem("careerlens-user-before-demo");
  window.sessionStorage.setItem("careerlens-exit-case-lock", "1");
  window.sessionStorage.setItem("careerlens-exit-notice", "1");
  setLocalWorkspaceUser(previous || initialUser);
  setDemoMode(false);

  // URL 已同步为干净的 /workspace#pane，重新加载即可拿到普通工作区状态。
  window.location.reload();
  return true;
}
