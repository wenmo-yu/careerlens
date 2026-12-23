"use client";

import { useState, type ReactNode } from "react";
import { ArrowUpRight, RotateCcw } from "lucide-react";
import { SpotlightCard } from "@/components/motion/spotlight-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Match } from "@/lib/api";
import { caseMatches, caseScore, demoStory, scoreCaseRequirements } from "@/lib/demo-story";
import { cn } from "@/lib/ui/cn";

/** 课程链接指向公开教程站的对应课；集中维护课号→文件名，避免散落硬编码。 */
const TUTORIAL_BASE = "https://wenmo-yu.github.io/careerlens/#/tutorials/";
const LESSON_FILES: Record<string, string> = {
  "04": "04-为什么收藏教程不能证明部署过.md",
  "06": "06-写入第一条证据.md",
  "08": "08-文档解析DOCX变成带位置的块.md",
  "21": "21-GitHub导入与可回查.md",
  "22": "22-岗位要求抽取.md",
  "23": "23-匹配分与缺口.md",
  "24": "24-学习排期改一个变量看计划怎么变.md",
  "28": "28-工具调用把检索函数变成工具.md",
  "31": "31-Coordinator与子Agent.md",
  "37": "37-Worker租约与fencing.md",
  "38": "38-SSE事件流与持久seq.md",
};
const lessonHref = (lesson: string) => `${TUTORIAL_BASE}${encodeURIComponent(LESSON_FILES[lesson] ?? "")}`;

const sourceLink =
  "font-medium text-brand underline-offset-4 transition-colors hover:text-brand-hover hover:underline";

function ExperimentCard({
  step,
  title,
  children,
  footer,
}: {
  step: string;
  title: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <SpotlightCard className="flex h-full flex-col p-6 [&>div:last-child]:flex [&>div:last-child]:flex-1 [&>div:last-child]:flex-col">
      <div className="mb-3 flex items-center gap-2.5">
        <Badge tone="paper">{step}</Badge>
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
          EXPERIMENT
        </span>
      </div>
      <h3 className="m-0 font-sans text-[19px] font-semibold leading-snug tracking-[-0.01em] text-ink">
        {title}
      </h3>
      <div className="mt-4 flex flex-1 flex-col gap-4">{children}</div>
      <div className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-muted">{footer}</div>
    </SpotlightCard>
  );
}

