import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Briefcase,
  Code2,
  FileText,
  Fingerprint,
  GitBranch,
  ListChecks,
  Lock,
  Quote,
  Route,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { BentoCard, BentoGrid } from "@/components/motion/bento-grid";
import { BlurText } from "@/components/motion/blur-text";
import { CountUp } from "@/components/motion/count-up";
import { Marquee } from "@/components/motion/marquee";
import { Reveal } from "@/components/motion/reveal";
import { SpotlightCard } from "@/components/motion/spotlight-card";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { PageBackdrop, PaperGrain, SoftGlow } from "@/components/marketing/backdrop";
import { EvidenceStatusBadge } from "@/components/marketing/evidence-badge";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { caseMatches, caseScore, demoStory } from "@/lib/demo-story";
import { siteHref } from "@/lib/workspace-routes";
import { cn } from "@/lib/ui/cn";

export const metadata = {
  title: "CareerLens · 从证据到职业决策",
  description: "从个人证据到职业画像、岗位匹配、职业报告与可追问的决策工作台。",
};

const COURSE_BASE = "https://wenmo-yu.github.io/careerlens/#/tutorials/";

const heroSkills = caseMatches.filter((item) =>
  ["Python", "Docker", "MCP", "Kubernetes"].includes(item.name),
);

const workflow = [
  {
    index: "01",
    title: "导入经历",
    icon: FileText,
    description: "上传简历、自述或补充材料，原文分块保存为可追溯的证据。",
  },
  {
    index: "02",
    title: "生成画像",
    icon: Fingerprint,
    description: "把经历整理成技能与画像条目，每一条都挂回对应证据。",
  },
  {
    index: "03",
    title: "核对岗位",
    icon: Target,
    description: "对照 JD 区分证据充分、部分支持、待核实与已确认缺口。",
  },
  {
    index: "04",
    title: "计划与报告",
    icon: ListChecks,
    description: "按每周可投入时间排期，把成果写进版本化报告并支持追问。",
  },
] as const;

const statusGuide = [
  { status: "strong", note: "原文直接支持，可写进简历" },
  { status: "partial", note: "有线索，仍需要补证" },
  { status: "unknown", note: "材料不足，不轻易下结论" },
  { status: "gap", note: "已确认与岗位要求存在差距" },
] as const;

const learningStats = [
  { value: 18, label: "节概念课" },
  { value: 58, label: "节主线课" },
  { value: 9, label: "个里程碑" },
  { value: 54, label: "题面试问答" },
  { value: 8, label: "类改造任务" },
] as const;

const learningRoutes = [
  {
    icon: BookOpen,
    title: "系统学习",
    description: "概念 C00–C18 → 58 课主线，九个里程碑逐步搭出 my-careerlens。",
    links: [
      { label: "三条学习路线", href: COURSE_BASE + "学习路线选择.md" },
      { label: "从概念篇开始", href: COURSE_BASE + "C00-概念篇导读.md" },
    ],
  },
  {
    icon: Briefcase,
    title: "准备面试",
    description: "源码精读索引 + 54 题面试问答，用你自己的改造内容组织回答。",
    links: [
      { label: "面试问答参考", href: COURSE_BASE + "附/面试问答参考.md" },
      { label: "项目架构", href: siteHref("/architecture") },
    ],
  },
  {
    icon: Code2,
    title: "打造项目",
    description: "A1–A8 改造任务，每项区分教学版与完整源码版，按 L1/L2/L3 选深度。",
    links: [
      { label: "查看 A1–A8 任务", href: COURSE_BASE + "个人作品/改造任务库.md" },
      { label: "个人作品路线", href: COURSE_BASE + "个人作品/README.md" },
    ],
  },
] as const;

