import { siteHref } from "@/lib/workspace-routes";

/** Compact Warm Obsidian footer for the product shell (Agent / Settings). */
export function SiteFooter() {
  return (
    <footer className="mx-auto mt-10 flex w-[min(100%,var(--shell))] flex-wrap items-center justify-between gap-4 border-t border-line px-8 py-6 text-[12px] text-faint">
      <div className="flex items-center gap-2.5">
        <span
          className="grid size-6 place-items-center rounded-md border border-brand-line bg-brand-soft font-mono text-[11px] font-bold text-brand"
          aria-hidden="true"
        >
          C
        </span>
        <strong className="font-sans text-[13px] font-semibold text-ink-2">CareerLens</strong>
        <span className="hidden lg:inline">证据驱动的职业判断工作台</span>
      </div>
      <nav className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="页脚导航">
        <a href={siteHref("/demo")} className="transition-colors hover:text-brand">案例体验</a>
        <a href={siteHref("/architecture")} className="transition-colors hover:text-brand">系统设计</a>
        <a href={siteHref("/start")} className="transition-colors hover:text-brand">快速开始</a>
        <a
          href="https://github.com/wenmo-yu/careerlens"
          target="_blank"
          rel="noreferrer"
          className="transition-colors hover:text-brand"
        >
          GitHub ↗
        </a>
      </nav>
      <span className="font-mono text-[10px] tracking-[0.08em]">
        © 2026 CareerLens · 开源项目 · 示例内容均为虚构
      </span>
    </footer>
  );
}
