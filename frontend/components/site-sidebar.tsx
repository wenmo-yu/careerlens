"use client";

import { useEffect, useSyncExternalStore, type MouseEvent } from "react";
import { motion } from "motion/react";
import {
  BriefcaseBusiness, ChevronLeft, FileText, GraduationCap, Keyboard,
  LayoutDashboard, RotateCcw, SlidersHorizontal, Sparkles, UserRound,
  type LucideIcon,
} from "lucide-react";
import { Kbd } from "@/components/ui/kbd";
import { useCommandShortcut } from "@/lib/hooks/use-command-shortcut";
import { useMotionReduced } from "@/lib/hooks/use-reduced-motion";
import { cn } from "@/lib/ui/cn";
import { openCommandPalette } from "@/lib/ui/shell-events";
import { exitDemoCase, useDemoMode, useLocalWorkspaceUser } from "@/lib/local-workspace";
import { publicDemoForced } from "@/lib/demo-case";
import { caseGuide } from "@/lib/workspace-routes";
import { useCaseGuide } from "@/lib/demo-guide";
import { safeGetItem, safeSetItem } from "@/lib/safe-storage";
import {
  openWorkspacePane, readWorkspaceLocation, siteHref, subscribeWorkspaceLocation,
  workspaceAreas, workspaceHref, workspacePane, workspaceRecord, type WorkspacePane,
} from "@/lib/workspace-routes";

const NAV_STATE_KEY = "careerlens-nav-collapsed";
const SERVER_LOCATION = "http://localhost/workspace";

const areaIcons: Record<string, LucideIcon> = {
  工作台: LayoutDashboard,
  个人档案: UserRound,
  求职与岗位: BriefcaseBusiness,
  学习与成长: GraduationCap,
  简历与面试: FileText,
  职业助手: Sparkles,
  设置与管理: SlidersHorizontal,
};

function readCollapsed() {
  // localStorage 被禁用时按“未收起”处理，保证隐私模式可正常浏览。
  return safeGetItem(NAV_STATE_KEY) === "1";
}

function subscribeNav(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributeFilter: ["data-nav"] });
  window.addEventListener("storage", listener);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", listener);
  };
}

export function setNavigationCollapsed(value: boolean) {
  safeSetItem(NAV_STATE_KEY, value ? "1" : "0");
  document.documentElement.dataset.nav = value ? "collapsed" : "expanded";
  if (value) {
    requestAnimationFrame(() => document.getElementById("nav-reveal")?.focus());
  }
}

export function useNavigationCollapsed() {
  return useSyncExternalStore(subscribeNav, readCollapsed, () => false);
}

export function useWorkspaceView() {
  const location = useSyncExternalStore(subscribeWorkspaceLocation, readWorkspaceLocation, () => SERVER_LOCATION);
  const url = new URL(location);
  return { ...workspaceRecord(url), pane: workspacePane(url), guided: url.searchParams.get("guide") === "1" };
}

function followPane(event: MouseEvent<HTMLAnchorElement>, id: WorkspacePane) {
  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (id === "agent" || id === "settings") return;
  event.preventDefault();
  openWorkspacePane(id);
}

export function WorkspaceTabs({ pane, canOperate, caseMode }: {
  pane: WorkspacePane; canOperate: boolean; caseMode: boolean;
}) {
  const reduced = useMotionReduced();
  const area = workspaceAreas.find((group) => group.entries.some((entry) => entry.id === pane));
  const items = area?.entries.filter((entry) => entry.id !== "quality" || canOperate)
    .filter((entry) => !caseMode || !["privacy", "quality", "settings"].includes(entry.id)) ?? [];
  if (items.length < 2) return null;
  return <nav className="product-tabs" aria-label={area?.label}>
    {items.map((item) => {
      const active = pane === item.id;
      return <a key={item.id} href={workspaceHref(item.id)}
        aria-current={active ? "page" : undefined} onClick={(event) => followPane(event, item.id)}
        className={cn(
          "transition-colors motion-reduce:transition-none",
          active ? "text-brand" : "text-muted hover:text-ink",
        )}>
        {item.label}
        {active && (
          reduced ? (
            <span aria-hidden="true" className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-brand" />
          ) : (
            <motion.span
              aria-hidden="true"
              layoutId="product-tab-indicator"
              className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-brand"
              transition={{ type: "spring", stiffness: 360, damping: 32, mass: 0.8 }}
            />
          )
        )}
      </a>;
    })}
  </nav>;
}