export default function Home() {
  return (
    <main className="relative">
      {/* Hero */}
      <section className="relative overflow-hidden">
        <PageBackdrop />
        <div className="relative mx-auto grid w-full max-w-[1200px] grid-cols-1 lg:grid-cols-[minmax(0,1.16fr)_minmax(0,0.84fr)] items-center gap-14 px-6 pb-24 pt-20">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1.5 font-mono text-xs uppercase tracking-[0.14em] text-brand backdrop-blur">
              <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
              职业成长工作台 · 开源项目
            </div>
            <h1 className="m-0 font-sans text-[clamp(42px,4.55vw,66px)] font-semibold leading-[1.08] tracking-[-0.02em] text-ink">
              <span className="sr-only">让职业成长有方向、有证据、有行动。</span>
              <span aria-hidden="true" className="block">
                <BlurText text="让职业成长有方向、" />
                <br />
                <BlurText text="有证据、有行动。" delay={0.16} />
              </span>
            </h1>
            <p className="m-0 mt-6 max-w-[560px] text-[17px] leading-[1.75] text-ink-2">
              把你的经历整理成职业档案，逐项核对想投的岗位。用学习和项目实践补足差距，再从真实成果写出简历和面试回答。
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={siteHref("/demo")}
                className={cn(buttonVariants({ variant: "primary", size: "lg" }), "group")}
              >
                体验林澈案例
                <ArrowRight
                  className="transition-transform duration-200 ease-[var(--ease)] group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </a>
              <a href={siteHref("/start")} className={buttonVariants({ variant: "secondary", size: "lg" })}>
                本地使用
              </a>
            </div>
            <p className="m-0 mt-5 max-w-[520px] text-[13px] leading-relaxed text-muted">
              免安装案例使用虚构资料。个人档案可在本地或你自己的服务上维护。
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="size-3.5 text-lime" aria-hidden="true" /> 本地优先
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 text-lime" aria-hidden="true" /> 免密钥 Demo
              </span>
              <span className="inline-flex items-center gap-1.5">
                <GitBranch className="size-3.5 text-lime" aria-hidden="true" /> MIT 开源
              </span>
            </div>
          </div>

          <div className="relative" aria-label="林澈的虚构岗位分析">
            <SoftGlow className="-inset-6 size-auto" />
            <SpotlightCard className="relative z-10 p-7">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                  案例预览
                </span>
                <div className="flex items-center gap-2">
                  <Badge tone="paper">NO. 001</Badge>
                  <span className="text-xs text-ink-2">林澈</span>
                </div>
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
                {heroSkills.map((item) => (
                  <li
                    key={item.name}
                    className="flex items-center justify-between gap-3 border-t border-line py-3.5 first:border-t-0"
                  >
                    <span className="text-sm font-medium text-ink">{item.name}</span>
                    <EvidenceStatusBadge status={item.status} />
                  </li>
                ))}
              </ul>
              <a
                href={siteHref("/demo/guide")}
                className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-brand transition-colors hover:text-brand-hover"
              >
                看看如何核对这些结论 <span aria-hidden="true">→</span>
              </a>
            </SpotlightCard>

            <div className="pointer-events-none absolute -top-5 left-6 z-20 hidden rounded-[8px] border border-line-strong bg-surface-2/95 px-3 py-1.5 shadow-lg backdrop-blur xl:block">
              <span className="block font-mono text-xs uppercase tracking-[0.12em] text-muted">
                Evidence trace
              </span>
              <span className="mt-0.5 block text-xs font-medium text-ink">原文可回查</span>
            </div>
            <div className="pointer-events-none absolute -bottom-5 -right-3 z-20 hidden rounded-[8px] border border-line-strong bg-surface-2/95 px-3 py-2 shadow-lg backdrop-blur xl:block">
              <span className="block font-mono text-xs uppercase tracking-[0.12em] text-muted">
                4 states
              </span>
              <span className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-ink">
                <span className="size-1.5 rounded-full bg-lime" aria-hidden="true" />
                状态不只靠颜色
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Tech strip */}
      <section className="border-y border-line bg-bg-subtle/70 py-4" aria-label="项目技术栈">
        <Marquee
          items={[
            "Python",
            "FastAPI",
            "LangGraph",
            "Next.js",
            "PostgreSQL",
            "Qdrant",
            "MCP",
            "Docker",
            "Ollama",
          ]}
        />
      </section>

      {/* Workflow */}
      <section className="mx-auto w-full max-w-[1200px] px-6 py-24">
        <Reveal className="mb-10 flex items-end justify-between gap-8">
          <div>
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
              WORKFLOW / 01
            </span>
            <h2 className="m-0 mt-3 max-w-[640px] font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.18] tracking-[-0.02em] text-ink">
              从一段经历，到一份可核对的判断。
            </h2>
          </div>
          <p className="m-0 hidden max-w-[320px] pb-1 text-sm leading-relaxed text-muted lg:block">
            每一步都保留证据编号与版本，不把推测写成结论。
          </p>
        </Reveal>
        <Stagger className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {workflow.map((step) => (
            <StaggerItem key={step.index}>
              <div className="group h-full rounded-[18px] border border-line bg-surface p-5 shadow-[inset_0_1px_0_rgba(242,236,223,0.05)] transition-[border-color,transform] duration-200 ease-[var(--ease)] hover:-translate-y-0.5 hover:border-brand-line">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs tracking-[0.14em] text-brand">{step.index}</span>
                  <step.icon className="size-4 text-muted transition-colors group-hover:text-brand" aria-hidden="true" />
                </div>
                <h3 className="m-0 mt-8 font-sans text-[17px] font-semibold text-ink">{step.title}</h3>
                <p className="m-0 mt-2 text-sm leading-relaxed text-muted">{step.description}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      {/* Why it holds — bento */}
      <section className="relative border-y border-line bg-bg-subtle/50 py-24">
        <div className="mx-auto w-full max-w-[1200px] px-6">
          <Reveal className="mb-10 flex items-end justify-between gap-8">
            <div>
              <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
                WHY IT HOLDS / 02
              </span>
              <h2 className="m-0 mt-3 max-w-[640px] font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.18] tracking-[-0.02em] text-ink">
                判断可以不同，依据必须能被检查。
              </h2>
            </div>
            <p className="m-0 hidden max-w-[320px] pb-1 text-sm leading-relaxed text-muted lg:block">
              证据、状态、权限与基线都写在明面上。
            </p>
          </Reveal>

          <BentoGrid>
            <BentoCard className="col-span-7 p-7">
              <span className="font-mono text-xs uppercase tracking-[0.16em] text-muted">
                TRACEABLE EVIDENCE
              </span>
              <h3 className="m-0 mt-3 font-sans text-[22px] font-semibold tracking-[-0.01em] text-ink">
                每条结论，都能回到原文
              </h3>
              <p className="m-0 mt-2 max-w-[520px] text-sm leading-relaxed text-ink-2">
                画像条目、匹配结果与对话回答都携带证据引用；打开引用即可核对原文，而不是只看一个结论。
              </p>
              <figure className="m-0 mt-6 rounded-[14px] border border-line bg-bg/70 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="paper">EV-014</Badge>
                  <span className="font-mono text-xs uppercase tracking-[0.12em] text-muted">
                    示例引文 · 待核对
                  </span>
                  <Quote className="ml-auto size-3.5 text-faint" aria-hidden="true" />
                </div>
                <blockquote className="m-0 mt-3 border-l-2 border-brand/60 pl-4 font-serif text-[16px] leading-[1.85] text-ink-2">
                  “收藏教程只证明接触过资料，不能证明完成部署，也不能证明不会。”
                </blockquote>
              </figure>
            </BentoCard>

            <BentoCard className="col-span-5 p-7">
              <span className="font-mono text-xs uppercase tracking-[0.16em] text-muted">
                FOUR-STATE EVIDENCE
              </span>
              <h3 className="m-0 mt-3 font-sans text-[22px] font-semibold tracking-[-0.01em] text-ink">
                状态不只用颜色说话
              </h3>
              <p className="m-0 mt-2 text-sm leading-relaxed text-ink-2">
                四档状态始终用「颜色 + 图标 + 文字」一起标注，色觉差异与打印场景都能读清。
              </p>
              <ul className="m-0 mt-5 grid list-none gap-3 p-0">
                {statusGuide.map((item) => (
                  <li key={item.status} className="flex items-center justify-between gap-3">
                    <EvidenceStatusBadge status={item.status} />
                    <span className="text-right text-xs leading-snug text-muted">{item.note}</span>
                  </li>
                ))}
              </ul>
            </BentoCard>

            <BentoCard className="col-span-4 p-6">
              <Lock className="size-5 text-brand" aria-hidden="true" />
              <h3 className="m-0 mt-5 font-sans text-[17px] font-semibold text-ink">本地优先，可导出</h3>
              <p className="m-0 mt-2 text-sm leading-relaxed text-ink-2">
                个人档案可在本地或自己的服务维护，并提供账号数据导出、单条证据删除与审计记录。
              </p>
            </BentoCard>

            <BentoCard className="col-span-4 p-6">
              <Code2 className="size-5 text-brand" aria-hidden="true" />
              <h3 className="m-0 mt-5 font-sans text-[17px] font-semibold text-ink">开源，可逐层检查</h3>
              <p className="m-0 mt-2 text-sm leading-relaxed text-ink-2">
                源码、系统设计与课程全部公开，技术栈与数据边界可以逐层核对。
              </p>
            </BentoCard>

            <BentoCard className="col-span-4 p-6">
              <Route className="size-5 text-brand" aria-hidden="true" />
              <h3 className="m-0 mt-5 font-sans text-[17px] font-semibold text-ink">从判断走到行动</h3>
              <p className="m-0 mt-2 text-sm leading-relaxed text-ink-2">
                结合缺口与每周可投入时间生成学习排期，把下一步落到可执行的任务上。
              </p>
            </BentoCard>
          </BentoGrid>
        </div>
      </section>

      {/* Case preview band */}
      <section className="mx-auto w-full max-w-[1200px] px-6 py-24">
        <Reveal className="relative overflow-hidden rounded-[28px] border border-line bg-surface p-10">
          <SoftGlow className="-right-24 -top-32 size-[420px]" />
          <PaperGrain />
          <div className="relative grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
            <div>
              <Badge tone="brand">CASE · 林澈</Badge>
              <h2 className="m-0 mt-4 max-w-[560px] font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.18] tracking-[-0.02em] text-ink">
                先走一遍完整案例，再决定怎么用自己的材料。
              </h2>
              <p className="m-0 mt-4 max-w-[520px] text-[15px] leading-relaxed text-ink-2">
                用虚构资料走完证据核对、岗位匹配、排期与报告导出。不用安装、不用登录、不调用模型，进度保存在当前窗口。
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a
                  href={siteHref("/demo/guide")}
                  className={cn(buttonVariants({ variant: "primary", size: "lg" }), "group")}
                >
                  跟林澈走一遍
                  <ArrowRight
                    className="transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </a>
                <a href={siteHref("/demo/experiments")} className={buttonVariants({ variant: "secondary", size: "lg" })}>
                  做四个互动实验
                </a>
              </div>
            </div>
            <ol className="m-0 grid list-none gap-3 p-0">
              {[
                "核对一条项目证据",
                "调整每周时间看排期",
                "带走一份可下载报告",
              ].map((item, index) => (
                <li
                  key={item}
                  className="flex items-center gap-3 rounded-[14px] border border-line bg-bg/60 px-4 py-3.5"
                >
                  <Badge tone="paper">0{index + 1}</Badge>
                  <span className="text-sm font-medium text-ink">{item}</span>
                  <Sparkles className="ml-auto size-3.5 text-faint" aria-hidden="true" />
                </li>
              ))}
            </ol>
          </div>
        </Reveal>
      </section>

      {/* Learning */}
      <section className="mx-auto w-full max-w-[1200px] px-6 pb-24">
        <Reveal className="mb-10 flex items-end justify-between gap-8">
          <div>
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
              LEARN / 03
            </span>
            <h2 className="m-0 mt-3 max-w-[640px] font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.18] tracking-[-0.02em] text-ink">
              想学 Agent 开发？课程与源码一起给。
            </h2>
          </div>
          <a
            href={COURSE_BASE}
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1 text-sm font-medium text-brand hover:text-brand-hover lg:inline-flex"
          >
            打开在线教程站 <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
        </Reveal>

        <Reveal className="mb-6 rounded-[18px] border border-line bg-surface px-2 py-5">
          <dl className="m-0 grid grid-cols-2 sm:grid-cols-5">
            {learningStats.map((stat, index) => (
              <div
                key={stat.label}
                className={cn(
                  "flex flex-col items-center gap-1 px-4",
                  index > 0 && "border-l border-line",
                )}
              >
                <dt className="order-2 text-xs text-muted">{stat.label}</dt>
                <dd className="order-1 m-0 font-mono text-[30px] font-semibold leading-none tracking-[-0.02em] text-ink">
                  <CountUp value={stat.value} />
                </dd>
              </div>
            ))}
          </dl>
        </Reveal>

        <Stagger className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {learningRoutes.map((route) => (
            <StaggerItem key={route.title}>
              <SpotlightCard className="flex h-full flex-col p-6">
                <div className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-xl border border-line bg-surface-2 text-brand">
                    <route.icon className="size-[18px]" aria-hidden="true" />
                  </span>
                  <ArrowUpRight className="size-4 text-faint" aria-hidden="true" />
                </div>
                <h3 className="m-0 mt-6 font-sans text-[20px] font-semibold text-ink">{route.title}</h3>
                <p className="m-0 mt-2 text-sm leading-relaxed text-ink-2">{route.description}</p>
                <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-line pt-4">
                  {route.links.map((link) => (
                    <a
                      key={link.label}
                      href={link.href}
                      className="text-[13px] font-medium text-brand transition-colors hover:text-brand-hover"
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

      {/* Final CTA */}
      <section className="mx-auto w-full max-w-[1200px] px-6 pb-4">
        <Reveal className="relative overflow-hidden rounded-[28px] border border-line bg-surface px-10 py-16 text-center">
          <PageBackdrop className="opacity-90" />
          <div className="relative">
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
              READY WHEN YOU ARE
            </span>
            <h2 className="m-0 mx-auto mt-4 max-w-[640px] font-sans text-[clamp(30px,3.4vw,46px)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
              把下一句职业判断，落回证据。
            </h2>
            <p className="m-0 mx-auto mt-4 max-w-[520px] text-[15px] leading-relaxed text-ink-2">
              从林澈案例开始，或者打开工作台整理你自己的材料。
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <a href={siteHref("/workspace")} className={buttonVariants({ variant: "primary", size: "lg" })}>
                打开工作台
                <ArrowUpRight aria-hidden="true" />
              </a>
              <a href={siteHref("/architecture")} className={buttonVariants({ variant: "secondary", size: "lg" })}>
                查看系统设计
              </a>
            </div>
          </div>
        </Reveal>
      </section>
    </main>
  );
}
