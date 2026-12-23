"use client";

import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { plainPath, siteHref } from "@/lib/workspace-routes";
import { cn } from "@/lib/ui/cn";

const NAV_LINKS = [
  { href: "/demo", label: "案例体验", prefix: true },
  { href: "/learn", label: "开发学习", prefix: false },
  { href: "/architecture", label: "系统设计", prefix: false },
  { href: "/start", label: "本地使用", prefix: false },
] as const;

export function MarketingHeader() {
  const rawPath = usePathname();
  const path = plainPath(rawPath || "/");

  return (
    <header className="sticky top-0 z-50 px-6 pt-4">
      <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between gap-4 rounded-full border border-line bg-[rgba(11,10,8,0.78)] px-3 shadow-[0_12px_32px_rgba(0,0,0,0.35)] backdrop-blur-xl">
        <a
          href={siteHref("/")}
          className="flex items-center gap-2.5 rounded-full px-1.5 py-1"
          aria-label="CareerLens 首页"
        >
          <span className="relative grid size-8 place-items-center rounded-[10px] bg-gradient-to-br from-brand to-[#c9431c] text-[15px] font-bold text-on-brand shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
            C
            <span className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-lime ring-2 ring-bg" />
          </span>
          <strong className="font-sans text-[15px] font-semibold tracking-[-0.01em] text-ink">
            CareerLens
          </strong>
        </a>

        <nav aria-label="网站导航" className="flex items-center gap-1">
          {NAV_LINKS.map((link) => {
            const active = link.prefix
              ? path === link.href || path.startsWith(`${link.href}/`)
              : path === link.href;
            return (
              <a
                key={link.href}
                href={siteHref(link.href)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors duration-200 ease-[var(--ease)]",
                  active ? "bg-brand-soft text-ink" : "text-muted hover:bg-surface-2 hover:text-ink",
                )}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <a
            href="https://github.com/wenmo-yu/careerlens"
            target="_blank"
            rel="noreferrer"
            className="rounded-full px-3 py-2 text-[13px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            GitHub <span aria-hidden="true">↗</span>
          </a>
          <a
            href={siteHref("/workspace")}
            className={buttonVariants({ variant: "primary", size: "sm" })}
          >
            进入工作台
            <ArrowRight aria-hidden="true" />
          </a>
        </div>
      </div>
    </header>
  );
}
