import { ArrowUpRight, Code2, Lock } from "lucide-react";
import { siteHref } from "@/lib/workspace-routes";

const productLinks = [
  { href: "/demo", label: "案例体验" },
  { href: "/learn", label: "开发学习" },
  { href: "/architecture", label: "系统设计" },
  { href: "/start", label: "本地使用" },
] as const;

export function MarketingFooter() {
  return (
    <footer className="relative mt-24 border-t border-line">
      <div className="mx-auto grid w-full max-w-[1200px] grid-cols-[1.5fr_0.8fr_0.8fr] gap-12 px-6 py-14">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-[10px] bg-gradient-to-br from-brand to-[#c9431c] text-[15px] font-bold text-on-brand shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
              C
            </span>
            <strong className="font-sans text-[16px] font-semibold text-ink">CareerLens</strong>
          </div>
          <p className="m-0 mt-4 max-w-[360px] text-sm leading-relaxed text-muted">
            把经历转为证据，把证据转为更清晰的职业判断。开源、本地优先，示例内容均为虚构。
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-faint">
            <span className="inline-flex items-center gap-1.5">
              <Code2 className="size-3.5" aria-hidden="true" /> MIT 开源
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Lock className="size-3.5" aria-hidden="true" /> 本地优先
            </span>
          </div>
        </div>

        <div>
          <p className="m-0 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">产品</p>
          <ul className="m-0 mt-4 grid list-none gap-2.5 p-0 text-sm">
            {productLinks.map((link) => (
              <li key={link.href}>
                <a
                  href={siteHref(link.href)}
                  className="text-ink-2 transition-colors hover:text-brand"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="m-0 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">开源</p>
          <ul className="m-0 mt-4 grid list-none gap-2.5 p-0 text-sm">
            <li>
              <a
                href="https://github.com/wenmo-yu/careerlens"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-ink-2 transition-colors hover:text-brand"
              >
                GitHub 仓库 <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            </li>
            <li>
              <a
                href="https://wenmo-yu.github.io/careerlens/#/tutorials/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-ink-2 transition-colors hover:text-brand"
              >
                在线教程站 <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            </li>
            <li>
              <a href={siteHref("/workspace")} className="text-ink-2 transition-colors hover:text-brand">
                打开工作台
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-[1200px] items-center justify-between gap-4 px-6 py-5 text-xs text-faint">
          <span>© 2026 CareerLens · 开源项目 · MIT</span>
          <span>免安装案例使用虚构资料，仅用于演示与教学。</span>
        </div>
      </div>
    </footer>
  );
}