export function SiteSidebar() {
  const { pane } = useWorkspaceView();
  const user = useLocalWorkspaceUser();
  const demo = useDemoMode();
  const collapsed = useNavigationCollapsed();
  const shortcut = useCommandShortcut();
  const guideReceipts = useCaseGuide();
  const guideDone = caseGuide.filter(({ id }) => guideReceipts[id]?.status === "done").length;

  useEffect(() => {
    document.documentElement.dataset.nav = collapsed ? "collapsed" : "expanded";
  }, [collapsed]);
  // 小屏首次访问默认收起侧栏，避免固定 264px 导航挤压内容区（保留用户已存偏好）。
  useEffect(() => {
    if (window.innerWidth < 768 && safeGetItem(NAV_STATE_KEY) === null) {
      setNavigationCollapsed(true);
    }
  }, []);

  return <>
    <button type="button" id="nav-reveal" className={cn(
      "sidebar-reveal fixed left-4 top-4 z-[61] inline-flex h-10 items-center gap-2 rounded-full",
      "border border-line-strong bg-surface-2 px-3 text-[13px] font-semibold text-ink shadow-lg",
      "hover:border-brand-line hover:bg-brand-soft hover:text-brand-hover",
      collapsed ? "inline-flex" : "hidden",
    )} onClick={() => {
      setNavigationCollapsed(false);
      requestAnimationFrame(() => document.getElementById("nav-collapse")?.focus());
    }} aria-label="展开导航">
      <b className="grid size-6 place-items-center rounded-full bg-brand font-mono text-[12px] text-on-brand" aria-hidden="true">C</b>
      <span>展开导航</span>
    </button>
    <aside className={cn(
      "site-sidebar bg-surface",
      collapsed && "is-collapsed",
    )} inert={collapsed}
      aria-hidden={collapsed} aria-label="站点导航">
      <div className="sidebar-head">
        <a className="sidebar-brand group" href={siteHref("/")} title="CareerLens 首页">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-brand-line bg-brand-soft font-mono text-sm font-bold text-brand shadow-[inset_0_1px_0_rgba(255,106,61,.22)] transition-transform group-hover:scale-105" aria-hidden="true">C</span>
          <strong className="font-sans text-[16px] font-semibold tracking-[-.02em] text-ink">CareerLens</strong>
        </a>
        <button id="nav-collapse" type="button" className={cn(
          "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-line p-0",
          "bg-surface-2 text-muted transition-colors hover:border-brand-line hover:bg-brand-soft hover:text-brand-hover",
        )} onClick={() => setNavigationCollapsed(true)}
          aria-label="收起导航" title="收起导航">
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
      </div>
      <nav className="sidebar-nav" aria-label="职业工作区">
        {workspaceAreas.filter((area) => !demo || area.label !== "设置与管理")
          .map((area) => {
            const Icon = areaIcons[area.label] ?? LayoutDashboard;
            const active = area.entries.some((entry) => entry.id === pane);
            return <a key={area.label} className={cn(
              "sidebar-link group relative overflow-hidden rounded-xl px-3 py-2.5 text-[14px] font-medium",
              "transition-[color,background-color,box-shadow] duration-200 ease-[var(--ease)]",
              active
                ? "bg-brand-soft font-semibold text-brand-hover shadow-[inset_0_1px_0_rgba(255,106,61,.12)] before:absolute before:left-0 before:top-1/2 before:h-5 before:w-[3px] before:-translate-y-1/2 before:rounded-full before:bg-brand before:content-['']"
                : "text-ink-2 hover:bg-surface-2 hover:text-ink",
            )} href={workspaceHref(area.entries[0].id)}
              aria-current={active ? "page" : undefined}
              onClick={(event) => followPane(event, area.entries[0].id)}>
              <Icon className={cn("size-[17px] shrink-0", active ? "text-brand" : "text-faint group-hover:text-ink-2")} aria-hidden="true" />
              <span className="min-w-0 truncate">{area.label}</span>
            </a>;
          })}
        <a className={cn(
          "sidebar-link group rounded-xl px-3 py-2.5 text-[14px] font-medium text-ink-2",
          "transition-colors hover:bg-surface-2 hover:text-ink",
        )} href={siteHref("/learn")}>
          <GraduationCap className="size-[17px] shrink-0 text-faint group-hover:text-ink-2" aria-hidden="true" />
          <span className="min-w-0 truncate">开发学习中心</span>
        </a>
        {demo && <a className={cn(
          "sidebar-link group rounded-xl px-3 py-2.5 text-[14px] font-medium text-ink-2",
          "transition-colors hover:bg-surface-2 hover:text-ink",
        )} href={siteHref("/demo/guide")}>
          <Sparkles className="size-[17px] shrink-0 text-faint group-hover:text-ink-2" aria-hidden="true" />
          <span className="min-w-0 truncate">案例引导</span>
          <span className="ml-auto font-mono text-xs text-faint">{guideDone}/6</span>
        </a>}
      </nav>
      <div className="sidebar-foot">
        <button type="button" onClick={openCommandPalette}
          className={cn(
            "flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-line",
            "bg-surface-2 px-3 py-2 text-[13px] text-muted transition-colors",
            "hover:border-brand-line hover:text-ink",
          )} aria-label="打开命令面板">
          <span className="inline-flex items-center gap-2"><Keyboard className="size-4 text-faint" aria-hidden="true" />快速跳转</span>
          <Kbd>{shortcut}</Kbd>
        </button>
        <div className="sidebar-identity rounded-xl border border-line bg-surface-2/60 p-2.5">
          <span className="sidebar-avatar rounded-lg border border-brand-line bg-tag-bg font-mono text-[13px] font-bold text-tag-ink" aria-hidden="true">{demo ? "案" : "我"}</span>
          <span className="sidebar-identity-copy">
            <small className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.08em] text-muted">
              <span className={cn("size-1.5 rounded-full", demo ? "bg-warn" : "bg-success")} aria-hidden="true" />
              {demo ? "虚构练习空间" : "职业工作区"}
            </small>
            <b className="text-[13px] text-ink">{demo ? "林澈案例" : user}</b>
          </span>
        </div>
        {demo && <button type="button" className={cn(
          "sidebar-exit inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl",
          "border border-brand-line bg-brand-soft px-3 py-2 text-[13px] font-semibold text-brand-hover",
          "transition-colors hover:bg-brand/20",
        )}         onClick={() => exitDemoCase(pane === "agent" ? "profile" : pane)}><RotateCcw className="size-3.5" aria-hidden="true" />
          {publicDemoForced() ? "重置案例" : "退出案例实操"}
        </button>}
      </div>
    </aside>
  </>;
}
