import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { PageBackdrop, SoftGlow } from "@/components/marketing/backdrop";
import { EvidenceStatusBadge } from "@/components/marketing/evidence-badge";
import { CountUp } from "@/components/motion/count-up";
import { Reveal } from "@/components/motion/reveal";
import { SpotlightCard } from "@/components/motion/spotlight-card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { caseMatches, caseScore, demoStory } from "@/lib/demo-story";
import { sharedOpenGraph, siteUrl } from "@/lib/site-metadata";
import { caseGuide, caseGuideHref, siteHref } from "@/lib/workspace-routes";
import { cn } from "@/lib/ui/cn";

export const metadata: Metadata = { title: "林澈案例 · CareerLens", openGraph: { ...sharedOpenGraph, url: `${siteUrl}/demo-case/` } };

const openItems = caseMatches.filter(
  (item) => item.status === "unknown" || item.status === "gap",
);

export default function DemoPage() {
  return (
    <main className="relative">
      <section className="relative overflow-hidden">
        <PageBackdrop />
        <div className="relative mx-auto grid w-full max-w-[1200px] grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] items-center gap-14 px-6 pb-20 pt-20">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1.5 font-mono text-xs uppercase tracking-[0.14em] text-brand backdrop-blur">
              <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
              免安装 · 虚构资料
            </div>
            <h1 className="m-0 max-w-[640px] font-sans text-[clamp(42px,4.6vw,66px)] font-semibold leading-[1.1] tracking-[-0.02em] text-ink">
              跟林澈走一遍
              <br />
              完整案例
            </h1>
            <p className="m-0 mt-6 max-w-[560px] text-[16px] leading-[1.8] text-ink-2">
              {demoStory.summary} 你会核对一条项目证据、调整每周时间，并带走一份可下载的报告。
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={siteHref("/demo/guide")}
                className={cn(buttonVariants({ variant: "primary", size: "lg" }), "group")}
              >
                用虚构资料走一遍
                <ArrowRight
                  className="transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </a>
              <a href={siteHref("/demo/experiments")} className={buttonVariants({ variant: "secondary", size: "lg" })}>
                做四个互动实验
              </a>
              <a href={siteHref("/workspace?demo=1")} className={buttonVariants({ variant: "secondary", size: "lg" })}>
                自由探索
              </a>
            </div>
            <p className="m-0 mt-5 text-[13px] leading-relaxed text-muted">
              练习在当前窗口保存。无需登录、密钥或上传个人资料。
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted">
              <span>
                <strong className="font-mono text-sm font-semibold text-ink">{caseGuide.length}</strong>{" "}
                步案例引导
              </span>
              <span>
                <strong className="font-mono text-sm font-semibold text-ink">{caseMatches.length}</strong>{" "}
                项岗位要求对照
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-lime" aria-hidden="true" /> 可下载 Markdown 报告
              </span>
            </div>
          </div>

          <div className="relative" aria-label="林澈的虚构岗位分析">
            <SoftGlow className="-inset-6 size-auto" />
            <SpotlightCard className="relative z-10 p-7">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                  目标岗位
                </span>
                <Badge tone="paper">CASE 01</Badge>
              </div>
              <h2 className="m-0 mt-3 font-sans text-[22px] font-semibold tracking-[-0.01em] text-ink">
                {demoStory.role}
              </h2>
              <div className="hero-example-score mt-5 flex items-end gap-4">
                <CountUp
                  value={caseScore}
                  decimals={1}
                  suffix="%"
                  className="font-mono text-[56px] font-semibold leading-none tracking-[-0.04em] text-ink"
                />
                <span className="m-0 pb-1.5 text-[13px] leading-snug text-muted">
                  岗位要求的
                  <br />
                  证据支持度
                </span>
              </div>
              <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                <div className="h-full rounded-full bg-brand" style={{ width: `${caseScore}%` }} />
              </div>
              <ul className="m-0 mt-5 list-none p-0">
                {openItems.map((item) => (
                  <li
                    key={item.name}
                    className="flex items-center justify-between gap-3 border-t border-line py-3.5 first:border-t-0"
                  >
                    <span className="text-sm font-medium text-ink">{item.name}</span>
                    <EvidenceStatusBadge status={item.status} />
                  </li>
                ))}
              </ul>
              <details className="group mt-4 border-t border-line pt-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-brand transition-colors hover:text-brand-hover [&::-webkit-details-marker]:hidden">
                  查看完整岗位要求
                  <span className="transition-transform duration-200 group-open:rotate-90" aria-hidden="true">
                    →
                  </span>
                </summary>
                <p className="m-0 mt-3 text-sm leading-relaxed text-ink-2">{demoStory.jd}</p>
              </details>
            </SpotlightCard>
          </div>
        </div>
      </section>

      <section aria-label="案例练习内容" className="mx-auto w-full max-w-[1200px] px-6 pb-8 pt-6">
        <div className="mb-6 flex items-end justify-between gap-8">
          <div>
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
              INSIDE THE CASE
            </span>
            <h2 className="m-0 mt-3 font-sans text-[clamp(24px,2.6vw,34px)] font-semibold leading-tight tracking-[-0.02em] text-ink">
              六步走完：从证据到投递
            </h2>
          </div>
          <p className="m-0 hidden max-w-[340px] text-sm leading-relaxed text-muted lg:block">
            每一步都用同一份虚构资料，点任意一步直接进入对应工作区。
          </p>
        </div>
        <Reveal className="grid grid-cols-3 gap-3">
          {caseGuide.map((step, index) => (
            <a
              key={step.id}
              href={caseGuideHref(step.pane)}
              className="flex flex-col rounded-[18px] border border-line bg-surface p-5 transition-colors hover:border-brand/60 hover:bg-surface-2"
            >
              <span className="font-mono text-xs font-semibold text-brand">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="m-0 mt-3 font-sans text-[17px] font-semibold text-ink">{step.title}</h3>
              <p className="m-0 mt-2 flex-1 text-sm leading-relaxed text-muted">{step.task}</p>
              <span className="mt-4 text-xs text-brand">进入这一步 <span aria-hidden="true">→</span></span>
            </a>
          ))}
        </Reveal>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <a href={caseGuideHref("profile")} className={buttonVariants({ variant: "primary", size: "lg" })}>
            从第 1 步开始
            <ArrowRight className="size-4" aria-hidden="true" />
          </a>
          <a
            href={siteHref("/demo/guide")}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand transition-colors hover:text-brand-hover"
          >
            查看案例引导 <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
          <a
            href={siteHref("/workspace/jobs?demo=1")}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand transition-colors hover:text-brand-hover"
          >
            查看案例岗位 <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      </section>
    </main>
  );
}
