"use client";

import { useSyncExternalStore } from "react";
import { ArrowRight, Check, CircleDashed, Minus } from "lucide-react";
import { PageBackdrop } from "@/components/marketing/backdrop";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { useCaseGuide } from "@/lib/demo-guide";
import {
  caseGuide,
  caseGuideHref,
  readWorkspaceLocation,
  siteHref,
  subscribeWorkspaceLocation,
} from "@/lib/workspace-routes";
import { cn } from "@/lib/ui/cn";

export default function DemoGuide() {
  const location = useSyncExternalStore(
    subscribeWorkspaceLocation,
    readWorkspaceLocation,
    () => "http://localhost/demo/guide",
  );
  const complete = new URL(location).searchParams.get("complete") === "1";
  const receipts = useCaseGuide();
  const done = caseGuide.filter(({ id }) => receipts[id]?.status === "done").length;
  const skipped = caseGuide.filter(({ id }) => receipts[id]?.status === "skipped").length;
  const remaining = caseGuide.length - done - skipped;
  // 回访时若本窗口已有引导进度，优先给出“继续上次进度”入口，直达第一个未完成步骤。
  const nextStep = caseGuide.find(({ id }) => receipts[id]?.status === undefined);
  const hasProgress = !complete && (done > 0 || skipped > 0);

  return (
    <main className="relative overflow-hidden">
      <PageBackdrop className="bottom-auto h-[460px]" />
      <div className="relative mx-auto w-full max-w-[1040px] px-6 pb-8 pt-16">
        <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1.5 font-mono text-xs uppercase tracking-[0.14em] text-brand backdrop-blur">
          <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
          林澈 · 案例引导
        </div>
        <h1 className="m-0 mt-5 max-w-[760px] font-sans text-[clamp(36px,4.4vw,58px)] font-semibold leading-[1.12] tracking-[-0.02em] text-ink">
          {complete ? "回顾你的案例体验" : "从证据走到一次投递准备"}
        </h1>
        <p className="m-0 mt-5 max-w-[680px] text-[16px] leading-[1.8] text-ink-2">
          {complete
            ? done > 0
              ? "你可以继续查看刚保存的案例资料、用自己的材料开始，或跟着源码课程复现整个过程。"
              : "这个窗口还没有体验记录（进度只保存在当前浏览器窗口）。你可以按任意顺序体验六步，或先进入工作台自由探索。"
            : "点击任意一步直接进入对应的工作区，跟着同一份林澈案例走完证据、岗位、排期、报告与投递；随时可以回到这里查看进度。"}
        </p>

        {complete && (
          <div className="mt-7 rounded-[18px] border border-line bg-surface p-5 shadow-[inset_0_1px_0_var(--inset-hairline)]">
            <div className="flex items-center justify-between gap-4 text-xs text-muted">
              <span>案例进度</span>
              <span className="font-mono tracking-[0.08em]">
                {done} / {caseGuide.length}
              </span>
            </div>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
              <div
                className="h-full rounded-full bg-brand transition-[width] duration-500 ease-[var(--ease)]"
                style={{ width: `${(done / caseGuide.length) * 100}%` }}
              />
            </div>
            <p role="status" className="m-0 mt-3 text-sm text-ink-2">
              已体验 {done} / {caseGuide.length} · 已跳过 {skipped} · 未体验 {remaining}
            </p>
          </div>
        )}

        <ol className="m-0 mt-10 grid list-none gap-3 p-0">
          {caseGuide.map((step, index) => {
            const status = receipts[step.id]?.status;
            const statusLabel =
              status === "done" ? "已体验" : status === "skipped" ? "已跳过" : "未体验";
            return (
              <li key={step.id}>
                <a
                  href={caseGuideHref(step.pane)}
                  className="flex items-start gap-4 rounded-[18px] border border-line bg-surface p-5 shadow-[inset_0_1px_0_var(--inset-hairline)] transition-colors hover:border-brand/60 hover:bg-surface-2"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-paper font-mono text-[12px] font-semibold text-paper-ink">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="m-0 font-sans text-[17px] font-semibold tracking-[-0.01em] text-ink">
                        {step.title}
                      </h2>
                      <Badge
                        tone={status === "done" ? "strong" : status === "skipped" ? "neutral" : "unknown"}
                      >
                        {status === "done" ? (
                          <Check className="size-3" aria-hidden="true" />
                        ) : status === "skipped" ? (
                          <Minus className="size-3" aria-hidden="true" />
                        ) : (
                          <CircleDashed className="size-3" aria-hidden="true" />
                        )}
                        {statusLabel}
                      </Badge>
                    </div>
                    <p className="m-0 mt-1.5 text-sm leading-relaxed text-muted">{step.task}</p>
                    <p className="m-0 mt-2 text-xs text-brand">进入这一步 <span aria-hidden="true">→</span></p>
                  </div>
                </a>
              </li>
            );
          })}
        </ol>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <a
            href={
              hasProgress
                ? nextStep
                  ? caseGuideHref(nextStep.pane)
                  : siteHref("/workspace?demo=1")
                : siteHref(complete ? "/workspace?demo=1" : "/workspace/profile?demo=1&guide=1")
            }
            className={cn(buttonVariants({ variant: "primary", size: "lg" }), "group")}
          >
            {complete
              ? "继续探索案例"
              : hasProgress
                ? `继续上次进度（还剩 ${remaining} 步）`
                : "开始案例引导"}
            <ArrowRight
              className="transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </a>
          {hasProgress && (
            <a
              href={siteHref("/workspace/profile?demo=1&guide=1")}
              className={buttonVariants({ variant: "secondary", size: "lg" })}
            >
              从头开始
            </a>
          )}
          <a
            href={siteHref(complete ? "/learn" : "/workspace?demo=1")}
            className={buttonVariants({ variant: "secondary", size: "lg" })}
          >
            {complete ? "进入开发学习中心" : "自由探索"}
          </a>
          <a
            href={siteHref("/demo/experiments")}
            className={buttonVariants({ variant: "secondary", size: "lg" })}
          >
            做四个互动实验
          </a>
          {complete && (
            <a
              href={siteHref("/start")}
              className="inline-flex items-center gap-1 text-sm font-medium text-brand transition-colors hover:text-brand-hover"
            >
              用自己的资料开始 <span aria-hidden="true">→</span>
            </a>
          )}
        </div>
      </div>
    </main>
  );
}