/** 第一个互动模块：证据判断题。选完给反馈，强调"收藏≠掌握"。 */
function EvidenceQuiz() {
  const options: ReadonlyArray<{ id: string; label: string; feedback: string; correct: boolean }> = [
    {
      id: "a",
      label: "具备",
      feedback: "把「收藏」当成「具备」会把未核实的材料写成结论。这一步不能签字。",
      correct: false,
    },
    {
      id: "b",
      label: "暂无法判断，需核实",
      feedback:
        "对。收藏只证明接触过资料，不能证明完成部署，也不能证明不会。当前材料不足以确认。",
      correct: true,
    },
    {
      id: "c",
      label: "确认不会",
      feedback: "收藏教程不构成「不会」的证据。没有反证时不能断言缺口，只能说待核实。",
      correct: false,
    },
  ];
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = options.find((option) => option.id === picked);
  return (
    <ExperimentCard
      step="01"
      title="第一关 · 你会把这项技能写进简历吗"
      footer={
        <p className="m-0">
          对应{" "}
          <a className={sourceLink} href={lessonHref("04")}>
            第 04 课 证据/线索/反证
          </a>{" "}
          ·{" "}
          <a className={sourceLink} href={lessonHref("08")}>
            第 08 课 带位置的证据
          </a>
        </p>
      }
    >
      <p className="m-0 text-sm leading-relaxed text-ink-2">
        材料：{demoStory.person}「2026 年 3 月收藏了 Kubernetes 从入门到部署教程」。能据此写「具备
        Kubernetes 上线经验」吗？
      </p>
      <div className="flex flex-col gap-2">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={picked === option.id}
            onClick={() => setPicked(option.id)}
            className={cn(
              "w-full rounded-xl border px-4 py-3 text-left text-sm font-medium leading-snug transition-[border-color,background-color,color] duration-200 ease-[var(--ease)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
              picked === option.id
                ? option.correct
                  ? "border-lime/50 bg-lime-soft text-ink"
                  : "border-danger/50 bg-danger-soft text-ink"
                : "border-line-strong bg-surface-2 text-ink-2 hover:border-brand-line hover:text-ink",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      {chosen && (
        <p
          role="status"
          className={cn(
            "m-0 rounded-xl border px-4 py-3 text-sm leading-relaxed",
            chosen.correct
              ? "border-lime/30 bg-lime-soft text-lime"
              : "border-warn/30 bg-warn-soft text-warn",
          )}
        >
          {chosen.feedback}
        </p>
      )}
    </ExperimentCard>
  );
}

/** 第二个互动模块：按当前公式实算的动态计分实验。 */
function ScoreExperiment() {
  const [haveDocker, setHaveDocker] = useState(false);
  const [havePostgres, setHavePostgres] = useState(false);
  const [haveMcp, setHaveMcp] = useState(false);
  const rows: Match[] = caseMatches.map((row) => {
    if (row.name === "Docker" && haveDocker) return { ...row, status: "strong" };
    if (row.name === "PostgreSQL" && havePostgres) return { ...row, status: "strong" };
    if (row.name === "MCP" && haveMcp) return { ...row, status: "strong" };
    return row;
  });
  const score = scoreCaseRequirements(rows);
  const additions = [
    { label: "补 Docker 充分证据", on: haveDocker, set: setHaveDocker },
    { label: "补 PostgreSQL 充分证据", on: havePostgres, set: setHavePostgres },
    { label: "补 MCP 充分证据", on: haveMcp, set: setHaveMcp },
  ];
  return (
    <ExperimentCard
      step="02"
      title="第二关 · 为什么是这个分数"
      footer={
        <p className="m-0">
          对应{" "}
          <a className={sourceLink} href={lessonHref("23")}>
            第 23 课 匹配分与四档
          </a>{" "}
          · 源码{" "}
          <a
            className={sourceLink}
            href="https://github.com/wenmo-yu/careerlens/blob/main/backend/app/services/jobs.py"
          >
            jobs.py
          </a>
        </p>
      }
    >
      <p className="m-0 text-sm leading-relaxed text-ink-2">
        基准分 <b className="font-mono text-ink">{caseScore}%</b>。勾选补充证据，看分数按当前公式{" "}
        <code className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[12px] text-ink-2">
          Σ(权重×支持度) / Σ权重
        </code>{" "}
        实时重算——不是预录数字。
      </p>
      <div className="flex flex-wrap gap-2">
        {additions.map((item) => (
          <label
            key={item.label}
            className="inline-flex cursor-pointer flex-row items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
          >
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-brand"
              checked={item.on}
              onChange={(event) => item.set(event.target.checked)}
            />
            {item.label}
          </label>
        ))}
      </div>
      <div
        role="status"
        className="flex items-center justify-between gap-4 rounded-xl border border-line bg-bg/60 px-4 py-4"
      >
        <span className="text-sm text-muted">当前证据支持度</span>
        <strong className="font-mono text-[38px] font-semibold leading-none tracking-[-0.03em] text-ink">
          {score}%
        </strong>
      </div>
      <p className="m-0 text-xs leading-relaxed text-muted">
        支持度：strong=1、partial=0.65、gap/unknown=0；必需权重 1、加分项 0.5。分数只表示「对这份
        JD 的证据覆盖度」，换一份 JD 完全不同，不能横向比人。
      </p>
    </ExperimentCard>
  );
}

/** 第三个互动模块：开发者视角，展示功能→课程→源码的映射。 */
function DeveloperView() {
  const [open, setOpen] = useState(false);
  const SOURCE_BASE = "https://github.com/wenmo-yu/careerlens/blob/main/";
  const mappings = [
    { feature: "证据支持度", lesson: "06 / 21", source: "api/routes/evidence.py", label: "evidence.py" },
    { feature: "岗位匹配计分", lesson: "22 / 23", source: "services/jobs.py", label: "jobs.py" },
    { feature: "学习排期", lesson: "24 / 25", source: "services/learning_path.py", label: "learning_path.py" },
    { feature: "Agent 工具调用", lesson: "28 / 31", source: "graph/career.py", label: "career.py" },
  ];
  return (
    <ExperimentCard
      step="03"
      title="第三关 · 开发者视角"
      footer={
        <p className="m-0">
          「查看实现原理」只是导航入口，不改变产品数据；源码链接指向公开仓库 main 分支。
        </p>
      }
    >
      <p className="m-0 text-sm leading-relaxed text-ink-2">
        同一个界面，普通用户看结果，开发者看实现。打开开关，查看每个功能对应的课程与源码。
      </p>
      <label className="inline-flex cursor-pointer flex-row items-center gap-2.5 self-start rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-sm font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink">
        <input
          type="checkbox"
          className="size-4 shrink-0 accent-brand"
          checked={open}
          onChange={(event) => setOpen(event.target.checked)}
        />
        开发者视角
      </label>
      {open && (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-surface-2/60 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                <th className="px-3 py-2.5 font-medium">你看到的功能</th>
                <th className="px-3 py-2.5 font-medium">课程</th>
                <th className="px-3 py-2.5 font-medium">源码</th>
              </tr>
            </thead>
            <tbody>
              {mappings.map((row) => (
                <tr key={row.feature} className="border-t border-line first:border-t-0">
                  <td className="px-3 py-2.5 text-ink-2">{row.feature}</td>
                  <td className="px-3 py-2.5">
                    <a className={sourceLink} href={lessonHref(row.lesson.split(" / ")[0])}>
                      第 {row.lesson} 课
                    </a>
                  </td>
                  <td className="px-3 py-2.5">
                    <a className={sourceLink} href={`${SOURCE_BASE}backend/app/${row.source}`}>
                      <code className="font-mono text-xs">{row.label}</code>
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ExperimentCard>
  );
}

/** 第四个互动模块：预录结构化事件回放，明确标注"模拟执行"。 */
function AgentReplay() {
  const events = [
    { seq: 1, type: "run.queued", detail: "问题入队，创建 Run", generation: 1 },
    { seq: 2, type: "run.started", detail: "Worker 领取，generation=1", generation: 1 },
    { seq: 3, type: "step.running", detail: "requirement_analyst：读取岗位要求", generation: 1 },
    { seq: 4, type: "step.running", detail: "retrieve_evidence：检索证据并核对引用", generation: 1 },
    { seq: 5, type: "run.succeeded", detail: "生成建议，写入终态", generation: 1 },
  ];
  const [revealed, setRevealed] = useState(1);
  return (
    <ExperimentCard
      step="04"
      title="第四关 · Agent 到底在哪里工作"
      footer={
        <p className="m-0">
          对应{" "}
          <a className={sourceLink} href={lessonHref("37")}>
            第 37 课 租约与 fencing
          </a>{" "}
          ·{" "}
          <a className={sourceLink} href={lessonHref("38")}>
            第 38 课 SSE 事件流
          </a>
        </p>
      }
    >
      <p className="m-0 text-sm leading-relaxed text-ink-2">
        「我适合申请这个岗位吗？」——右侧是执行过程。
        <b className="mx-0.5 rounded bg-brand-soft px-1.5 py-0.5 font-semibold text-brand">模拟执行</b>
        ：公开静态页用预录事件回放，不调用模型、不产生费用。
      </p>
      <Button
        variant="secondary"
        size="sm"
        className="self-start"
        onClick={() => setRevealed((n) => (n >= events.length ? 1 : n + 1))}
      >
        {revealed >= events.length ? (
          <>
            <RotateCcw aria-hidden="true" /> 重新回放
          </>
        ) : (
          <>
            播放下一步（{revealed}/{events.length}）
            <ArrowUpRight aria-hidden="true" />
          </>
        )}
      </Button>
      <ol className="m-0 grid list-none gap-2 p-0" aria-live="polite">
        {events.slice(0, revealed).map((event) => (
          <li
            key={event.seq}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-bg/60 px-3.5 py-2.5 text-xs"
          >
            <span className="font-mono text-[11px] text-brand">#{event.seq}</span>
            <code className="font-mono text-[11px] text-ink">{event.type}</code>
            <span className="text-ink-2">{event.detail}</span>
            <span className="ml-auto font-mono text-[10px] text-faint">gen={event.generation}</span>
          </li>
        ))}
      </ol>
    </ExperimentCard>
  );
}

export function DemoExperiments() {
  return (
    <div className="grid grid-cols-2 items-stretch gap-4">
      <EvidenceQuiz />
      <ScoreExperiment />
      <DeveloperView />
      <AgentReplay />
    </div>
  );
}
