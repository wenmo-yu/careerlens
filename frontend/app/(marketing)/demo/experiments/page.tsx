import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { DemoExperiments } from "@/components/demo-experiments";
import { PageBackdrop } from "@/components/marketing/backdrop";
import { buttonVariants } from "@/components/ui/button";
import { sharedOpenGraph, siteUrl } from "@/lib/site-metadata";
import { siteHref } from "@/lib/workspace-routes";
import { cn } from "@/lib/ui/cn";

export const metadata: Metadata = {
  title: "四关互动实验 · CareerLens",
  description: "用虚构案例做证据判断、动态计分、开发者视角与 Agent 执行回放。",
  openGraph: { ...sharedOpenGraph, url: `${siteUrl}/demo-case/demo/experiments/` },
};

export default function DemoExperimentsPage() {
  return (
    <main className="relative">
      <div className="relative overflow-hidden">
        <PageBackdrop className="bottom-auto h-[440px]" />
        <section className="relative mx-auto w-full max-w-[1200px] px-6 pb-6 pt-16">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1.5 font-mono text-xs uppercase tracking-[0.14em] text-brand backdrop-blur">
            <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
            林澈 · 互动实验
          </div>
          <h1 className="m-0 mt-5 max-w-[760px] font-sans text-[clamp(38px,4.6vw,62px)] font-semibold leading-[1.1] tracking-[-0.02em] text-ink">
            四个可以做决策的小实验
          </h1>
          <p className="m-0 mt-5 max-w-[680px] text-[16px] leading-[1.8] text-ink-2">
            不用安装、不用登录、不调用模型。所有数字按当前案例公式实算；Agent 回放是预录事件，明确标注为模拟执行。
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href={siteHref("/demo/guide")}
              className={cn(buttonVariants({ variant: "primary", size: "lg" }), "group")}
            >
              走完整案例引导
              <ArrowRight
                className="transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </a>
            <a href={siteHref("/demo")} className={buttonVariants({ variant: "secondary", size: "lg" })}>
              返回案例首页
            </a>
          </div>
        </section>
      </div>

      <section className="mx-auto w-full max-w-[1200px] px-6 pb-10 pt-8" aria-label="互动实验">
        <DemoExperiments />
      </section>
    </main>
  );
}
