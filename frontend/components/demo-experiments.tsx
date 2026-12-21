"use client";

import { useState } from "react";
import { caseMatches, caseScore, demoStory, scoreCaseRequirements } from "@/lib/demo-story";
import type { Match } from "@/lib/api";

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

/** 第一个互动模块：证据判断题。选完给反馈，强调"收藏≠掌握"。 */
function EvidenceQuiz() {
  const options: ReadonlyArray<{ id: string; label: string; feedback: string; correct: boolean }> = [
    { id: "a", label: "具备", feedback: "把「收藏」当成「具备」会把未核实的材料写成结论。这一步不能签字。", correct: false },
    { id: "b", label: "暂无法判断，需核实", feedback: "对。收藏只证明接触过资料，不能证明完成部署，也不能证明不会。当前材料不足以确认。", correct: true },
    { id: "c", label: "确认不会", feedback: "收藏教程不构成「不会」的证据。没有反证时不能断言缺口，只能说待核实。", correct: false },
  ];
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = options.find((option) => option.id === picked);
  return <section className="exp-card">
    <h3>第一关 · 你会把这项技能写进简历吗</h3>
    <p className="exp-question">材料：{demoStory.person}「2026 年 3 月收藏了 Kubernetes 从入门到部署教程」。能据此写「具备 Kubernetes 上线经验」吗？</p>
    <div className="exp-options">{options.map((option) => <button key={option.id}
      type="button" className={`exp-option${picked === option.id ? " picked" : ""}${option.correct ? " answer" : ""}`}
      onClick={() => setPicked(option.id)} aria-pressed={picked === option.id}>{option.label}</button>)}</div>
    {chosen && <p className={`exp-feedback${chosen.correct ? " good" : ""}`} role="status">{chosen.feedback}</p>}
    <p className="exp-source">对应 <a href={lessonHref("04")}>第 04 课 证据/线索/反证</a> · <a href={lessonHref("08")}>第 08 课 带位置的证据</a></p>
  </section>;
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
  return <section className="exp-card">
    <h3>第二关 · 为什么是这个分数</h3>
    <p className="exp-question">基准分 <b>{caseScore}%</b>。勾选补充证据，看分数按当前公式 <code>Σ(权重×支持度) / Σ权重</code> 实时重算——不是预录数字。</p>
    <div className="exp-toggles">{additions.map((item) => <label key={item.label} className="exp-toggle">
      <input type="checkbox" checked={item.on} onChange={(event) => item.set(event.target.checked)} /> {item.label}
    </label>)}</div>
    <div className="exp-score" role="status"><span>当前证据支持度</span><strong>{score}%</strong></div>
    <p className="exp-note">支持度：strong=1、partial=0.65、gap/unknown=0；必需权重 1、加分项 0.5。分数只表示「对这份 JD 的证据覆盖度」，换一份 JD 完全不同，不能横向比人。</p>
    <p className="exp-source">对应 <a href={lessonHref("23")}>第 23 课 匹配分与四档</a> · 源码 <a href="https://github.com/wenmo-yu/careerlens/blob/main/backend/app/services/jobs.py">jobs.py</a></p>
  </section>;
}

/** 第三个互动模块：开发者视角，展示功能→课程→源码的映射。 */
function DeveloperView() {
  const [open, setOpen] = useState(false);
  const SOURCE_BASE = "https://github.com/wenmo-yu/careerlens/blob/main/";
  const mappings = [
    { feature: "证据支持度", lesson: "06 / 21",
      source: "api/routes/evidence.py", label: "evidence.py" },
    { feature: "岗位匹配计分", lesson: "22 / 23",
      source: "services/jobs.py", label: "jobs.py" },
    { feature: "学习排期", lesson: "24 / 25",
      source: "services/learning_path.py", label: "learning_path.py" },
    { feature: "Agent 工具调用", lesson: "28 / 31",
      source: "graph/career.py", label: "career.py" },
  ];
  return <section className="exp-card">
    <h3>第三关 · 开发者视角</h3>
    <p className="exp-question">同一个界面，普通用户看结果，开发者看实现。打开开关，查看每个功能对应的课程与源码。</p>
    <label className="exp-toggle"><input type="checkbox" checked={open} onChange={(event) => setOpen(event.target.checked)} /> 开发者视角</label>
    {open && <table className="exp-map"><thead><tr><th>你看到的功能</th><th>课程</th><th>源码</th></tr></thead><tbody>
      {mappings.map((row) => <tr key={row.feature}>
        <td>{row.feature}</td>
        <td><a href={lessonHref(row.lesson.split(" / ")[0])}>第 {row.lesson} 课</a></td>
        <td><a href={`${SOURCE_BASE}backend/app/${row.source}`}><code>{row.label}</code></a></td>
      </tr>)}
    </tbody></table>}
    <p className="exp-note">「查看实现原理」只是导航入口，不改变产品数据；源码链接指向公开仓库 main 分支。</p>
  </section>;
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
  return <section className="exp-card">
    <h3>第四关 · Agent 到底在哪里工作</h3>
    <p className="exp-question">「我适合申请这个岗位吗？」——右侧是执行过程。<b className="exp-sim">模拟执行</b>：公开静态页用预录事件回放，不调用模型、不产生费用。</p>
    <button type="button" className="site-button site-button-outline" onClick={() => setRevealed((n) => n >= events.length ? 1 : n + 1)}>
      {revealed >= events.length ? "重新回放" : `播放下一步（${revealed}/${events.length}）`}
    </button>
    <ol className="exp-events">{events.slice(0, revealed).map((event) => <li key={event.seq}>
      <span className="exp-seq">#{event.seq}</span><code>{event.type}</code><span>{event.detail}</span><small>gen={event.generation}</small>
    </li>)}</ol>
    <p className="exp-source">对应 <a href={lessonHref("37")}>第 37 课 租约与 fencing</a> · <a href={lessonHref("38")}>第 38 课 SSE 事件流</a></p>
  </section>;
}

export function DemoExperiments() {
  return <div className="exp-grid">
    <EvidenceQuiz />
    <ScoreExperiment />
    <DeveloperView />
    <AgentReplay />
  </div>;
}
