"use client";

import { motion } from "motion/react";
import { useMotionReduced } from "@/lib/hooks/use-reduced-motion";
import { cn } from "@/lib/ui/cn";

export type SectionTab = { id: string; label: string; count?: number };

/**
 * In-page section tabs (Agent / Settings). Keeps `.workspace-tabs`,
 * `.workspace-tab`, `.tab-count` and `aria-current` hooks used by E2E,
 * and adds a sliding Ember pill for the active tab.
 */
export function SectionTabs({ idPrefix, label, tabs, active, onSelect, note, className }: {
  idPrefix: string;
  label: string;
  tabs: SectionTab[];
  active: string;
  onSelect: (id: string) => void;
  note?: string;
  className?: string;
}) {
  const reduced = useMotionReduced();
  const pill = `${idPrefix}-section-tab-pill`;
  return (
    <nav
      className={cn("workspace-tabs flex flex-wrap items-center justify-between gap-3 pb-1", className)}
      aria-label={label}
    >
      <div className="workspace-tabs-track inline-flex items-center gap-1 rounded-2xl border border-line bg-surface/80 p-1 shadow-[inset_0_1px_0_rgba(242,236,223,0.04)]">
        {tabs.map((tab) => {
          const isActive = active === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={cn(
                "workspace-tab relative inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border-0 bg-transparent px-3.5 py-0 text-[13px] font-medium transition-colors active:scale-100",
                isActive ? "is-active text-ink" : "text-muted hover:bg-surface-2 hover:text-ink",
              )}
              onClick={() => onSelect(tab.id)}
              aria-current={isActive ? "page" : undefined}
            >
              {isActive && (reduced ? (
                <span aria-hidden="true" className="absolute inset-0 rounded-xl border border-brand-line bg-brand-soft" />
              ) : (
                <motion.span
                  aria-hidden="true"
                  layoutId={pill}
                  className="absolute inset-0 rounded-xl border border-brand-line bg-brand-soft"
                  transition={{ type: "spring", stiffness: 380, damping: 32, mass: 0.8 }}
                />
              ))}
              <span className="relative">{tab.label}</span>
              {tab.count !== undefined && tab.count > 0 && (
                <span className="tab-count relative">{tab.count}</span>
              )}
            </button>
          );
        })}
      </div>
      {note && (
        <span className="workspace-tabs-note font-mono text-[10px] uppercase tracking-[0.12em] text-faint">
          {note}
        </span>
      )}
    </nav>
  );
}
