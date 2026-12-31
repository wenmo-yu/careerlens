import type { Metadata } from "next";
import { ArrowUpRight, BookOpen, Briefcase, Code2, Compass, Target } from "lucide-react";
import { PageBackdrop, SoftGlow } from "@/components/marketing/backdrop";
import { CountUp } from "@/components/motion/count-up";
import { Reveal } from "@/components/motion/reveal";
import { SpotlightCard } from "@/components/motion/spotlight-card";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { Badge } from "@/components/ui/badge";
import { siteHref } from "@/lib/workspace-routes";

export const metadata: Metadata = { title: "AI Agent 工程实战 · CareerLens 学习中心" };

const course = "https://wenmo-yu.github.io/careerlens/#/tutorials/";

const stats = [
  { value: 18, label: "节概念课" },
  { value: 58, label: "节贯穿课" },
  { value: 9, label: "个里程碑" },
  { value: 54, label: "题面试问答" },
  { value: 8, label: "类改造任务" },
] as const;

const routes = [
  {
    icon: BookOpen,
    title: "系统学习",
    description: "概念 C00–C18 → 58 课主线，九个里程碑逐步搭出 my-careerlens。",
    links: [
      { label: "三条学习路线", href: course + "学习路线选择.md" },
      { label: "从概念篇开始", href: course + "C00-概念篇导读.md" },
    ],
  },
  {
    icon: Briefcase,
    title: "准备面试",
    description: "源码精读索引 + 54 题面试问答，用你自己的改造内容组织回答。",
    links: [
      { label: "面试问答参考", href: course + "附/面试问答参考.md" },
      { label: "项目架构", href: siteHref("/architecture") },
    ],
  },
  {
    icon: Code2,
    title: "打造项目",
    description: "A1–A8 改造任务，每项区分教学版与完整源码版，按 L1/L2/L3 选深度。",
    links: [
      { label: "查看 A1–A8 任务", href: course + "个人作品/改造任务库.md" },
      { label: "个人作品路线", href: course + "个人作品/README.md" },
    ],
  },
] as const;

const directions = [
  {
    title: "AI Agent 应用开发",
    topics: "Agent · RAG · 工具调用 · FastAPI",
    linkLabel: "Agent 核心 26–33",
    href: course + "26-从空目录写一个证据助手.md",
  },
  {
    title: "RAG 与知识库开发",
    topics: "文档解析 · 检索 · 重排 · 评测",
    linkLabel: "检索与知识 10–17",
    href: course + "10-相似不等于支持.md",
  },
  {
    title: "Agent Harness 开发",
    topics: "运行时 · 上下文 · MCP · IPC",
    linkLabel: "可靠运行时 34–41",
    href: course + "34-为什么需要Run长任务不可靠.md",
  },
  {
    title: "AI 全栈应用开发",
    topics: "前后端 · 数据库 · SSE · 部署",
    linkLabel: "完整产品 42–49",
    href: course + "42-模型网关与流式SSE.md",
  },
] as const;

