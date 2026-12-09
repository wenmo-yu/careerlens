"use client";

import { useEffect, useSyncExternalStore, type MouseEvent } from "react";
import { exitDemoCase, useDemoMode, useLocalWorkspaceUser } from "@/lib/local-workspace";
import { publicDemoForced } from "@/lib/demo-case";
import {
  openWorkspacePane, readWorkspaceLocation, siteHref, subscribeWorkspaceLocation,
  workspaceAreas, workspaceHref, workspacePane, workspaceRecord, type WorkspacePane,
} from "@/lib/workspace-routes";

const NAV_STATE_KEY = "careerlens-nav-collapsed";
const SERVER_LOCATION = "http://localhost/workspace";

function readCollapsed() {
  return window.localStorage.getItem(NAV_STATE_KEY) === "1";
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
  if (value) document.getElementById("nav-reveal")?.focus();
  window.localStorage.setItem(NAV_STATE_KEY, value ? "1" : "0");
  document.documentElement.dataset.nav = value ? "collapsed" : "expanded";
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
  const area = workspaceAreas.find((group) => group.entries.some((entry) => entry.id === pane));
  const items = area?.entries.filter((entry) => entry.id !== "quality" || canOperate)
    .filter((entry) => !caseMode || !["privacy", "quality", "settings"].includes(entry.id)) ?? [];
  if (items.length < 2) return null;
  return <nav className="product-tabs" aria-label={area?.label}>
    {items.map((item) => <a key={item.id} href={workspaceHref(item.id)}
      aria-current={pane === item.id ? "page" : undefined} onClick={(event) => followPane(event, item.id)}>
      {item.label}
    </a>)}
  </nav>;
}

export function SiteSidebar() {
  const { pane } = useWorkspaceView();
  const user = useLocalWorkspaceUser();
  const demo = useDemoMode();
  const collapsed = useNavigationCollapsed();

  useEffect(() => {
    document.documentElement.dataset.motion = window.localStorage.getItem("careerlens-motion") === "reduced"
      ? "reduced" : "normal";
  }, []);

  useEffect(() => {
    document.documentElement.dataset.nav = collapsed ? "collapsed" : "expanded";
  }, [collapsed]);

  return <>
    <button type="button" id="nav-reveal" className="sidebar-reveal" onClick={() => {
      setNavigationCollapsed(false);
      requestAnimationFrame(() => document.getElementById("nav-collapse")?.focus());
    }} aria-label="展开导航">
      <b aria-hidden="true">C</b><span>展开导航</span>
    </button>
    <aside className={`site-sidebar${collapsed ? " is-collapsed" : ""}`} inert={collapsed}
      aria-hidden={collapsed} aria-label="站点导航">
      <div className="sidebar-head">
        <a className="sidebar-brand" href={siteHref("/")} title="CareerLens 首页">
          <span className="site-brand-mark" aria-hidden="true">C</span><strong>CareerLens</strong>
        </a>
        <button id="nav-collapse" type="button" className="sidebar-toggle" onClick={() => setNavigationCollapsed(true)}
          aria-label="收起导航" title="收起导航">‹</button>
      </div>
      <nav className="sidebar-nav" aria-label="职业工作区">
        {workspaceAreas.filter((area) => !demo || area.label !== "设置与管理")
          .map((area) => <a key={area.label} className="sidebar-link" href={workspaceHref(area.entries[0].id)}
            aria-current={area.entries.some((entry) => entry.id === pane) ? "page" : undefined}
            onClick={(event) => followPane(event, area.entries[0].id)}>{area.label}</a>)}
        <a className="sidebar-link" href={siteHref("/learn")}>开发学习中心</a>
      </nav>
      <div className="sidebar-foot">
        <div className="sidebar-identity">
          <span className="sidebar-avatar" aria-hidden="true">{demo ? "案" : "我"}</span>
          <span className="sidebar-identity-copy"><small>{demo ? "虚构练习空间" : "职业工作区"}</small><b>{demo ? "林澈 · 虚构案例" : user}</b></span>
        </div>
        {demo && <button type="button" className="sidebar-exit" onClick={() => {
          if (!publicDemoForced() || window.confirm("清除本窗口的案例进度并返回案例介绍？")) {
            exitDemoCase(pane === "agent" ? "profile" : pane);
          }
        }}>{publicDemoForced() ? "重置案例" : "退出案例实操"}</button>}
      </div>
    </aside>
  </>;
}
