"use client";

import { useSyncExternalStore } from "react";
import { activeDemoUserId, demoCaseActive } from "./demo-case";

export type GuideStepId = "evidence" | "job" | "schedule" | "report" | "resume" | "followup";
type GuideReceipt = { status: "done" | "skipped"; targetId?: string; updatedAt: string };
type GuideState = Partial<Record<GuideStepId, GuideReceipt>>;
const empty: GuideState = {};
const memory = new Map<string, GuideState>();
const listeners = new Set<() => void>();
const keyFor = (userId: string) => `careerlens-demo-guide-v3:${userId}`;
const changes = () => listeners.forEach((listen) => listen());

function snapshot() {
  const key = keyFor(activeDemoUserId());
  const saved = memory.get(key);
  if (saved) return saved;
  let state = empty;
  try {
    const raw = JSON.parse(window.sessionStorage.getItem(key) || "{}");
    if (raw && typeof raw === "object" && !Array.isArray(raw)) state = raw;
  } catch {
    // The current window can still keep receipts in memory.
  }
  memory.set(key, state);
  return state;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useCaseGuide() {
  return useSyncExternalStore(subscribe, snapshot, () => empty);
}

export function recordGuideStep(step: GuideStepId, targetId?: string) {
  if (!demoCaseActive() || new URLSearchParams(window.location.search).get("guide") !== "1") return;
  const key = keyFor(activeDemoUserId());
  const state = snapshot();
  if (state[step]?.status === "done" && (!targetId || state[step]?.targetId === targetId)) return;
  const next: GuideState = {
    ...state, [step]: { status: targetId ? "done" : "skipped", targetId, updatedAt: new Date().toISOString() },
  };
  memory.set(key, next);
  try { window.sessionStorage.setItem(key, JSON.stringify(next)); } catch { /* current window retains state */ }
  changes();
}

export function resetCaseGuide(userId: string) {
  const key = keyFor(userId);
  memory.delete(key);
  try { window.sessionStorage.removeItem(key); } catch { /* in-memory guide was cleared */ }
  changes();
}
