"use client";

import { ChevronRight, Search } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";
import { useNavigationCollapsed, useWorkspaceView } from "@/components/site-sidebar";
import { openCommandPalette } from "@/lib/ui/shell-events";
import { workspaceAreas } from "@/lib/workspace-routes";

const paneLabels = Object.fromEntries(
  workspaceAreas.flatMap((area) => area.entries.map((entry) => [entry.id, entry.label])),
);

/** Sticky product context bar: breadcrumb, evidence boundary, ⌘K trigger. */
export function ProductTopbar() {
  const { pane } = useWorkspaceView();
  const collapsed = useNavigationCollapsed();
  const label = paneLabels[pane] ?? "工作台";

  return (
    <header className={[
      "sticky top-0 z-40 flex h-14 items-center justify-between gap-6 border-b border-line",
      "bg-bg/85 px-8 backdrop-blur-xl",
    ].join(" ")}>
      <div className={`flex min-w-0 items-center gap-2 text-[13px] ${collapsed ? "pl-[152px]" : ""}`}>
        <span className="font-mono uppercase tracking-[0.14em] text-faint">CareerLens</span>
        <ChevronRight className="size-3.5 shrink-0 text-faint" aria-hidden="true" />
        <span className="truncate font-semibold text-ink">{label}</span>
      </div>

      <div className="hidden items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-[11px] text-ink-2 lg:inline-flex">
        <span className="size-1.5 rounded-full bg-lime" aria-hidden="true" />
        <span>本机数据 · 示例内容均为虚构</span>
      </div>

      <button type="button" onClick={openCommandPalette} aria-label="打开命令面板"
        className={[
          "inline-flex h-9 cursor-pointer items-center gap-2.5 rounded-xl border border-line-strong",
          "bg-surface-2 px-3 text-[13px] text-muted transition-colors",
          "hover:border-brand-line hover:text-ink",
        ].join(" ")}>
        <Search className="size-4 text-faint" aria-hidden="true" />
        <span>搜索或跳转</span>
        <Kbd>⌘K</Kbd>
      </button>
    </header>
  );
}
