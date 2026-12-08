"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { exitDemoCase, useDemoMode, useLocalWorkspaceUser } from "@/lib/local-workspace";
import { publicDemoForced } from "@/lib/demo-case";

type NavItem = { href: string; label: string; tag: string; external?: boolean };

const workspaceNav: NavItem[] = [
  { href: "/workspace#profile", label: "导入与画像", tag: "01" },
  { href: "/workspace#matching", label: "岗位匹配", tag: "02" },
  { href: "/workspace#dossier", label: "档案与产出", tag: "03" },
  { href: "/workspace#report", label: "职业报告", tag: "04" },
  { href: "/workspace#copilot", label: "Copilot 问答", tag: "05" },
  { href: "/workspace#assessment", label: "自我探索", tag: "06" },
  { href: "/workspace#tracking", label: "成长与投递", tag: "10" },
  { href: "/workspace#runs", label: "后台任务", tag: "07" },
  { href: "/workspace#quality", label: "质量评测", tag: "08" },
  { href: "/workspace#privacy", label: "数据控制", tag: "09" },
];

const productNav: NavItem[] = [
  { href: "/", label: "首页", tag: "⌂" },
  { href: "/agent", label: "持久 Agent", tag: "◎" },
  { href: "/settings", label: "桌面设置", tag: "⚙" },
];

const resourceNav: NavItem[] = [
  { href: "/architecture", label: "系统设计", tag: "▤" },
  { href: "/start", label: "启动说明", tag: "›" },
  { href: "https://github.com/wenmo-yu/careerlens/tree/main/docs", label: "技术文档", tag: "↗", external: true },
  { href: "https://wenmo-yu.github.io/careerlens/", label: "在线教程", tag: "↗", external: true },
];

const NAV_STATE_KEY = "careerlens-nav-collapsed";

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
  window.localStorage.setItem(NAV_STATE_KEY, value ? "1" : "0");
  document.documentElement.dataset.nav = value ? "collapsed" : "expanded";
}

export function useNavigationCollapsed() {
  return useSyncExternalStore(subscribeNav, readCollapsed, () => false);
}

function normalizePath(path: string) {
  const clean = path.replace(/\/+$/, "");
  return clean || "/";
}

function isActive(pathname: string, hash: string, item: NavItem) {
  if (item.external) return false;
  const [withQuery, anchor] = item.href.split("#");
  const [rawPath, query] = withQuery.split("?");
  const path = normalizePath(rawPath);
  const current = normalizePath(pathname);
  if (path !== current) return false;
  // 带查询的入口（案例实操）仅在 URL 查询一致时高亮，避免与工作台分区重复高亮。
  if (query && typeof window !== "undefined" && window.location.search.replace(/^\?/, "") !== query) return false;
  if (!anchor) return !hash;
  if (current !== "/workspace") return false;
  return hash === `#${anchor}` || (!hash && anchor === "profile");
}

function NavGroup({ label, items, pathname, hash, collapsed }: {
  label: string;
  items: NavItem[];
  pathname: string;
  hash: string;
  collapsed: boolean;
}) {
  return (
    <div className="sidebar-group">
      <span className="sidebar-label" data-label={label}>{label}</span>
      {items.map((item) => {
        const active = isActive(pathname, hash, item);
        const href = normalizePath(pathname) === "/workspace" && item.href.startsWith("/workspace#")
          ? item.href.slice("/workspace".length) : item.href;
        const className = `sidebar-link${active ? " is-active" : ""}`;
        const content = <>
          <span className="sidebar-tag" aria-hidden="true">{item.tag}</span>
          <span className="sidebar-link-label">{item.label}</span>
          {item.external && !collapsed && <span className="sidebar-ext">↗</span>}
        </>;
        return item.external ? (
          <a key={item.href} href={item.href} className={className} target="_blank"
            rel="noreferrer" title={collapsed ? item.label : undefined}>
            {content}
          </a>
        ) : (
          <a key={item.href} href={href} className={className}
            aria-current={active ? "page" : undefined}
            title={collapsed ? item.label : undefined}>
            {content}
          </a>
        );
      })}
    </div>
  );
}

export function SiteSidebar() {
  const pathname = usePathname() || "/";
  const user = useLocalWorkspaceUser();
  const demo = useDemoMode();
  const collapsed = useNavigationCollapsed();
  const [hash, setHash] = useState("");

  useEffect(() => {
    document.documentElement.dataset.motion = window.localStorage.getItem("careerlens-motion") === "reduced"
      ? "reduced" : "normal";
    const syncHash = () => setHash(window.location.hash);
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.nav = collapsed ? "collapsed" : "expanded";
  }, [collapsed]);

  function exitDemo() {
    const hash = normalizePath(pathname) === "/workspace" ? window.location.hash : "";
    const pane = hash && workspaceNav.some(({ href }) => href.endsWith(hash)) ? hash.slice(1) : "profile";
    exitDemoCase(pane);
  }

  return (
    <>
    <button type="button" className="sidebar-reveal" onClick={() => setNavigationCollapsed(false)}
      aria-label="展开导航" title="展开导航">
      <b aria-hidden="true">C</b><span>展开导航</span>
    </button>
    <aside className={`site-sidebar${collapsed ? " is-collapsed" : ""}`} inert={collapsed} aria-hidden={collapsed} aria-label="站点导航">
      <div className="sidebar-head">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Static desktop navigation has no RSC server. */}
        <a className="sidebar-brand" href="/" aria-label="CareerLens 首页">
          <span className="site-brand-mark">C<span>·</span></span>
          <span className="site-brand-word">CareerLens<small>EVIDENCE → DECISION</small></span>
        </a>
        <button type="button" className="sidebar-toggle" onClick={() => setNavigationCollapsed(true)}
          aria-label="收起导航" title="收起导航">
          <span aria-hidden="true">‹</span><span className="sidebar-toggle-text">收起</span>
        </button>
      </div>

      <nav className="sidebar-nav">
        <NavGroup label="工作台" items={workspaceNav} pathname={pathname} hash={hash} collapsed={collapsed} />
        <NavGroup label="产品" items={publicDemoForced()
          ? productNav.filter((item) => item.href !== "/settings") : productNav}
          pathname={pathname} hash={hash} collapsed={collapsed} />
        <NavGroup label="文档与资源" items={resourceNav} pathname={pathname} hash={hash} collapsed={collapsed} />
      </nav>

      <div className="sidebar-foot">
        <div className="sidebar-identity" title={`${demo ? "案例沙箱" : "本地访客"} · ${user}`}>
          <span className="sidebar-avatar" aria-hidden="true">{demo ? "案" : user.slice(0, 1).toUpperCase()}</span>
          {!collapsed && <span className="sidebar-identity-copy">
            <small>{demo ? "临时案例沙箱" : "本地访客"}</small>
            <b>{user}</b>
          </span>}
        </div>
        {demo && <button type="button" className="sidebar-exit"
          onClick={() => void exitDemo()}
          title={publicDemoForced() ? "清空练习数据并回到案例首页" : "退出案例实操并清理临时数据"}>
          {publicDemoForced() ? "重置案例" : "退出案例实操"}
        </button>}
      </div>
    </aside>
    </>
  );
}