export default function LearnPage() {
  return (
    <main className="relative">
      <section className="relative overflow-hidden">
        <PageBackdrop />
        <div className="relative mx-auto w-full max-w-[1200px] px-6 pb-16 pt-20">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1.5 font-mono text-xs uppercase tracking-[0.14em] text-brand backdrop-blur">
            <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
            AI AGENT 工程实战
          </div>
          <h1 className="m-0 mt-6 max-w-[900px] font-sans text-[clamp(38px,4.6vw,64px)] font-semibold leading-[1.1] tracking-[-0.02em] text-ink">
            选择你的学习目标，从技术理解走向能独立交付的个人作品。
          </h1>
          <p className="m-0 mt-6 max-w-[720px] text-[16px] leading-[1.8] text-ink-2">
            18 节概念课建立直觉，58 节贯穿课搭出完整工程，8 类改造任务让你做出能讲清、能追问的作品。三条路线共用同一套课程，不重写教程。
          </p>

          <Reveal className="mt-10 grid grid-cols-5 rounded-[18px] border border-line bg-surface px-2 py-5">
            {stats.map((stat, index) => (
              <div
                key={stat.label}
                className={index > 0 ? "flex flex-col items-center gap-1 border-l border-line px-4" : "flex flex-col items-center gap-1 px-4"}
              >
                <span className="font-mono text-[30px] font-semibold leading-none tracking-[-0.02em] text-ink">
                  <CountUp value={stat.value} />
                </span>
                <span className="text-xs text-muted">{stat.label}</span>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1200px] px-6 py-14">
        <Reveal className="mb-7 flex items-end justify-between gap-8">
          <div>
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
              ROUTES / 01
            </span>
            <h2 className="m-0 mt-3 font-sans text-[clamp(26px,2.8vw,36px)] font-semibold leading-tight tracking-[-0.02em] text-ink">
              三条路线，共用一套课程
            </h2>
          </div>
          <p className="m-0 hidden max-w-[340px] text-sm leading-relaxed text-muted lg:block">
            同一份教程，按你的目标选择深度和顺序。
          </p>
        </Reveal>

        <Stagger className="grid grid-cols-3 gap-4">
          {routes.map((route) => (
            <StaggerItem key={route.title}>
              <SpotlightCard className="flex h-full flex-col p-6">
                <div className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-xl border border-line bg-surface-2 text-brand">
                    <route.icon className="size-[18px]" aria-hidden="true" />
                  </span>
                  <ArrowUpRight className="size-4 text-faint" aria-hidden="true" />
                </div>
                <h3 className="m-0 mt-6 font-sans text-[21px] font-semibold tracking-[-0.01em] text-ink">
                  {route.title}
                </h3>
                <p className="m-0 mt-2 flex-1 text-sm leading-relaxed text-ink-2">{route.description}</p>
                <div className="mt-5 grid gap-2.5 border-t border-line pt-4">
                  {route.links.map((link) => (
                    <a
                      key={link.label}
                      href={link.href}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-brand transition-colors hover:text-brand-hover"
                    >
                      {link.label} <span aria-hidden="true">→</span>
                    </a>
                  ))}
                </div>
              </SpotlightCard>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      <section className="relative border-y border-line bg-bg-subtle/50 py-14">
        <div className="mx-auto w-full max-w-[1200px] px-6">
          <Reveal className="mb-7">
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
              BY ROLE / 02
            </span>
            <h2 className="m-0 mt-3 font-sans text-[clamp(26px,2.8vw,36px)] font-semibold leading-tight tracking-[-0.02em] text-ink">
              按目标岗位选择方向
            </h2>
          </Reveal>

          <Stagger className="grid grid-cols-2 gap-4">
            {directions.map((direction, index) => (
              <StaggerItem key={direction.title}>
                <SpotlightCard className="flex h-full items-start gap-5 p-6">
                  <Badge tone="paper" className="mt-0.5">
                    0{index + 1}
                  </Badge>
                  <div className="min-w-0 flex-1">
                    <h3 className="m-0 font-sans text-[19px] font-semibold tracking-[-0.01em] text-ink">
                      {direction.title}
                    </h3>
                    <p className="m-0 mt-1.5 font-mono text-xs uppercase tracking-[0.08em] text-muted">
                      {direction.topics}
                    </p>
                    <a
                      href={direction.href}
                      className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-brand transition-colors hover:text-brand-hover"
                    >
                      {direction.linkLabel} <span aria-hidden="true">→</span>
                    </a>
                  </div>
                  <Target className="mt-1 size-4 shrink-0 text-faint" aria-hidden="true" />
                </SpotlightCard>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1200px] px-6 py-16">
        <Reveal className="relative overflow-hidden rounded-[28px] border border-line bg-surface p-9">
          <SoftGlow className="-right-20 -top-24 size-[360px]" />
          <div className="relative grid grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] items-start gap-10">
            <div>
              <Badge tone="brand">PROJECT FIRST</Badge>
              <h2 className="m-0 mt-4 font-sans text-[clamp(26px,2.8vw,36px)] font-semibold leading-tight tracking-[-0.02em] text-ink">
                从一个可验证的项目需求开始
              </h2>
              <p className="m-0 mt-4 max-w-[620px] text-[15px] leading-[1.8] text-ink-2">
                <strong className="text-ink">RAG 检索质量优化</strong>
                ：选定固定评测集，记录基线，设计自己的检索增强策略，完成实验对照与面试讲解。课程会先核对项目已有能力，再找真正的增量点。
              </p>
              <a
                href={course + "个人作品/改造任务库.md"}
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand transition-colors hover:text-brand-hover"
              >
                查看改造任务与对应课程 <span aria-hidden="true">→</span>
              </a>
            </div>
            <div className="rounded-[18px] border border-line bg-bg/60 p-5">
              <Compass className="size-5 text-brand" aria-hidden="true" />
              <h3 className="m-0 mt-4 font-sans text-[16px] font-semibold text-ink">时间有限？</h3>
              <p className="m-0 mt-2 text-sm leading-relaxed text-muted">
                可看
                <a
                  href={course + "学习路线选择.md"}
                  className="font-medium text-brand underline-offset-4 hover:text-brand-hover hover:underline"
                >
                  面试冲刺路线
                </a>
                ：3–4 周、约 40–70 小时，可按个人基础调整的参考节奏。
              </p>
            </div>
          </div>
        </Reveal>
      </section>
    </main>
  );
}
