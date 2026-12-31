import type { Metadata } from "next";
import React from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  FileText,
  Lock,
  MessageSquare,
  Quote,
  ShieldCheck,
  Workflow,
} from "lucide-react";
import { ArchitectureLayers } from "@/components/marketing/architecture-layers";
import { PageBackdrop, PaperGrain, SoftGlow } from "@/components/marketing/backdrop";
import { Reveal } from "@/components/motion/reveal";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { siteHref } from "@/lib/workspace-routes";
import { cn } from "@/lib/ui/cn";

export const metadata: Metadata = {
  title: "系统设计 · CareerLens",
  description: "了解 CareerLens 的证据生命周期、LangGraph 条件路由、混合检索与权限边界。",
};

const graphNodes = [
  {
    index: "01",
    tag: "UNDERSTAND_INTENT",
    title: "理解问题意图",
    detail: "识别证据解释、技能缺口、职业方向与画像修正。",
  },
  {
    index: "02",
    tag: "RETRIEVE_EVIDENCE",
    title: "限定用户检索",
    detail: "普通问答检索 Evidence；岗位缺口读取已保存的分析。",
  },
  {
    index: "03",
    tag: "ROUTED ANSWER",
    title: "按依据组织回答",
    detail: "证据问答、岗位缺口和人工确认提示分别处理。",
  },
] as const;

const boundaries = [
  {
    tag: "01 / OWNERSHIP",
    title: "按用户隔离",
    icon: Lock,
    detail: (
      <>
        检索按 <code className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[12px] text-ink-2">user_id</code>{" "}
        过滤，HTTP/MCP 令牌限制资源归属与 Scope。
      </>
    ),
  },
  {
    tag: "02 / CORRECTION",
    title: "人工确认变更",
    icon: ShieldCheck,
    detail: "长期画像修正先生成草案，再由用户批准写入。",
  },
  {
    tag: "03 / PORTABILITY",
    title: "导出与删除",
    icon: FileText,
    detail: "提供账号数据导出、单条 Evidence 删除、账号清理和审计记录。",
  },
  {
    tag: "04 / EVIDENCE",
    title: "证据可追溯",
    icon: Quote,
    detail: "默认 Demo 模式无需密钥即可复现；每条结论都能回查到原始证据与来源。",
  },
] as const;

