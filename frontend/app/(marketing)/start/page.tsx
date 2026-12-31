import type { Metadata } from "next";
import {
  ArrowDown,
  ArrowUpRight,
  Info,
  Server,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { PageBackdrop, PaperGrain, SoftGlow } from "@/components/marketing/backdrop";
import { CopyCommand } from "@/components/marketing/copy-command";
import { Reveal } from "@/components/motion/reveal";
import { SpotlightCard } from "@/components/motion/spotlight-card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { siteHref } from "@/lib/workspace-routes";
import { cn } from "@/lib/ui/cn";

export const metadata: Metadata = {
  title: "快速开始 · CareerLens",
  description: "使用 Docker Compose 在本地启动 CareerLens，并体验从 Evidence 到职业报告的完整流程。",
};

const BOOT_COMMAND = "docker compose up -d --build\n.\\scripts\\docker-smoke.ps1";

const endpoints = [
  { name: "Web 工作台", url: "http://localhost:3000/workspace", detail: "完整交互流程" },
  { name: "API 文档", url: "http://localhost:8000/docs", detail: "FastAPI 接口" },
  { name: "MCP 服务", url: "http://localhost:8001/mcp", detail: "Streamable HTTP" },
  { name: "Qdrant", url: "http://localhost:16333/dashboard", detail: "检索索引面板" },
];

const walkthrough = [
  { index: "01", title: "导入经历，生成画像", detail: "查看 Evidence 引用与置信度", href: siteHref("/workspace#profile") },
  { index: "02", title: "分析目标岗位", detail: "区分部分匹配、缺口与学习路径", href: siteHref("/workspace#matching") },
  { index: "03", title: "生成职业报告", detail: "保留版本并下载 Markdown", href: siteHref("/workspace#report") },
  { index: "04", title: "追问结论", detail: "展开原始证据与检索诊断", href: siteHref("/workspace#copilot") },
];

const modes = [
  {
    index: "01 / REPRODUCIBLE",
    title: "Demo 默认模式",
    description: "确定性文本与 Hash Embedding，适合无密钥体验完整功能与回归测试。",
    env: "AI_PROVIDER=demo",
    icon: ShieldCheck,
  },
  {
    index: "02 / HOSTED",
    title: "托管模型 API",
    description: "通过 OpenAI-compatible 接口配置 DeepSeek 或其他兼容服务；需自行提供有效密钥与模型 ID。",
    env: "AI_PROVIDER=deepseek",
    icon: Server,
  },
  {
    index: "03 / LOCAL",
    title: "本地 Qwen 路线",
    description: "保留本地兼容推理接口与可选 Embedding/Reranker；效果与资源需求取决于目标机器。",
    env: "AI_PROVIDER=local",
    icon: Terminal,
  },
] as const;

export default function StartPage() {
  return (
    <main className="relative">
      <div className="mx-auto w-full max-w-[1200px] px-6 pt-8">
        <div className="flex items-start gap-2.5 rounded-[14px] border border-brand-line bg-brand-soft px-4 py-3">
          <Info className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
          <p className="m-0 text-[13px] leading-relaxed text-ink-2">
            本页用于本地部署后的自检；只想先体验功能，可以直接打开免安装的林澈案例。
          </p>
        </div>
      </div>

      <section className="relative overflow-hidden">
        <PageBackdrop />
        <div className="relative mx-auto grid w-full max-w-[1200px] grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] items-center gap-14 px-6 pb-20 pt-16">
          <div>
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
              GET STARTED / LOCAL FIRST
            </span>
            <h1 className="m-0 mt-5 font-sans text-[clamp(44px,5vw,72px)] font-semibold leading-[1.08] tracking-[-0.02em] text-ink">
              拉起项目，
              <br />
              <span className="text-brand">开始探索。</span>
            </h1>
            <p className="m-0 mt-6 max-w-[540px] text-[16px] leading-[1.8] text-ink-2">
              默认 Demo 模式无需 API Key。通过 Docker Compose 启动 Web、API、MCP、PostgreSQL 与
              Qdrant，然后用虚构样例走完整条链路。
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a href="#run" className={cn(buttonVariants({ variant: "primary", size: "lg" }), "group")}>
                查看启动命令
                <ArrowDown
                  className="transition-transform duration-200 group-hover:translate-y-0.5"
                  aria-hidden="true"
                />
              </a>
              <a
                href={siteHref("/workspace?demo=1#profile")}
                className={buttonVariants({ variant: "ghost", size: "lg" })}
              >
                先看案例 <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>

          <div className="relative">
            <SoftGlow className="-inset-6 size-auto" />
            <SpotlightCard className="relative z-10 p-7">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                  LOCAL STACK
                </span>
                <Badge tone="paper">05 SERVICES</Badge>
              </div>
              <div className="mt-6 flex items-end gap-3">
                <strong className="font-mono text-[64px] font-semibold leading-none tracking-[-0.04em] text-brand">
                  05
                </strong>
                <span className="pb-1.5 font-mono text-[12px] uppercase tracking-[0.16em] text-muted">
                  SERVICES
                </span>
              </div>
              <ul className="m-0 mt-6 grid list-none gap-2.5 border-t border-line p-0 pt-5 text-sm text-ink-2">
                <li className="flex items-center gap-2.5">
                  <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
                  WEB · API · MCP
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="size-1.5 rounded-full bg-lime" aria-hidden="true" />
                  POSTGRESQL · QDRANT
                </li>
              </ul>
              <p className="m-0 mt-5 border-t border-line pt-4 text-xs text-muted">
                默认演示模型 / 无需密钥
              </p>
            </SpotlightCard>
          </div>
        </div>
      </section>

      <section id="run" className="mx-auto w-full max-w-[1200px] scroll-mt-24 px-6 py-14">
        <Reveal className="mb-8 flex items-end justify-between gap-8">
          <div>
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
              STEP 01 / BOOT
            </span>
            <h2 className="m-0 mt-3 font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
              两条命令，
              <br />
              启动与验收。
            </h2>
          </div>
          <p className="m-0 max-w-[300px] pb-1 text-sm leading-relaxed text-muted">
            需要 Docker Desktop 或可用的 Docker Engine + Compose。
          </p>
        </Reveal>
        <Reveal>
          <CopyCommand
            command={BOOT_COMMAND}
            meta="POWERSHELL · REPOSITORY ROOT"
            trailing="01 / 02"
          />
          <p className="m-0 mt-4 max-w-[780px] text-sm leading-relaxed text-muted">
            Smoke Test 会用一次性虚构账号验证 Evidence → 画像 → JD → 报告 → 对话、Qdrant
            检索与 MCP 鉴权；默认在结束时清理该测试账号。
          </p>
        </Reveal>
      </section>

      <section className="mx-auto w-full max-w-[1200px] px-6 py-14">
        <Reveal className="mb-8 flex items-end justify-between gap-8">
          <div>
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
              STEP 02 / EXPLORE
            </span>
            <h2 className="m-0 mt-3 font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
              服务已启动，
              <br />
              从这里进入。
            </h2>
          </div>
          <p className="m-0 max-w-[300px] pb-1 text-sm leading-relaxed text-muted">
            地址均为本机默认端口；无需公网 IP。
          </p>
        </Reveal>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {endpoints.map((endpoint) => (
            <a
              key={endpoint.name}
              href={endpoint.url}
              target="_blank"
              rel="noreferrer"
              className="group block rounded-[18px] border border-line bg-surface p-5 shadow-[inset_0_1px_0_rgba(242,236,223,0.05)] transition-[border-color,transform] duration-200 ease-[var(--ease)] hover:-translate-y-0.5 hover:border-brand-line"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                  {endpoint.detail}
                </span>
                <ArrowUpRight
                  className="size-4 text-faint transition-colors group-hover:text-brand"
                  aria-hidden="true"
                />
              </div>
              <h3 className="m-0 mt-3 font-sans text-[19px] font-semibold text-ink">{endpoint.name}</h3>
              <p className="m-0 mt-1 font-mono text-[12px] text-muted">{endpoint.url}</p>
            </a>
          ))}
        </div>
      </section>

      <section className="relative border-y border-line bg-bg-subtle/50 py-14">
        <div className="mx-auto w-full max-w-[1200px] px-6">
          <Reveal className="mb-8 flex items-end justify-between gap-8">
            <div>
              <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
                STEP 03 / WORKFLOW
              </span>
              <h2 className="m-0 mt-3 font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
                跑通一条
                <br />
                完整业务链。
              </h2>
            </div>
            <p className="m-0 max-w-[300px] pb-1 text-sm leading-relaxed text-muted">
              工作台预填的个人经历与 JD 都是虚构内容。
            </p>
          </Reveal>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {walkthrough.map((step) => (
              <a
                key={step.index}
                href={step.href}
                className="group flex items-start gap-4 rounded-[18px] border border-line bg-surface p-5 transition-[border-color,transform] duration-200 ease-[var(--ease)] hover:-translate-y-0.5 hover:border-brand-line"
              >
                <Badge tone="paper">{step.index}</Badge>
                <span className="min-w-0 flex-1">
                  <strong className="block font-sans text-[16px] font-semibold text-ink">
                    {step.title}
                  </strong>
                  <span className="mt-1 block text-sm text-muted">{step.detail}</span>
                </span>
                <ArrowUpRight
                  className="mt-0.5 size-4 shrink-0 text-faint transition-colors group-hover:text-brand"
                  aria-hidden="true"
                />
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1200px] px-6 py-14">
        <Reveal className="mb-8 flex items-end justify-between gap-8">
          <div>
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
              CONFIGURATION / OPTIONAL
            </span>
            <h2 className="m-0 mt-3 font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
              默认可运行，
              <br />
              模型可替换。
            </h2>
          </div>
          <p className="m-0 max-w-[300px] pb-1 text-sm leading-relaxed text-muted">
            检索模型与生成模型分别配置，不必绑定同一提供方。
          </p>
        </Reveal>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {modes.map((mode) => (
            <SpotlightCard key={mode.title} className="flex h-full flex-col p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                  {mode.index}
                </span>
                <mode.icon className="size-4 text-brand" aria-hidden="true" />
              </div>
              <h3 className="m-0 mt-5 font-sans text-[19px] font-semibold text-ink">{mode.title}</h3>
              <p className="m-0 mt-2 flex-1 text-sm leading-relaxed text-ink-2">{mode.description}</p>
              <code className="mt-5 block rounded-lg border border-line bg-bg/70 px-3 py-2 font-mono text-[12px] text-brand">
                {mode.env}
              </code>
            </SpotlightCard>
          ))}
        </div>
        <p className="m-0 mt-6 text-sm text-muted">
          更完整的环境变量、模型接入与生产鉴权说明见{" "}
          <a
            href="https://github.com/wenmo-yu/careerlens#本地部署"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-brand underline-offset-4 hover:text-brand-hover hover:underline"
          >
            GitHub README ↗
          </a>
          。
        </p>
      </section>

      <section className="mx-auto w-full max-w-[1200px] px-6 pb-6">
        <Reveal className="relative overflow-hidden rounded-[28px] border border-line bg-surface p-10">
          <SoftGlow className="-right-24 -top-28 size-[400px]" />
          <PaperGrain />
          <div className="relative flex items-center justify-between gap-8">
            <div>
              <span className="font-mono text-xs uppercase tracking-[0.16em] text-brand">
                READY WHEN YOU ARE
              </span>
              <h2 className="m-0 mt-3 font-sans text-[clamp(28px,3vw,40px)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
                系统已经就位。
                <br />
                从第一条证据开始。
              </h2>
              <p className="m-0 mt-4 max-w-[560px] text-sm leading-relaxed text-ink-2">
                请只导入自己有权使用的资料。公开展示时建议使用虚构或脱敏数据。
              </p>
            </div>
            <a href={siteHref("/workspace")} className={cn(buttonVariants({ variant: "primary", size: "lg" }), "shrink-0")}>
              进入工作台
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
            启动完成后，按下面的课程从第一条证据开始：
          </p>
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <li><a href="https://wenmo-yu.github.io/careerlens/#/tutorials/%E4%BB%8E%E8%BF%99%E9%87%8C%E5%BC%80%E5%A7%8B.md" target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-4 hover:underline">从这里开始：本机启动步骤 ↗</a></li>
            <li><a href="https://wenmo-yu.github.io/careerlens/#/tutorials/01-%E4%B8%80%E5%BC%A0%E5%9B%BE%E7%9C%8B%E6%87%82CareerLens.md" target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-4 hover:underline">01 一张图看懂 CareerLens ↗</a></li>
            <li><a href="https://wenmo-yu.github.io/careerlens/#/tutorials/06-%E5%86%99%E5%85%A5%E7%AC%AC%E4%B8%80%E6%9D%A1%E8%AF%81%E6%8D%AE.md" target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-4 hover:underline">06 写入第一条证据 ↗</a></li>
          </ul>
          <p className="m-0 mt-5 text-sm text-muted">
            <a href={siteHref("/learn")} className="font-medium text-brand underline-offset-4 hover:underline">查看学习路线</a>
             · 
            <a href="https://wenmo-yu.github.io/careerlens/#/tutorials/C00-%E6%A6%82%E5%BF%B5%E7%AF%87%E5%AF%BC%E8%AF%BB.md" target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-4 hover:underline">概念篇导读 ↗</a>
          </p>
        </div>
      </section>
    </main>
  );
}
