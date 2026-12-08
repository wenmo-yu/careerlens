import { siteHref } from "@/lib/workspace-routes";
type Page = "home" | "demo" | "architecture" | "start" | "workspace" | "agent" | "settings";

const crumbs: Record<Page, string> = {
  home: "首页",
  demo: "虚构案例",
  architecture: "系统设计",
  start: "快速开始",
  workspace: "工作台",
  agent: "职业 Agent",
  settings: "设置",
};

/**
 * Slim contextual bar. Navigation lives in the collapsible left rail, so the
 * header must never repeat the brand or a second set of links.
 */
export function SiteHeader({ active }: { active: Page }) {
  const inProduct = active === "workspace" || active === "agent" || active === "settings";
  return (
    <header className="site-header">
      <span className="site-crumb">CareerLens <b>/ {crumbs[active]}</b></span>
      <span className="site-header-hint">
        {inProduct ? "本机数据 · 示例内容均为虚构" : "证据驱动的职业判断工作台"}
      </span>
      {!inProduct && (
        <a className="site-nav-action" href={siteHref("/workspace")}>
          进入工作台 <span>↗</span>
        </a>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div><strong>CareerLens<span>·</span></strong><p>把经历转为证据，把证据转为更清晰的职业判断。</p></div>
      <div className="site-footer-links">
        <a href={siteHref("/demo")}>案例体验</a>
        <a href={siteHref("/architecture")}>系统设计</a>
        <a href={siteHref("/start")}>快速开始</a>
        <a href="https://github.com/wenmo-yu/careerlens" target="_blank" rel="noreferrer">GitHub ↗</a>
      </div>
      <span className="site-footer-bottom">© 2026 CareerLens · 开源项目 · 示例内容均为虚构</span>
    </footer>
  );
}