export default function ArchitecturePage() {
  return (
    <main className="relative">
      <section className="relative overflow-hidden">
        <PageBackdrop />
        <div className="relative mx-auto grid w-full max-w-[1200px] grid-cols-1 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] items-center gap-14 px-6 pb-20 pt-20">
          <div>
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
              SYSTEM DESIGN / BUILT TO BE INSPECTED
            </span>
            <h1 className="m-0 mt-5 font-sans text-[clamp(42px,4.8vw,70px)] font-semibold leading-[1.1] tracking-[-0.02em] text-ink">
              一个清晰的系统，
              <br />
              胜过一个黑箱。
            </h1>
            <p className="m-0 mt-6 max-w-[560px] text-[16px] leading-[1.8] text-ink-2">
              CareerLens 把“个人证据”作为整个应用的基座。页面、服务、检索与模型可以各司其职，结论始终能回到原始资料。
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href="https://github.com/wenmo-yu/careerlens/tree/main/docs"
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: "primary", size: "lg" })}
              >
                阅读技术文档
                <ArrowUpRight aria-hidden="true" />
              </a>
              <a href={siteHref("/demo")} className={buttonVariants({ variant: "secondary", size: "lg" })}>
                从案例理解系统 <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>

          <div className="relative">
            <SoftGlow className="-inset-6 size-auto" />
            <div className="relative overflow-hidden rounded-[24px] border border-line-strong bg-surface p-8 shadow-[inset_0_1px_0_rgba(242,236,223,0.06),0_24px_64px_rgba(0,0,0,0.35)]">
              <PaperGrain />
              <div className="relative">
                <div className="flex items-center justify-between gap-3">
                  <Badge tone="paper">DESIGN PRINCIPLE</Badge>
                  <Quote className="size-4 text-faint" aria-hidden="true" />
                </div>
                <p className="m-0 mt-8 font-serif text-[clamp(34px,3.6vw,52px)] font-semibold leading-[1.16] tracking-[-0.01em] text-ink">
                  Evidence
                  <br />
                  before
                  <br />
                  <span className="text-brand">Inference.</span>
                </p>
                <p className="m-0 mt-8 border-t border-line pt-4 font-mono text-xs uppercase tracking-[0.14em] text-muted">
                  个人数据 → 证据 → 决策
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 01 — four layers */}
      <section className="mx-auto w-full max-w-[1200px] px-6 py-14">
        <Reveal className="mb-8 flex items-end justify-between gap-8">
          <div>
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
              THE STACK / 01
            </span>
            <h2 className="m-0 mt-3 font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
              四层结构，
              <br />
              职责分明。
            </h2>
          </div>
          <p className="m-0 max-w-[300px] pb-1 text-sm leading-relaxed text-muted">
            从浏览器到数据库，每一层都有明确边界。
          </p>
        </Reveal>
        <Reveal>
          <ArchitectureLayers />
        </Reveal>
      </section>

      {/* 02 — evidence lifecycle */}
      <section className="relative border-y border-line bg-bg-subtle/50 py-14">
        <div className="mx-auto w-full max-w-[1200px] px-6">
          <Reveal className="mb-8 flex items-end justify-between gap-8">
            <div>
              <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
                EVIDENCE LIFECYCLE / 02
              </span>
              <h2 className="m-0 mt-3 font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
                同一条证据链，
                <br />
                支撑不同输出。
              </h2>
            </div>
            <p className="m-0 max-w-[320px] pb-1 text-sm leading-relaxed text-muted">
              岗位分析和对话共享 Evidence，但走的是不同处理路径。
            </p>
          </Reveal>

          <Reveal className="rounded-[24px] border border-line bg-surface p-7 shadow-[inset_0_1px_0_rgba(242,236,223,0.05)]">
            <div className="grid gap-4">
              <div className="flex items-start gap-4 rounded-[16px] border border-line bg-surface-2 p-5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-bg text-brand">
                  <FileText className="size-[18px]" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                    USER-AUTHORIZED INPUT
                  </span>
                  <strong className="mt-1 block font-sans text-[18px] font-semibold text-ink">
                    简历 · 自述 · 授权导出
                  </strong>
                  <p className="m-0 mt-1.5 text-sm leading-relaxed text-muted">
                    解析与分块后写入 Evidence，保留用户、来源和时间等信息。
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-center gap-2 text-faint" aria-hidden="true">
                <ArrowDown className="size-4" />
                <span className="font-mono text-xs uppercase tracking-[0.14em]">两条处理路径</span>
                <ArrowDown className="size-4" />
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <article className="rounded-[16px] border border-line bg-surface-2 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs uppercase tracking-[0.14em] text-brand">
                      PATH A / DECISION
                    </span>
                    <Workflow className="size-4 text-faint" aria-hidden="true" />
                  </div>
                  <h3 className="m-0 mt-3 font-sans text-[17px] font-semibold text-ink">
                    Evidence → Profile → JD
                  </h3>
                  <p className="m-0 mt-2 text-sm leading-relaxed text-ink-2">
                    画像条目携带 Evidence ID。岗位服务提取要求后与画像逐项对照，输出匹配与缺口。
                  </p>
                  <b className="mt-4 block font-mono text-xs font-medium tracking-[0.06em] text-brand">
                    规则对照 · 非逐项向量检索
                  </b>
                </article>
                <article className="rounded-[16px] border border-line bg-surface-2 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs uppercase tracking-[0.14em] text-brand">
                      PATH B / COPILOT
                    </span>
                    <MessageSquare className="size-4 text-faint" aria-hidden="true" />
                  </div>
                  <h3 className="m-0 mt-3 font-sans text-[17px] font-semibold text-ink">
                    Question → Retrieval → Answer
                  </h3>
                  <p className="m-0 mt-2 text-sm leading-relaxed text-ink-2">
                    对话按用户范围检索原始 Evidence，再约束回答只能引用检索结果中的 ID。
                  </p>
                  <b className="mt-4 block font-mono text-xs font-medium tracking-[0.06em] text-brand">
                    Dense + Sparse · RRF · Rerank
                  </b>
                </article>
              </div>

              <div className="flex items-center justify-center text-faint" aria-hidden="true">
                <ArrowDown className="size-4" />
              </div>

              <div className="flex items-center gap-4 rounded-[16px] border border-brand-line bg-brand-soft p-5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-brand-line bg-bg text-brand">
                  <Badge tone="paper">OUT</Badge>
                </span>
                <div className="min-w-0">
                  <span className="font-mono text-xs uppercase tracking-[0.14em] text-brand">
                    TRACEABLE OUTPUT
                  </span>
                  <strong className="mt-1 block font-sans text-[18px] font-semibold text-ink">
                    版本化职业报告 + 可追问的回答
                  </strong>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 03 — Agent graph */}
      <section className="mx-auto w-full max-w-[1200px] px-6 py-14">
        <Reveal className="mb-8 flex items-end justify-between gap-8">
          <div>
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
              CAREER COPILOT / 03
            </span>
            <h2 className="m-0 mt-3 font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
              Agent 工作流，
              <br />
              有边界也有回退。
            </h2>
          </div>
          <p className="m-0 max-w-[320px] pb-1 text-sm leading-relaxed text-muted">
            意图识别后走有限条件分支，不是多个自主 Agent。
          </p>
        </Reveal>

        <Reveal className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
          {graphNodes.map((node, index) => (
            <React.Fragment key={node.index}>
              {index > 0 && (
                <div className="flex items-center justify-center" aria-hidden="true">
                  <ArrowRight className="size-4 text-brand" />
                </div>
              )}
              <div className="rounded-[18px] border border-line bg-surface p-6 shadow-[inset_0_1px_0_rgba(242,236,223,0.05)]">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-mono text-xs tracking-[0.14em] text-brand">{node.index}</span>
                  <span className="font-mono text-xs uppercase tracking-[0.12em] text-muted">
                    {node.tag}
                  </span>
                </div>
                <h3 className="m-0 mt-6 font-sans text-[18px] font-semibold text-ink">{node.title}</h3>
                <p className="m-0 mt-2 text-sm leading-relaxed text-ink-2">{node.detail}</p>
              </div>
            </React.Fragment>
          ))}
        </Reveal>
        <p className="m-0 mt-5 rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm leading-relaxed text-muted">
          画像偏好修正只提示进入“草案 → 确认”流程；对话不会直接写入长期画像。
        </p>
      </section>

      {/* 04 — trust boundaries */}
      <section className="relative border-y border-line bg-bg-subtle/50 py-14">
        <div className="mx-auto w-full max-w-[1200px] px-6">
          <Reveal className="mb-8 flex items-end justify-between gap-8">
            <div>
              <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
                TRUST BOUNDARIES / 04
              </span>
              <h2 className="m-0 mt-3 font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
                数据可控，
                <br />
                输出可核验。
              </h2>
            </div>
            <p className="m-0 max-w-[320px] pb-1 text-sm leading-relaxed text-muted">
              本地演示与对公网部署是不同的安全场景。
            </p>
          </Reveal>

          <Stagger className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {boundaries.map((item) => (
              <StaggerItem key={item.tag}>
                <div className="rounded-[18px] border border-line bg-surface p-6 shadow-[inset_0_1px_0_rgba(242,236,223,0.05)]">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs uppercase tracking-[0.14em] text-brand">
                      {item.tag}
                    </span>
                    <item.icon className="size-4 text-faint" aria-hidden="true" />
                  </div>
                  <h3 className="m-0 mt-4 font-sans text-[18px] font-semibold text-ink">{item.title}</h3>
                  <p className="m-0 mt-2 text-sm leading-relaxed text-ink-2">{item.detail}</p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto w-full max-w-[1200px] px-6 py-14">
        <Reveal className="relative overflow-hidden rounded-[28px] border border-line bg-surface p-10">
          <SoftGlow className="-right-24 -top-28 size-[400px]" />
          <PaperGrain />
          <div className="relative flex items-center justify-between gap-8">
            <div>
              <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
                FROM ARCHITECTURE TO ACTION
              </span>
              <h2 className="m-0 mt-3 font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
                看完设计，
                <br />
                亲自跑一遍。
              </h2>
              <p className="m-0 mt-4 max-w-[560px] text-sm leading-relaxed text-ink-2">
                所有关键流程都可以在本地工作台体验，接口与代码路径在 GitHub 文档中可查。
              </p>
            </div>
            <a
              href={siteHref("/workspace")}
              className={cn(buttonVariants({ variant: "primary", size: "lg" }), "shrink-0")}
            >
              打开工作台
              <ArrowUpRight aria-hidden="true" />
            </a>
          </div>
        </Reveal>
      </section>

      <section className="mx-auto w-full max-w-[1200px] px-6 pb-14">
        <div className="rounded-[24px] border border-line bg-surface/70 p-8">
          <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">GO DEEPER</span>
          <h2 className="m-0 mt-3 font-sans text-[24px] font-semibold text-ink">继续深入</h2>
          <p className="m-0 mt-3 text-sm leading-relaxed text-ink-2">
            想动手验证上面这些内容，按对应在线教程课程继续：
          </p>
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <li><a href="https://wenmo-yu.github.io/careerlens/#/tutorials/27-%E7%8A%B6%E6%80%81%E5%9B%BE%E4%B8%8E%E8%B7%AF%E7%94%B1.md" target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-4 hover:underline">27 状态图与路由 ↗</a></li>
            <li><a href="https://wenmo-yu.github.io/careerlens/#/tutorials/12-%E6%B7%B7%E5%90%88%E6%A3%80%E7%B4%A2DenseSparse%E4%B8%8ERRF.md" target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-4 hover:underline">12 混合检索与 RRF ↗</a></li>
            <li><a href="https://wenmo-yu.github.io/careerlens/#/tutorials/34-%E4%B8%BA%E4%BB%80%E4%B9%88%E9%9C%80%E8%A6%81Run%E9%95%BF%E4%BB%BB%E5%8A%A1%E4%B8%8D%E5%8F%AF%E9%9D%A0.md" target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-4 hover:underline">34 为什么需要 Run ↗</a></li>
            <li><a href="https://wenmo-yu.github.io/careerlens/#/tutorials/48-%E6%8A%8A%E5%85%A8%E9%83%A8%E6%8E%A5%E8%BF%9B%E5%B7%A5%E4%BD%9C%E5%8F%B0.md" target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-4 hover:underline">48 把全部接进工作台 ↗</a></li>
          </ul>
          <p className="m-0 mt-5 text-sm text-muted">
            <a href="https://wenmo-yu.github.io/careerlens/#/tutorials/C00-%E6%A6%82%E5%BF%B5%E7%AF%87%E5%AF%BC%E8%AF%BB.md" target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-4 hover:underline">在线教程导读 ↗</a>
             · 
            <a href={siteHref("/learn")} className="font-medium text-brand underline-offset-4 hover:underline">查看学习路线</a>
          </p>
        </div>
      </section>
    </main>
  );
}
