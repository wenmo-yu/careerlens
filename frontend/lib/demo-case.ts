import { caseEvidenceExample, caseMatches, caseQuestions, caseScore, demoStory, scoreCaseRequirements } from "./demo-story";
import { demoTracking } from "./demo-tracking";
import type { AgentMessage, BackgroundRun, CareerGoal, CareerReport, EvidenceItem, JobApplication, LearningProgressEntry, LearningSchedule, ScheduleDraft, ProgressChanges, RuntimeCapabilities, RuntimeStatus, SavedJob, SavedJobComparison } from "./api";
/**
 * 虚构案例实操的完整预设数据集。
 *
 * 目标：用户点击“案例实操”后，在不调用后端、不调用大模型、不访问 GitHub 的前提下，
 * 能把工作台的全部功能从头到尾走一遍。所有页面读取到的都是同一份自洽数据，
 * 所有“运行 / 生成 / 导入”都返回预设输出。
 *
 * 本文件只在案例模式（sessionStorage 中 careerlens-demo-mode=1）下被 api.ts 使用。
 * 退出案例后不会残留任何状态到真实工作区。
 */

export type DemoStore = ReturnType<typeof createStore>;

const TODAY = "2026-12-01T09:20:00Z";
const EARLIER = "2026-11-24T08:40:00Z";

function createStore(userId: string) {
  const evidence: EvidenceItem[] = [
    {
      id: "ev-lc-01", user_id: userId, source_type: "self_statement", source_name: "个人自述 · 林澈",
      content: "我希望寻找 AI Agent 或 LLM 应用开发岗位。使用 Python、FastAPI 和 LangGraph 构建过多轮 Agent；使用 Qdrant 实现 RAG 检索，并通过 Docker 完成服务部署。熟悉 PostgreSQL、React 和 TypeScript。",
      content_type: "text/plain", created_at: TODAY,
      source_metadata: { environment: "个人自述", claim_strength: "self_report" },
    },
    {
      id: "ev-lc-02", user_id: userId, source_type: "resume", source_name: "linche-fictional-experience.md",
      content: "项目：RAG 检索服务。使用 FastAPI 搭建检索 API，Qdrant 存储向量，LangGraph 编排多轮问答，Evidence 引用可回查。职责：设计索引与召回流程，编写检索评测脚本。结果：在校内课程项目中完成 42 个查询的召回评测。",
      content_type: "text/markdown", created_at: TODAY,
      source_metadata: { environment: "课程项目", claim_strength: "project_evidence" },
    },
    {
      id: "ev-lc-03", user_id: userId, source_type: "document", source_name: "项目报告 · Agent 工作台",
      content: "多轮 Agent 工作台采用状态机管理会话，使用 PostgreSQL 持久化 Run / Step / Event，前端 React + TypeScript 展示任务树与审批面板。负责状态流转与事件面板实现。",
      content_type: "text/markdown", created_at: EARLIER,
      source_metadata: { environment: "课程项目", claim_strength: "project_evidence" },
    },
    {
      id: "ev-lc-04", user_id: userId, source_type: "public_link", source_name: "我提交的 RAG 检索 PR",
      content: "公开链接证据卡。标题：我提交的 RAG 检索 PR。说明：补齐 Qdrant 混合检索与证据引用回查。链接：https://github.com/linche-career/rag-demo/pull/1。",
      content_type: "text/plain", created_at: TODAY,
      source_metadata: { environment: "GitHub 公开内容", claim_strength: "self_report" },
    },
    {
      id: "ev-lc-05", user_id: userId, source_type: "github", source_name: "wenmo-yu/careerlens",
      content: "CareerLens 开源学习与使用项目。后端 Python / FastAPI / LangGraph / PostgreSQL，前端 Next.js / TypeScript，桌面端 Tauri 2。README 描述 Evidence → Profile → Match → Report 的证据链设计与本机运行方式。",
      content_type: "text/markdown", created_at: EARLIER,
      source_metadata: { environment: "开源项目", claim_strength: "project_evidence" },
    },
    {
      id: "ev-lc-06", user_id: userId, source_type: "document", source_name: "Docker 部署笔记",
      content: "使用 Dockerfile 与 docker compose 完成 FastAPI + PostgreSQL 的本地部署，编写健康检查与初始化脚本。",
      content_type: "text/markdown", created_at: EARLIER,
      source_metadata: { environment: "课程项目", claim_strength: "project_evidence" },
    },
    {
      id: "ev-lc-07", user_id: userId, source_type: "self_statement", source_name: "长期画像纠正",
      content: "我确认可以用 Docker 完成服务部署，但尚未掌握 Kubernetes。",
      content_type: "text/plain", created_at: TODAY,
      source_metadata: { environment: "用户确认", claim_strength: "confirmed" },
    },
    {
      id: "ev-lc-08", user_id: userId, source_type: "github", source_name: "linche-career/rag-demo",
      content: "Python · Qdrant · FastAPI。README 描述索引、召回与证据引用回查流程。",
      content_type: "text/markdown", created_at: EARLIER,
      source_metadata: { environment: "GitHub 公开内容", claim_strength: "project_evidence" },
    },
    {
      id: "ev-lc-09", user_id: userId, source_type: "bilibili_export", source_name: "B站导出 · 技术视频收藏",
      content: "收藏：LangGraph 多轮 Agent 实战、Qdrant 混合检索入门、FastAPI 项目结构。观看时长集中在 Agent 与检索主题。",
      content_type: "application/json", created_at: EARLIER,
      source_metadata: { environment: "B站导出", claim_strength: "preference_signal", platform: "bilibili" },
    },
    {
      id: "ev-lc-10", user_id: userId, source_type: "weibo_export", source_name: "微博导出 · 技术动态",
      content: "发布：完成 RAG 检索服务的召回评测，42 条查询有引用回查。转发：Agent 状态机与工具调用边界讨论。",
      content_type: "text/csv", created_at: EARLIER,
      source_metadata: { environment: "微博导出", claim_strength: "self_report", platform: "weibo" },
    },
    {
      id: "ev-lc-11", user_id: userId, source_type: "browser_capture", source_name: "浏览器采集 · 掘金/CSDN",
      content: "发布文章：用 Qdrant 做可回查的 RAG；收藏：LangGraph 状态流转、FastAPI 部署实践。发布内容按自报处理，收藏仅作兴趣线索。",
      content_type: "application/json", created_at: EARLIER,
      source_metadata: { environment: "浏览器采集", claim_strength: "preference_signal", platform: "juejin" },
    },
    {
      id: "ev-lc-12", user_id: userId, source_type: "resume", source_name: "简历 · 林澈（虚构）",
      content: "教育：计算机科学与技术本科。实习：校内实验室 Agent 工作台开发。项目：RAG 检索服务、Agent 状态机。技能：Python、FastAPI、LangGraph、Qdrant、PostgreSQL、Docker、React、TypeScript。",
      content_type: "text/markdown", created_at: TODAY,
      source_metadata: { environment: "简历", claim_strength: "self_report" },
    },
    {
      id: "ev-lc-13", user_id: userId, source_type: "assessment", source_name: "性格测评 · RIASEC 兴趣倾向",
      content: "研究型 I 0.91、现实型 R 0.82、艺术型 A 0.45。偏好分析、拆解问题与动手搭建工具；适合技术实践与检索分析类任务。",
      content_type: "application/json", created_at: EARLIER,
      source_metadata: { environment: "性格测评", claim_strength: "self_report", instrument: "riasec" },
    },
    {
      id: "ev-lc-14", user_id: userId, source_type: "document", source_name: "工作记录 · 实验室周报",
      content: "第 1–8 周：完成 Agent 工作台状态机重构，Run / Step / Event 持久化到 PostgreSQL；前端审批面板上线；每周同步进度并复盘。",
      content_type: "text/markdown", created_at: EARLIER,
      source_metadata: { environment: "工作记录", claim_strength: "project_evidence" },
    },
  ];

  const profile = {
    user_id: userId,
    count: 15,
    freshness: {
      status: "current" as const, evidence_revision: 8, profile_revision: 8,
      built_from_evidence_revision: 8,
    },
    items: [
      { id: "pi-01", user_id: userId, category: "skill", name: "Python", level: 5, confidence: 0.96, evidence_ids: ["ev-lc-01", "ev-lc-02", "ev-lc-05"], details: { source: "extraction" } },
      { id: "pi-02", user_id: userId, category: "skill", name: "FastAPI", level: 4, confidence: 0.94, evidence_ids: ["ev-lc-01", "ev-lc-02", "ev-lc-06"], details: { source: "extraction" } },
      { id: "pi-03", user_id: userId, category: "skill", name: "LangGraph", level: 4, confidence: 0.93, evidence_ids: ["ev-lc-01", "ev-lc-02", "ev-lc-03"], details: { source: "extraction" } },
      { id: "pi-04", user_id: userId, category: "skill", name: "RAG 检索", level: 4, confidence: 0.95, evidence_ids: ["ev-lc-01", "ev-lc-02", "ev-lc-04"], details: { source: "extraction" } },
      { id: "pi-05", user_id: userId, category: "skill", name: "Qdrant", level: 4, confidence: 0.91, evidence_ids: ["ev-lc-01", "ev-lc-02", "ev-lc-08"], details: { source: "extraction" } },
      { id: "pi-06", user_id: userId, category: "skill", name: "Docker", level: 4, confidence: 0.92, evidence_ids: ["ev-lc-01", "ev-lc-06", "ev-lc-07"], details: { source: "confirmed_user_update" } },
      { id: "pi-07", user_id: userId, category: "skill", name: "PostgreSQL", level: 4, confidence: 0.93, evidence_ids: ["ev-lc-01", "ev-lc-03", "ev-lc-06"], details: { source: "extraction" } },
      { id: "pi-08", user_id: userId, category: "skill", name: "React", level: 3, confidence: 0.9, evidence_ids: ["ev-lc-01", "ev-lc-03"], details: { source: "extraction" } },
      { id: "pi-09", user_id: userId, category: "skill", name: "TypeScript", level: 3, confidence: 0.9, evidence_ids: ["ev-lc-01", "ev-lc-03"], details: { source: "extraction" } },
      { id: "pi-10", user_id: userId, category: "skill", name: "Agent 状态机", level: 4, confidence: 0.9, evidence_ids: ["ev-lc-02", "ev-lc-03"], details: { source: "extraction" } },
      { id: "pi-11", user_id: userId, category: "skill", name: "检索评测", level: 3, confidence: 0.88, evidence_ids: ["ev-lc-02", "ev-lc-08"], details: { source: "extraction" } },
      { id: "pi-12", user_id: userId, category: "target_role", name: "AI Agent 开发实习生", level: 4, confidence: 0.9, evidence_ids: ["ev-lc-01", "ev-lc-02"], details: {} },
      { id: "pi-13", user_id: userId, category: "project", name: "RAG 检索服务", level: 4, confidence: 0.94, evidence_ids: ["ev-lc-02", "ev-lc-04"], details: {} },
      { id: "pi-14", user_id: userId, category: "project", name: "多轮 Agent 工作台", level: 4, confidence: 0.92, evidence_ids: ["ev-lc-03", "ev-lc-05"], details: {} },
      { id: "pi-15", user_id: userId, category: "education", name: "计算机专业本科", level: 4, confidence: 0.9, evidence_ids: ["ev-lc-01"], details: {} },
    ],
  };

  const overview = {
    user_id: userId, evidence_count: evidence.length, source_document_count: 4,
    readable_evidence_count: evidence.length, profile_item_count: profile.count,
    confirmed_item_count: 2, self_report_item_count: 3,
    coverage: {
      supported: profile.items.filter((item) => item.evidence_ids.length > 1).length,
      weak: profile.items.filter((item) => item.evidence_ids.length === 1).length,
      missing: profile.items.filter((item) => !item.evidence_ids.length).length,
    },
    by_category: Object.fromEntries([...new Set(profile.items.map((item) => item.category))]
      .map((category) => [category, profile.items.filter((item) => item.category === category).length])),
    assessments: [{ instrument: "riasec", title: "兴趣取向量表", version: "1.0", code: "IR", taken_at: EARLIER, note: "已完成" }],
    generated_at: TODAY,
    methodology: "画像条目来自已确认的证据，可信度只分高/中/低，用于排序和补证提醒，不是能力概率。",
  };

  const analysis = {
    id: "demo-analysis-01", user_id: userId, title: String(demoStory.role),
    jd_text: String(demoStory.jd),
    score: caseScore, score_applicable: true, skill_match_score: caseScore,
    availability: {
      id: "demo-analysis-01", saved_job_id: null, freshness: "current" as const,
      freshness_reasons: [], source_status: "unlinked" as const,
      capabilities: {
        view_history: true, generate_current_report: true, use_as_current_job: false,
      },
      analysis_schema_version: 1,
    },
    matches: caseMatches,
    gaps: caseMatches.filter((row) => row.status === "gap"),
    learning_path: [
      { stage: 1, skill: "PostgreSQL", weeks: 2, start_week: 1, estimated_hours: 8, goal: "复现一次查询并保存执行计划。", deliverables: ["SQL 示例", "查询计划对照"] },
      { stage: 2, skill: "Kubernetes 基础", weeks: 3, start_week: 3, estimated_hours: 12, current_level: 1, goal: "掌握 Deployment、Service 与本地集群部署流程。", deliverables: ["minikube 部署记录", "部署排障笔记"] },
      { stage: 3, skill: "Docker", weeks: 2, start_week: 6, estimated_hours: 8, goal: "交付可复跑的容器构建和启动说明。", deliverables: ["Dockerfile", "本地运行与验证记录"] },
    ],
    report: {
      summary: "多数必需能力有可回查证据支撑，Docker 与 PostgreSQL 证据较弱；Kubernetes 已由用户确认尚未掌握。",
      recommendation: "可以准备同类岗位。先核实 MCP 经历，并安排 Kubernetes 部署练习。",
      claim_policy: "只使用 Evidence 支持的事实；未确认项标为待核实，不推断能力。",
      required_gap_count: 0, required_unknown_count: 0, weekly_hours: 4,
      self_assessment: { education: "bachelor", confirmed_gaps: ["Kubernetes"] },
      unplanned_gaps: [],
      match_coverage: {
        assessed_groups: caseMatches.filter(({ status }) => status === "strong" || status === "partial").length,
        total_skill_groups: caseMatches.length,
        coverage: 7 / caseMatches.length,
        qualification_checks: [],
      },
      group_results: caseMatches.map(({ id, priority, status }) => ({ id: id!, priority, status, scorable: true })),
    },
  };

  const secondMatches = caseMatches.filter(({ name }) => ["Python", "FastAPI", "RAG", "PostgreSQL", "Docker"].includes(name));
  const secondScore = scoreCaseRequirements(secondMatches);
  const analysis2: typeof analysis = {
    ...analysis, id: "demo-analysis-02", title: "LLM 应用开发实习",
    availability: {
      ...analysis.availability, id: "demo-analysis-02",
    },
    jd_text: "要求熟悉 Python、FastAPI、RAG、PostgreSQL 和 Docker，能完成应用部署。",
    matches: secondMatches, gaps: [], score: secondScore, skill_match_score: secondScore,
    learning_path: analysis.learning_path.filter(({ skill }) => skill !== "Kubernetes 基础")
      .map((step, index) => ({ ...step, stage: index + 1, start_week: index * 2 + 1 })),
    report: { ...analysis.report, self_assessment: { ...analysis.report.self_assessment, confirmed_gaps: [] },
      recommendation: "优先补上数据库查询与容器部署的可回查材料。",
      group_results: analysis.report.group_results.filter((group) => secondMatches.some((row) => row.id === group.id)),
      match_coverage: { assessed_groups: 5, total_skill_groups: 5, coverage: 1, qualification_checks: [] },
    },
  };

  const report: CareerReport = {
    id: "demo-report-01", user_id: userId, job_analysis_id: analysis.id, version: 2,
    title: "从经历到决定：AI Agent 开发方向职业报告",
    content: {
      executive_summary: "15 项画像、14 条跨 8 类来源的证据支撑了 AI Agent 开发方向：Python、RAG、LangGraph、FastAPI 为强证据；Kubernetes 已确认未掌握、MCP 待核实。推荐以 Agent 应用开发为主方向投递，同时核实 MCP 经历，并用计划中的练习补充数据库和部署证据。",
      interview_pitch: "我用 FastAPI 与 Qdrant 做过可回查的检索流程，并用 LangGraph 编排多轮问答；在 Agent 工作台里负责 Run / Step / Event 状态与审批面板。42 条查询里每条结论都能回到 Evidence 原文。",
      claim_policy: "只使用 Evidence 支持的事实；未确认项标为待核实，不推断能力。",
      core_capabilities: [
        { name: "Python", category: "skill", level: 5, confidence: 0.96, evidence_ids: ["ev-lc-01", "ev-lc-02", "ev-lc-05"] },
        { name: "RAG 检索", category: "skill", level: 4, confidence: 0.95, evidence_ids: ["ev-lc-01", "ev-lc-02", "ev-lc-04"] },
        { name: "FastAPI", category: "skill", level: 4, confidence: 0.94, evidence_ids: ["ev-lc-01", "ev-lc-02", "ev-lc-06"] },
        { name: "LangGraph", category: "skill", level: 4, confidence: 0.93, evidence_ids: ["ev-lc-01", "ev-lc-02", "ev-lc-03"] },
        { name: "Docker", category: "skill", level: 4, confidence: 0.92, evidence_ids: ["ev-lc-01", "ev-lc-06", "ev-lc-07"] },
        { name: "PostgreSQL", category: "skill", level: 4, confidence: 0.93, evidence_ids: ["ev-lc-01", "ev-lc-03", "ev-lc-14"] },
        { name: "Agent 状态机", category: "skill", level: 4, confidence: 0.9, evidence_ids: ["ev-lc-02", "ev-lc-03", "ev-lc-14"] },
        { name: "检索评测", category: "skill", level: 3, confidence: 0.88, evidence_ids: ["ev-lc-02", "ev-lc-08"] },
      ],
      evidence_catalog: evidence.map((item) => ({ id: item.id, source_type: item.source_type, source_name: item.source_name })),
      career_direction: { primary_role: demoStory.role, match_score: caseScore, recommendation: analysis.report.recommendation },
      job_matching: analysis.matches,
      skill_gaps: analysis.gaps,
      learning_path: analysis.learning_path,
      action_plan: [
        "核对 MCP 工具是否有可引用的实际成果",
        ...analysis.learning_path.map((step) => step.goal),
      ],
      self_exploration: [{ instrument: "riasec", version: "1.0", scores: { R: 0.82, I: 0.91 } }],
      referenced_evidence_ids: evidence.map((item) => item.id),
    },
    markdown: "",
    model_diagnostics: { provider: "demo", model: "case-fixture", fallback: false },
    is_stale: false, created_at: TODAY,
  };

  report.markdown = formatCaseReport(report);

  const savedJobs: SavedJob[] = [
    { id: "sj-01", title: "AI Agent 开发实习生", jd_text: analysis.jd_text, source_type: "manual", source_url: null, notes: "每周可投入 4 小时", created_at: TODAY, revision: "1" },
    { id: "sj-02", title: analysis2.title, jd_text: analysis2.jd_text, source_type: "manual", source_url: null, notes: "", created_at: EARLIER, revision: "1" },
    { id: "sj-03", title: "后端开发实习（Python）", jd_text: "要求 Python、FastAPI、PostgreSQL、Docker；有项目经验优先。", source_type: "manual", source_url: null, notes: "", created_at: EARLIER, revision: "1" },
  ];

  const jobHistory = {
    items: [
      { id: "demo-analysis-01", title: "AI Agent 开发实习生", created_at: TODAY, freshness: "current" as const },
      { id: "demo-analysis-02", title: "LLM 应用开发实习", created_at: EARLIER, freshness: "historical" as const },
    ],
    has_more: false,
  };

  const courses = [
    { course_id: "c-mcp", title: "MCP 最小服务实践", skill: "MCP", level: "beginner", format: "tutorial", provider: "CareerLens", estimated_hours: 8, cost: "free", prerequisites: ["Python"], url: "https://wenmo-yu.github.io/careerlens/", license: "MIT", language: "zh-CN", last_checked_at: "2026-11-25", alternative_ids: [], verification: "本地案例课程" },
    { course_id: "c-k8s", title: "Kubernetes 基础部署", skill: "Kubernetes", level: "beginner", format: "tutorial", provider: "CareerLens", estimated_hours: 12, cost: "free", prerequisites: ["Docker"], url: "https://wenmo-yu.github.io/careerlens/", license: "MIT", language: "zh-CN", last_checked_at: "2026-11-25", alternative_ids: [], verification: "本地案例课程" },
    { course_id: "c-eval", title: "RAG 检索评测", skill: "检索评测", level: "intermediate", format: "exercise", provider: "CareerLens", estimated_hours: 8, cost: "free", prerequisites: ["RAG"], url: "https://wenmo-yu.github.io/careerlens/", license: "MIT", language: "zh-CN", last_checked_at: "2026-11-25", alternative_ids: [], verification: "本地案例课程" },
  ];

  const roleSuggestions = [
    { role_id: "r-agent", name: "AI Agent 应用开发", family: "软件工程 / 智能应用", matched_required: ["Python", "LangGraph", "RAG"], matched_nice_to_have: ["Docker"], gaps: ["MCP"], evidence_ids: ["ev-lc-01", "ev-lc-02"], reason: "有多轮 Agent 与检索证据，MCP 仍需补。", typical_tasks: ["编排多轮任务", "接入检索工具"], growth_path: ["补齐工具调用边界", "做完整 Agent 应用"], source_note: "本地教学模板", coverage: 0.86 },
    { role_id: "r-backend", name: "Python 后端开发", family: "软件工程 / 服务端", matched_required: ["Python", "FastAPI", "PostgreSQL"], matched_nice_to_have: ["Docker"], gaps: ["Kubernetes"], evidence_ids: ["ev-lc-02", "ev-lc-06"], reason: "服务与部署证据明确，Kubernetes 待补。", typical_tasks: ["设计 API", "维护数据库"], growth_path: ["补部署实践"], source_note: "本地教学模板", coverage: 0.82 },
  ];

  const chat = {
    thread_id: "demo-thread-01", intent: "evidence_explanation",
    answer: "现有证据支持你适合 Agent 应用开发：RAG 检索服务项目（ev-lc-02）里你用 FastAPI、Qdrant 与 LangGraph 完成了可回查的多轮问答；Agent 工作台项目（ev-lc-03）里你负责状态流转与事件面板。MCP 目前待核实，Kubernetes 则是林澈确认需要补齐的缺口。",
    evidence: [
      { source_kind: "rag" as const, evidence_id: "ev-lc-02", score: 0.94, source_name: "linche-fictional-experience.md", content: "使用 FastAPI 搭建检索 API，Qdrant 存储向量，LangGraph 编排多轮问答。", rerank_score: 0.96, retrieval_method: "vector" },
      { source_kind: "rag" as const, evidence_id: "ev-lc-03", score: 0.89, source_name: "项目报告 · Agent 工作台", content: "使用 PostgreSQL 持久化 Run / Step / Event，前端展示任务树与审批面板。", rerank_score: 0.91, retrieval_method: "vector" },
    ],
    retrieval: { mode: "rag" as const, backend: "local", fusion: "rrf", reranker: "case-fixture", fallback: false },
    model: { provider: "demo", model: "case-fixture", fallback: false },
    messages: [
      { role: "user", content: "为什么认为我适合 Agent 开发？", created_at: TODAY },
      { role: "assistant", content: "现有证据支持你适合 Agent 应用开发：RAG 检索服务项目（ev-lc-02）里你用 FastAPI、Qdrant 与 LangGraph 完成了可回查的多轮问答；Agent 工作台项目（ev-lc-03）里你负责状态流转与事件面板。MCP 目前待核实，Kubernetes 则是林澈确认需要补齐的缺口。", intent: "evidence_explanation", created_at: TODAY },
    ],
  };

  const wikiPage = {
    id: "wiki-demo-01", slug: "topic-rag-evidence", title: "RAG 检索证据专题", version: 1,
    content: "# RAG 检索证据专题\n\n- 项目证据：ev-lc-02、ev-lc-08\n- 结论：使用 Qdrant 与 FastAPI 完成检索流程，引用可回查。",
    chunk_refs: ["ev-lc-02", "ev-lc-08"],
  };

  const runs: BackgroundRun[] = [
    { id: "run-demo-01", user_id: userId, operation: "job_analysis" as const, status: "succeeded" as const, confirmation: "none", attempts: 1, event_seq: 5, error_code: null, result: { job_analysis_id: "demo-analysis-01" }, created_at: TODAY },
    { id: "run-demo-02", user_id: userId, operation: "report" as const, status: "succeeded" as const, confirmation: "none", attempts: 1, event_seq: 4, error_code: null, result: { report_id: "demo-report-01" }, created_at: TODAY },
    { id: "run-demo-03", user_id: userId, operation: "wiki_compile" as const, status: "succeeded" as const, confirmation: "none", attempts: 1, event_seq: 4, error_code: null, result: { wiki_slug: "topic-rag-evidence" }, created_at: EARLIER },
    { id: "run-demo-04", user_id: userId, operation: "file_import" as const, status: "succeeded" as const, confirmation: "none", attempts: 1, event_seq: 3, error_code: null, result: { count: 1, parse_status: "completed", readable_count: 1, ocr_pending_count: 0, duplicate_count: 0, warnings: [], evidence_ids: ["ev-lc-02"] }, created_at: EARLIER },
    { id: "run-demo-05", user_id: userId, operation: "wiki_compile" as const, status: "waiting_confirmation" as const, confirmation: "pending", attempts: 0, event_seq: 1, error_code: null, result: null, created_at: EARLIER },
  ];

  const evaluation = {
    id: "eval-demo-01", dataset_name: "dev-benchmark · 标准集",
    profile_extraction_f1: 0.91, evidence_recall_at_k: 0.88,
    supported_claim_rate: 0.95, requirement_matching_f1: 0.87,
    metrics: { case_count: 24, query_count: 42, claim_count: 36, recall_k: 5 },
    details: { regression: { status: "passed" as const, minimums: { profile_extraction_f1: 0.8 }, failures: [] } },
    created_at: TODAY,
  };

  const telemetry = {
    scope: "process_recent" as const, window_size: 100, request_count: 42,
    success_rate: 0.98, average_latency_ms: 126, p95_latency_ms: 340,
    prompt_tokens: 18420, completion_tokens: 6210, estimated_cost_usd: 0.0124,
    pricing_status: "configured" as const, status_counts: { succeeded: 41, failed: 1 },
    providers: { demo: 42 },
  };

  const viewPreferences: {
    mode: string; mode_label: string;
    available_modes: Array<{ key: string; label: string }>;
    modules: Record<string, boolean>; note: string;
  } = {
    mode: "job_sprint", mode_label: "求职冲刺",
    available_modes: [
      { key: "job_sprint", label: "求职冲刺" }, { key: "career_change", label: "转行探索" },
      { key: "capability", label: "能力盘点" }, { key: "study", label: "学习计划" },
      { key: "minimal", label: "极简模式" },
    ],
    modules: { skill_matrix: true, experience_timeline: true, interest: true, target_role: true, evidence_health: true, work_values: false, constraints: false, custom_dimensions: false, learning_progress: false, interview_stories: true },
    note: "模式只改展示和推荐软排序，不改事实、证据或匹配分。",
  };

  const interviewStories: Array<{
    id: string; key: string; title: string; situation?: string; task?: string;
    action?: string; result?: string; status: string; evidence_ids: string[];
  }> = [
    { id: "story-01", key: "story-rag", title: "搭建可回查的 RAG 检索流程", situation: "课程项目需要让问答结论可追溯。", task: "负责检索 API 与引用回查。", action: "用 FastAPI 暴露检索接口，Qdrant 存向量，LangGraph 编排多轮问答。", result: "42 条查询完成召回评测，每条结论都有 Evidence ID。", status: "supported", evidence_ids: ["ev-lc-02"] },
    { id: "story-02", key: "story-agent", title: "实现 Agent 工作台状态流转", situation: "工作台需要展示后台任务进度。", task: "实现 Run / Step / Event 状态与审批面板。", action: "用 PostgreSQL 持久化事件，前端渲染任务树。", result: "会话、审批和事件在同一界面可回查。", status: "supported", evidence_ids: ["ev-lc-03"] },
  ];

  const dossier = {
    revision: 3,
    basic_info: { name: "林澈", headline: "计算机专业学生 · AI Agent 应用开发", city: "上海", email: "linche@example.com", phone: "138-0000-0000", website: "https://github.com/linche-career" },
    section_states: { education: "provided", project: "provided", work: "none", internship: "provided", award: "not_provided", research: "not_provided", skill: "provided", certificate: "not_provided", volunteering: "not_provided" },
    entries: [
      { id: "ent-01", section: "project" as const, title: "RAG 检索服务", organization: "课程项目", role: "后端与检索", period: "2025-09 至 2026-01", status: "已完成", url: "https://github.com/linche-career/rag-demo", skills: ["Python", "FastAPI", "Qdrant", "LangGraph"], bullets: ["用 FastAPI 搭建检索 API", "用 Qdrant 存储向量并实现引用回查", "完成 42 条查询的召回评测"], source_refs: ["ev-lc-02"] },
      { id: "ent-02", section: "internship" as const, title: "Agent 工作台开发", organization: "校内实验室", role: "实习开发", period: "2026-02 至 2026-06", status: "已完成", url: null, skills: ["React", "TypeScript", "PostgreSQL"], bullets: ["实现 Run / Step / Event 状态面板", "完成写工具审批的前端流程"], source_refs: ["ev-lc-03"] },
      { id: "ent-04", section: "internship" as const, title: "AI 应用开发实习", organization: "云帆科技", role: "智能文档组实习开发", period: "2026-03 至 2026-06", status: "已完成", url: null, skills: ["Python", "FastAPI", "Qdrant"], bullets: ["参与内部知识库检索接口开发", "整理 42 条查询评测集并核对引用原文", "补齐分页、错误码与日志字段"], source_refs: ["ev-lc-02"] },
      { id: "ent-05", section: "project" as const, title: "课程知识库问答助手", organization: "独立项目", role: "全栈开发", period: "2025-04 至 2025-07", status: "已完成", url: null, skills: ["Python", "RAG 检索"], bullets: ["对课程讲义做结构化切块与去重", "设计基于引用 ID 的回答校验"], source_refs: ["ev-lc-02"] },
      { id: "ent-03", section: "education" as const, title: "计算机科学与技术本科", organization: "示例大学", role: "学生", period: "2022-09 至 2026-06", status: "在读", url: null, skills: ["Python", "数据结构"], bullets: ["完成数据库与 Web 开发课程"], source_refs: ["ev-lc-01"] },
    ],
  };

  const documentVersions = [
    {
      id: "docv-01", document_id: "doc-resume", version: 2, kind: "resume" as const,
      dossier_revision: 3,
      input_snapshot: { kind: "resume" as const, entry_ids: ["ent-01", "ent-02", "ent-03", "ent-04", "ent-05"], language: "zh-CN" as const, purpose: "AI Agent 开发实习生", max_chars: 2400, analysis_id: "demo-analysis-01" },
      content: { title: "林澈 · 个人简历", sections: [
        { heading: "基本信息", lines: [
          "林澈 · 上海 · linche@example.com · 138-0000-0000",
          "计算机科学与技术本科 · 2026 届 · https://github.com/linche-career",
        ], visible: true },
        { heading: "求职意向", lines: [
          "AI Agent 开发实习生 / LLM 应用开发实习 · 可每周投入 4 小时",
          `证据支持匹配：${demoStory.role} ${caseScore}%`,
        ], visible: true },
        { heading: "教育经历", lines: [
          "计算机科学与技术本科 · 示例大学 · 2022-09 至 2026-06（在读）",
          "课程：数据库系统、Web 开发、数据结构；完成 RAG 与 Agent 相关课程项目。",
        ], visible: true },
        { heading: "实习经历", lines: [
          "云帆科技 · 智能文档组｜AI 应用开发实习生｜2026.03 – 2026.06",
          "· 参与内部知识库检索接口开发，将文档解析、切块与向量索引串成可回查的服务链路。",
          "· 协助整理 42 条真实查询的评测集，逐条核对召回结果与引用原文，定位并修复 3 类误召回。",
          "· 为检索接口补齐分页、错误码与日志字段，配合后端完成一次灰度发布。",
          "校内智能体实验室｜开发实习生｜2025.11 – 2026.02",
          "· 把 Run / Step / Event 落到 PostgreSQL，前端用 React + TypeScript 把任务树、审批和消息收进同一视图。",
          "· 参与设计写工具审批流程，确保每次自动操作都能被追踪和回查。",
        ], visible: true },
        { heading: "项目经历", lines: [
          "RAG 检索服务｜课程项目 · 后端与检索｜2025.09 – 2026.01",
          "· 用 FastAPI 设计检索接口，Qdrant 管理向量索引，LangGraph 编排多轮问答，让每条回答都能回到原文。",
          "· 设计并跑完 42 条查询的评测集，逐条核对召回与引用准确，沉淀成可复用的检索评测脚本。",
          "· 项目开源：github.com/linche-career/rag-demo",
          "课程知识库问答助手｜独立项目｜2025.04 – 2025.07",
          "· 对课程讲义做结构化切块与去重，建立带来源定位的本地索引，支持按章节回查原文。",
          "· 设计基于引用 ID 的回答校验，过滤无来源结论，整理成 12 页课程演示文档。",
        ], visible: true },
        { heading: "专业技能", lines: [
          "核心：Python · FastAPI · LangGraph · RAG 检索 · Qdrant · PostgreSQL",
          "熟悉：React · TypeScript · Docker · 检索评测",
        ], visible: true },
        { heading: "自我探索", lines: [
          "RIASEC 兴趣测评显示研究型与动手倾向较突出，与检索和 Agent 工程方向一致。",
        ], visible: true },
      ] },
      created_at: TODAY,
    },
    {
      id: "docv-02", document_id: "doc-intro", version: 1, kind: "interview_intro" as const,
      dossier_revision: 3,
      input_snapshot: { kind: "interview_intro" as const, entry_ids: ["ent-01", "ent-02"], language: "zh-CN" as const, purpose: "AI Agent 开发实习生面试自我介绍", max_chars: 600, analysis_id: "demo-analysis-01" },
      content: { title: "林澈 · 面试自我介绍", sections: [
        { heading: "60 秒版本", lines: [
          "我是林澈，计算机专业本科在读，主要做 Python 后端与 AI Agent 应用。",
          "在 RAG 检索服务项目里，我用 FastAPI、Qdrant 和 LangGraph 搭了一条可回查的问答流程，42 条查询的每条结论都能回到原文。",
          "在实验室的 Agent 工作台里，我负责 Run / Step / Event 状态与审批面板。",
          "我最近在补 MCP 工具调用和 Kubernetes 部署，希望有机会把 Agent 应用做得更完整。",
        ], visible: true },
        { heading: "证据边界", lines: [
          "以上经历均来自档案中已确认的条目；Kubernetes 明确为未掌握，MCP 为待核实。",
        ], visible: true },
      ] },
      created_at: TODAY,
    },
  ];

  const assessmentResults = [
    { id: "assess-01", instrument: "riasec", version: "1.0", taken_at: EARLIER, source: "case", result: {
      scoring_type: "interest", code: "IR", code_label: "研究型 + 现实型", scores: [
        { key: "R", label: "现实型", score: 82, strength: 0.82, description: "偏好动手实现与工具构建。" },
        { key: "I", label: "研究型", score: 91, strength: 0.91, description: "偏好分析与问题拆解。" },
        { key: "A", label: "艺术型", score: 45, strength: 0.45 },
      ], hints: ["适合技术实践与检索分析类任务。"], completeness: 1, answered_count: 12, item_count: 12,
      methodology: "这是林澈案例附带的示例记录。", disclaimer: "不写入事实画像，不用于岗位匹配排序。",
      license: { items: "兴趣倾向自陈", license: "教学用途", attribution: "CareerLens", not_used: [] },
      instrument_title: "兴趣取向量表", instrument_version: "1.0",
    } },
  ];

  const assessmentInstruments = [
    { instrument_id: "riasec", version: "1.0", title: "兴趣取向练习", subtitle: "两道体验题", estimated_minutes: 1, item_count: 2, scoring_type: "interest" as const, license_summary: "教学用途", disclaimer: "只用于练习查看结果。" },
  ];

  const assessmentInstrument = {
    ...assessmentInstruments[0], construct: "案例演示：兴趣倾向自陈",
    response_scale: { min: 1, max: 5, labels: ["很不符合", "不太符合", "一般", "比较符合", "非常符合"], prompt: "请选择符合程度" },
    license: { items: "兴趣倾向自陈", license: "教学用途", attribution: "CareerLens", not_used: [] },
    dimensions: [
      { key: "R", label: "现实型", description: "动手与工具", poles: [{ key: "R", label: "现实型" }, { key: "I", label: "研究型" }] },
      { key: "I", label: "研究型", description: "分析与探索" },
    ],
    items: [
      { id: "q1", text: "我喜欢动手搭建可运行的工具。", dimension: "R" },
      { id: "q2", text: "我喜欢分析数据找出原因。", dimension: "I" },
    ],
  };

  const auditEvents = [
    { id: "audit-01", action: "profile.rebuild", resource_type: "profile", resource_id: "demo-profile", details: {}, created_at: TODAY },
    { id: "audit-02", action: "job.analyze", resource_type: "analysis", resource_id: "demo-analysis-01", details: {}, created_at: TODAY },
    { id: "audit-03", action: "report.generate", resource_type: "report", resource_id: "demo-report-01", details: {}, created_at: TODAY },
  ];

  const proposal: {
    id: string; user_id: string; message: string;
    changes: Array<{ action: 'upsert' | 'remove'; category: string; name: string; level: number; confidence: number }>;
    status: 'pending' | 'approved' | 'rejected'; created_at: string; resolved_at: string | null;
  } = {
    id: "proposal-demo-01", user_id: userId,
    message: "我确认可以用 Docker 完成服务部署，但尚未掌握 Kubernetes。",
    changes: [{ action: "upsert" as const, category: "skill", name: "Docker", level: 4, confidence: 0.92 }],
    status: "pending" as const, created_at: TODAY, resolved_at: null,
  };

  const sources = [
    { key: "file", label: "上传文件", auth_level: "A" as const, auth_label: "用户主动提供", formats: ["PDF", "DOCX", "TXT", "MD", "CSV"], endpoint: "/evidence/file", available: true, evidence_kind: "文档证据", note: "支持本地文件与导出文件。" },
    { key: "public_link", label: "公开链接证据卡", auth_level: "A" as const, auth_label: "用户主动提供", formats: ["URL"], endpoint: "/connectors/public-link/import", available: true, evidence_kind: "自报链接", note: "系统不访问链接。" },
    { key: "github", label: "GitHub 仓库", auth_level: "T" as const, auth_label: "案例中的只读样例", formats: ["owner/name"], endpoint: "", available: false, evidence_kind: "仓库简介与 README", note: "案例只展示已有仓库资料。" },
  ];

  return {
    userId, evidence, profile, overview, analysis, analysis2,
    reports: [report], savedJobs, jobHistory, courses, roleSuggestions, chat, wikiPage,
    runs, evaluation, telemetry, viewPreferences, interviewStories, dossier,
    documentVersions, assessmentResults, assessmentInstruments, assessmentInstrument,
    auditEvents, proposal, sources,
    goals: [{
      id: "goal-demo-01", title: "准备 AI 应用开发实习", target_role: demoStory.role,
      target_date: "", weekly_hours: 4, saved_job_ids: ["sj-01"], status: "active",
      note: "把数据库与容器练习整理成可复跑的项目文档。", revision: 0, created_at: TODAY, updated_at: TODAY,
    }] as CareerGoal[],
    applications: [] as JobApplication[],
    learningSchedules: {} as Record<string, Array<LearningSchedule & { requestKey: string; fingerprint: string }>>,
    learningProgress: {} as Record<string, LearningProgressEntry[]>,
    agentSessions: [
      { id: "agent-session-01", user_id: userId, title: "准备 AI Agent 岗位", created_at: TODAY, updated_at: TODAY, message_count: 4 },
    ],
    agentMessages: [
      { id: "am-01", session_id: "agent-session-01", run_id: null, message_seq: 1, citations: [],
        role: "user", content: "从我的经历中找出适合写进简历的项目证据，并列出需要补充的细节。", created_at: TODAY },
      { id: "am-02", session_id: "agent-session-01", run_id: null, message_seq: 2,
        citations: [{ evidence_id: "ev-lc-02" }, { evidence_id: "ev-lc-03" }],
        role: "assistant", content: "可写进简历的证据有两条：RAG 检索服务项目（ev-lc-02）和 Agent 工作台（ev-lc-03）。需要补充的细节是量化结果与个人职责边界。", created_at: TODAY },
    ] satisfies AgentMessage[],
    agentNotifications: [
      { id: "an-01", user_id: userId, title: "岗位分析已完成", detail: `${demoStory.role} · 证据支持匹配 ${caseScore}%`, read: false, created_at: TODAY, fact_key: "case-notification-01" },
      { id: "an-02", user_id: userId, title: "报告已生成", detail: "职业报告 v2 已保存", read: true, created_at: TODAY, fact_key: "case-notification-02" },
    ],
    agentSchedules: [
      { id: "as-01", user_id: userId, name: "每周检索评测复盘", state: "active", next_due: Math.floor(Date.parse(TODAY) / 1000) + 604800 },
    ],
  };
}

const stores = new Map<string, DemoStore>();
const CASE_STORE_PREFIX = "careerlens-case-v3:";
const CASE_SCHEMA = 3;
const CASE_FIXTURE = "lin-che-2026-12-08";
const caseStorageWarnings = new Map<string, string>();


export function activeDemoUserId(): string {
  if (PUBLIC_DEMO) return "public-case";
  try {
    // 拦截层按“当前工作区用户”匹配即可；案例模式的数据自洽，不依赖临时账号是否已生成。
    if (demoCaseActive()) {
      return window.sessionStorage.getItem("careerlens-demo-user") ?? "demo-user";
    }
    return window.sessionStorage.getItem("careerlens-local-workspace") ?? "demo-user";
  } catch {
    return "demo-user";
  }
}

// Build-time flag for the public static site. When set, the case is ALWAYS
// active regardless of URL/sessionStorage, so a cleared session, a direct
// /workspace visit or "exit case" can never fall through to a real backend
// request (scopedFetch throws 409 instead of fetching localhost:8000).
const PUBLIC_DEMO = process.env.NEXT_PUBLIC_PUBLIC_DEMO === "1";

export function publicDemoForced(): boolean {
  return PUBLIC_DEMO;
}

export function demoCaseActive(): boolean {
  if (PUBLIC_DEMO) return true;
  if (typeof window === "undefined") return false;
  try {
    if (window.sessionStorage.getItem("careerlens-exit-case-lock") === "1") return false;
  } catch {
    // ignore storage access failures
  }
  if (new URLSearchParams(window.location.search).get("demo") === "1") return true;
  try {
    return window.sessionStorage.getItem("careerlens-demo-mode") === "1";
  } catch {
    return false;
  }
}

export function getDemoStore(): DemoStore {
  const userId = activeDemoUserId();
  let store = stores.get(userId);
  if (!store) {
    store = createStore(userId);
    try {
      const storage = window.sessionStorage;
      const obsolete = "careerlens-case-v2:" + userId;
      if (storage.getItem(obsolete)) {
        storage.removeItem(obsolete);
        caseStorageWarnings.set(userId, "案例已升级，已重新载入新版虚构资料。");
      }
      const key = CASE_STORE_PREFIX + userId;
      const saved = storage.getItem(key);
      if (saved) {
        try {
          const parsed = JSON.parse(saved) as { schema: number; fixture: string; data: DemoStore };
          const data = parsed.data;
          const valid = parsed.schema === CASE_SCHEMA && parsed.fixture === CASE_FIXTURE && data?.userId === userId
            && [data.goals, data.applications, data.evidence, data.agentMessages, data.documentVersions, data.savedJobs].every(Array.isArray)
            && data.profile?.user_id === userId && data.learningProgress && data.learningSchedules
            && Array.isArray(data.reports) && data.reports.length > 0
            && data.reports.every((report) => report.user_id === userId
              && [store!.analysis.id, store!.analysis2.id].includes(report.job_analysis_id));
          if (valid) {
            store = { ...data, analysis: store.analysis, analysis2: store.analysis2, jobHistory: store.jobHistory };
          } else {
            storage.removeItem(key);
            caseStorageWarnings.set(userId, "已重新载入新版虚构资料。");
          }
        } catch {
          storage.removeItem(key);
          caseStorageWarnings.set(userId, "案例记录无法读取，已重新载入示例。");
        }
      }
    } catch {
      caseStorageWarnings.set(userId, "当前浏览器无法保存案例进度，刷新后可能丢失。");
    }
    stores.set(userId, store);
  }
  return store;
}

export function caseStorageWarning() {
  return caseStorageWarnings.get(activeDemoUserId()) ?? "";
}

export function resetDemoStore() {
  try {
    for (const id of new Set([...stores.keys(), activeDemoUserId()])) {
      window.sessionStorage.removeItem(CASE_STORE_PREFIX + id);
      window.sessionStorage.removeItem("careerlens-case-v1:" + id);
      window.sessionStorage.removeItem("careerlens-case-v2:" + id);
      const focusPrefix = `careerlens-focus-goal:${JSON.stringify(["case", id])}`;
      for (const key of Object.keys(window.sessionStorage)) {
        if (key.startsWith(focusPrefix)) window.sessionStorage.removeItem(key);
      }
    }
  } catch {
    // The in-memory case is still discarded.
  }
  stores.clear();
  caseStorageWarnings.clear();
}

const methodOf = (init?: RequestInit) => (init?.method ?? "GET").toUpperCase();

function saveCaseReport(store: DemoStore, report: CareerReport) {
  const next = {
    ...report,
    id: `demo-report-${crypto.randomUUID()}`,
    version: store.reports[0].version + 1,
    created_at: new Date().toISOString(),
  };
  next.markdown = formatCaseReport(next);
  store.reports.unshift(next);
  return next;
}

function formatCaseReport(report: CareerReport) {
  const { content } = report;
  return [
    `# ${report.title} · v${report.version}`,
    content.executive_summary,
    "## 01 个人职业画像",
    ...content.core_capabilities.map((item) => `- ${item.name}（L${item.level}）· ${item.evidence_ids.join("、")}`),
    "## 02 推荐就业方向",
    `${content.career_direction.primary_role} · ${content.career_direction.match_score}% 。${content.career_direction.recommendation}`,
    "## 03 能力缺口",
    ...content.job_matching.filter((item) => item.status === "gap" || item.status === "unknown")
      .map((item) => `- ${item.name} · ${item.status === "gap" ? "缺口" : "待核实"}`),
    "## 04 下一步行动",
    ...content.action_plan.map((item) => `- ${item}`),
    content.user_note,
    "## 05 证据边界",
    content.claim_policy,
    ...content.evidence_catalog.map((item) => `- ${item.id} · ${item.source_name}`),
    "## 06 学习路线",
    ...content.learning_path.map((step) => `- ${step.skill} · 第 ${step.start_week ?? 1} 周起，预计 ${step.weeks} 周 · ${step.goal}`),
    "## 07 面试陈述",
    content.interview_pitch,
    "## 08 方法说明",
    "案例使用确定性练习数据。规则匹配分只描述岗位要求的证据覆盖程度。",
    ...((content.self_exploration ?? []).map((item) => `- 自我探索记录 · ${item.instrument} v${item.version}`)),
  ].filter(Boolean).join("\n\n");
}

/** A missing case response is rejected by the API transport. */
export function demoResponse(path: string, init?: RequestInit): unknown {
  if (!demoCaseActive()) return undefined;
  const s = getDemoStore();
  const method = methodOf(init);
  const body = typeof init?.body === "string" ? init.body : "";
  const result = routeDemo(s, path, method, body);
  if (result !== undefined && method !== "GET" && (!(result instanceof Response) || result.ok)) {
    try {
      window.sessionStorage.setItem(CASE_STORE_PREFIX + s.userId, JSON.stringify({
        schema: CASE_SCHEMA, fixture: CASE_FIXTURE, data: s,
      }));
    } catch {
      caseStorageWarnings.set(s.userId, "当前浏览器无法保存案例进度，刷新后可能丢失。");
    }
  }
  return result;
}

function caseOriginalSchedule(analysis: DemoStore["analysis"] | DemoStore["analysis2"]): LearningSchedule {
  return { id: null, version: 0, weekly_hours: analysis.report.weekly_hours,
    algorithm: "original-analysis", stages: analysis.learning_path, created_at: null };
}

function caseSchedule(store: DemoStore, analysis: DemoStore["analysis"] | DemoStore["analysis2"]): LearningSchedule {
  return store.learningSchedules[analysis.id]?.[0] ?? caseOriginalSchedule(analysis);
}

function routeDemo(s: DemoStore, path: string, method: string, body: string): unknown {
  const encodedUser = encodeURIComponent(s.userId);
  const tracking = demoTracking(s, path, method, body);
  if (tracking !== undefined) return tracking;

  // auth
  if (path === "/auth/me") {
    return { mode: "disabled", user_id: null, scopes: [], can_operate: false, registration_enabled: false };
  }

  // profile & evidence
  if (path === `/profiles/${encodedUser}` && method === "GET") return s.profile;

  if (path === `/profiles/${encodedUser}/overview`) return s.overview;
  if (path.startsWith(`/profiles/${encodedUser}/view-preferences`)) {
    if (method === "PUT") {
      const payload = JSON.parse(body || "{}") as { mode?: string; modules?: Record<string, boolean> };
      s.viewPreferences = {
        ...s.viewPreferences,
        mode: payload.mode ?? s.viewPreferences.mode,
        mode_label: s.viewPreferences.available_modes.find((item) => item.key === payload.mode)?.label ?? s.viewPreferences.mode_label,
        modules: payload.modules ?? s.viewPreferences.modules,
      };
      return { mode: s.viewPreferences.mode, mode_label: s.viewPreferences.mode_label, modules: s.viewPreferences.modules };
    }
    return s.viewPreferences;
  }
  if (path.startsWith(`/profiles/${encodedUser}/interview-stories`)) {
    if (path.includes("/draft/")) {
      const entry = s.dossier.entries.find((item) => item.id === decodeURIComponent(path.split("/draft/")[1]));
      return { title: entry?.title ?? "面试故事", situation: "课程项目需要可回查结论。", task: "负责检索与状态流转。", action: entry?.bullets.join("；") ?? "", result: "完成可回查的演示流程。", evidence_ids: entry?.source_refs ?? [], notes: entry?.bullets ?? [] };
    }
    if (method === "POST") {
      const payload = JSON.parse(body || "{}") as { title: string };
      const id = `story-${Date.now()}`;
      s.interviewStories = [...s.interviewStories, { id, key: id, title: payload.title, status: "pending", evidence_ids: [] }];
      return { id, status: "pending" };
    }
    if (method === "DELETE") {
      const id = decodeURIComponent(path.split("/").pop() ?? "");
      s.interviewStories = s.interviewStories.filter((item) => item.id !== id);
      return { deleted: true };
    }
    return { stories: s.interviewStories, note: "故事来自已确认的档案条目。" };
  }
  if (path.startsWith(`/profiles/${encodedUser}/proposals`)) {
    if (method === "POST") {
      const payload = JSON.parse(body || "{}") as { message?: string };
      const message = payload.message?.trim() || s.proposal.message;
      s.proposal = {
        ...s.proposal, message, status: "pending", resolved_at: null,
        changes: message.includes("MBTI") || message.includes("兴趣")
          ? [{ action: "upsert", category: "interest", name: "研究型 / 现实型倾向", level: 4, confidence: 0.86 }]
          : s.proposal.changes,
      };
      return s.proposal;
    }
    return [s.proposal];
  }
  if (path.startsWith("/profiles/proposals/") && method === "POST") {
    const approve = JSON.parse(body || "{}").approve === true;
    s.proposal = { ...s.proposal, status: approve ? "approved" : "rejected", resolved_at: TODAY };
    if (approve) {
      for (const change of s.proposal.changes) {
        const exists = s.profile.items.find((item) => item.category === change.category && item.name === change.name);
        if (exists) { exists.confidence = change.confidence; exists.level = change.level; continue; }
        s.profile.items.push({
          id: `pi-assess-${Date.now()}`, user_id: s.userId, category: change.category,
          name: change.name, level: change.level, confidence: change.confidence,
          evidence_ids: ["ev-lc-13"], details: { source: "confirmed_user_update" },
        });
        s.profile.count += 1;
        s.overview.profile_item_count += 1;
        s.overview.confirmed_item_count += 1;
        s.overview.coverage.weak += 1;
        s.overview.by_category[change.category] = (s.overview.by_category[change.category] ?? 0) + 1;
      }
    }
    return s.proposal;
  }
  if (path.startsWith(`/profiles/${encodedUser}/dimensions`)) return { dimensions: [] };
  if (path === "/evidence/text" && method === "POST") {
    const content = (JSON.parse(body || "{}").content as string | undefined)?.trim();
    if (content !== caseEvidenceExample) return undefined;
    const existing = s.evidence.find((row) => row.content === content);
    if (!existing) {
      const item = {
        ...s.evidence[0], id: crypto.randomUUID(), content, source_type: "self_statement",
        source_name: "林澈的成果 · PostgreSQL 执行计划", created_at: new Date().toISOString(),
        source_metadata: { claim_strength: "self_report" },
      };
      s.evidence.unshift(item);
      s.overview.evidence_count += 1;
      s.overview.readable_evidence_count += 1;
    }
    return { items: existing ? [] : [s.evidence[0]], count: existing ? 0 : 1, parse_status: "completed", readable_count: existing ? 0 : 1, ocr_pending_count: 0, duplicate_count: existing ? 1 : 0, warnings: [] };
  }
  if (path.startsWith("/evidence?") && method === "GET") {
    const offset = Number(new URLSearchParams(path.split("?")[1]).get("offset") ?? "0");
    return { items: s.evidence.slice(offset, offset + 50), count: s.evidence.length, parse_status: "completed", readable_count: s.evidence.length, ocr_pending_count: 0, duplicate_count: 0, warnings: [] };
  }
  if (path.startsWith("/evidence/") && method === "GET") {
    const id = decodeURIComponent(path.split("/").pop() ?? "");
    return s.evidence.find((item) => item.id === id);
  }

  // runs
  if (path === "/runs" && method === "POST") {
    const payload = JSON.parse(body || "{}") as {
      operation: string;
      input?: { title?: string; jd_text?: string; weekly_hours?: number; job_analysis_id?: string; schedule_version_id?: string | null; assessment_result_ids?: string[] };
    };
    const id = `run-case-${Date.now()}`;
    if (payload.operation === "job_analysis") {
      const input = payload.input;
      const fixedJob = [s.analysis, s.analysis2].find((row) =>
        row.jd_text === input?.jd_text && row.title === input?.title);
      if (!fixedJob) return undefined;
      const run: BackgroundRun = { id, user_id: s.userId, operation: "job_analysis",
        status: "succeeded", confirmation: "none", attempts: 1, event_seq: 5, error_code: null,
        result: { job_analysis_id: fixedJob.id }, created_at: new Date().toISOString() };
      s.runs.unshift(run);
      return run;
    }
    let result: BackgroundRun["result"];
    if (payload.operation === "report") {
      const analysis = [s.analysis, s.analysis2].find((row) => row.id === payload.input?.job_analysis_id);
      if (!analysis) return undefined;
      const template = s.reports[s.reports.length - 1];
      const versionId = payload.input?.schedule_version_id;
      const schedule = versionId ? s.learningSchedules[analysis.id]?.find((row) => row.id === versionId) : caseOriginalSchedule(analysis);
      if (!schedule) return undefined;
      const self_exploration = s.assessmentResults
        .filter((row) => payload.input?.assessment_result_ids?.includes(row.id))
        .map(({ instrument, version, result }) => ({
          instrument, version, scores: Object.fromEntries(result.scores.map(({ key, score }) => [key, score])),
        }));
      const report = saveCaseReport(s, {
        ...template,
        job_analysis_id: analysis.id,
        title: `从经历到决定：${analysis.title}职业报告`,
        content: {
          ...template.content,
          executive_summary: `本次以「${analysis.title}」为目标，每周安排 ${schedule.weekly_hours} 小时。岗位判断沿用林澈案例中的证据，学习路线按本次投入重新排列。`,
          career_direction: { primary_role: analysis.title, match_score: analysis.skill_match_score, recommendation: analysis.report.recommendation },
          job_matching: analysis.matches, skill_gaps: analysis.gaps, learning_path: schedule.stages,
          learning_schedule_version_id: schedule.id, learning_schedule_version: schedule.version,
          action_plan: analysis.learning_path.map((step) => step.goal),
          self_exploration,
        },
      });
      result = { report_id: report.id };
    } else {
      return undefined;
    }
    const run = { id, user_id: s.userId, operation: payload.operation as "job_analysis" | "report" | "wiki_compile", status: "succeeded" as const, confirmation: "none", attempts: 1, event_seq: 4, error_code: null, result, created_at: new Date().toISOString() } as BackgroundRun;
    s.runs = [run, ...s.runs];
    return run;
  }
  if ((path === "/runs" || path.startsWith("/runs?")) && method === "GET") {
    return new URLSearchParams(path.split("?")[1]).has("session_id") ? [] : s.runs;
  }
  if (path === "/runs/uploads") {
    const run = { id: `run-case-upload-${Date.now()}`, user_id: s.userId, operation: "file_import" as const, status: "succeeded" as const, confirmation: "none", attempts: 1, event_seq: 3, error_code: null, result: { count: 1, parse_status: "completed", readable_count: 1, ocr_pending_count: 0, duplicate_count: 0, warnings: [], evidence_ids: ["ev-lc-02"] }, created_at: new Date().toISOString() } as BackgroundRun;
    s.runs = [run, ...s.runs];
    return run;
  }
  const runMatch = path.match(/^\/runs\/([^/?]+)/);
  if (runMatch) {
    const id = decodeURIComponent(runMatch[1]);
    const run = s.runs.find((item) => item.id === id) ?? s.runs[0];
    const terminal = run.status === "succeeded" || run.status === "failed" || run.status === "cancelled";
    if (path.includes("/cancel")) {
      return terminal ? { ...run, cancel_outcome: "already_terminal" }
        : { ...run, status: "cancelled", cancel_outcome: "cancelled" };
    }
    if (path.includes("/decision")) {
      const decision = body ? JSON.parse(body) as { approve?: boolean } : {};
      return { ...run, status: decision.approve === false ? "cancelled" : "succeeded" };
    }
    return run;
  }

  // jobs & reports
  if (path.startsWith("/jobs/") && method === "GET") {
    const id = decodeURIComponent(path.split("/")[2]?.split("?")[0] ?? "");
    return [s.analysis, s.analysis2].find((row) => row.id === id);
  }

  if (path.startsWith("/jobs?") && method === "GET") return s.jobHistory;
  if (path.startsWith("/saved-jobs?") && method === "GET") {
    const query = new URLSearchParams(path.split("?")[1]);
    const q = (query.get("q") ?? "").toLowerCase();
    const offset = Number(query.get("offset") ?? 0);
    const limit = Number(query.get("limit") ?? 11);
    return s.savedJobs.filter((row) => row.title.toLowerCase().includes(q)).slice(offset, offset + limit);
  }
  if (path === "/saved-jobs" && method === "POST") {
    const input = JSON.parse(body) as Pick<SavedJob, "title" | "jd_text" | "notes">;
    const row: SavedJob = { ...input, id: crypto.randomUUID(), source_type: "manual",
      source_url: null, revision: "1", created_at: new Date().toISOString() };
    s.savedJobs.unshift(row);
    return row;
  }
  if (path.startsWith("/saved-jobs/compare?") && method === "GET") {
    const ids = new URLSearchParams(path.split("?")[1]).getAll("ids");
    const jobs = ids.flatMap<SavedJobComparison>((id) => {
      const row = s.savedJobs.find((item) => item.id === id);
      if (!row) return [];
      const matched = [s.analysis, s.analysis2].find((value) => value.jd_text === row.jd_text);
      if (!matched) return [{ ...row, analysis: { freshness: "missing" } }];
      const { report, learning_path, skill_match_score } = matched;
      return [{ ...row, analysis: {
        freshness: "current", analysis_id: matched.id, skill_match_score,
        unresolved_required: false, required_unknown_count: report.required_unknown_count,
        required_gap_count: report.required_gap_count,
        qualification_summary: { required_not_met: 0, required_unknown: 0 },
        coverage: report.match_coverage,
        estimated_hours: learning_path.reduce((total, step) => total + step.estimated_hours, 0),
        recommendation: report.recommendation,
      } }];
    });
    return { count: jobs.length, jobs, note: "案例仅给两份案例岗位提供已核对结果。" };
  }
  if (path.startsWith("/saved-jobs/") && !path.startsWith("/saved-jobs/compare")) {
    const id = decodeURIComponent(path.split("?")[0].slice("/saved-jobs/".length));
    const row = s.savedJobs.find((item) => item.id === id);
    if (!row) return undefined;
    if (method === "DELETE") {
      s.savedJobs = s.savedJobs.filter((item) => item.id !== id);
      return { deleted: true };
    }
    if (method === "PUT") {
      const { title, jd_text, notes } = JSON.parse(body) as SavedJob;
      Object.assign(row, { title, jd_text, notes, revision: String(Number(row.revision) + 1) });
      return row;
    }
  }
  if (path.startsWith("/reports/")) {
    const [, , id, action] = path.split("/");
    const report = id === "demo-report-latest" ? s.reports[0] : s.reports.find((row) => row.id === id);
    if (!report) return undefined;
    if (action === "markdown" && method === "GET") return report.markdown;
    if (action === "revision" && method === "POST") {
      const { action_plan, note } = JSON.parse(body) as { action_plan: string[]; note: string };
      return saveCaseReport(s, { ...report, content: { ...report.content, action_plan, user_note: note } });
    }
    if (!action && method === "GET") return report;
  }

  // catalog & recommendations
  if (path === "/catalog/courses") return s.courses;
  if (path === "/catalog/roles") return [];
  if (path === "/recommendations/roles" && method === "POST") return s.roleSuggestions;

  // learning
  if (path.startsWith("/learning/plans/")) {
    const [pathname, query] = path.split("?");
    const [, , , rawId, resource, action] = pathname.split("/");
    const planId = decodeURIComponent(rawId);
    const analysis = [s.analysis, s.analysis2].find((row) => row.id === planId);
    if (!analysis || new URLSearchParams(query).get("user_id") !== s.userId) return undefined;
    const rows = s.learningProgress[planId] ?? [];
    if (resource === "schedule") {
      const history = s.learningSchedules[planId] ?? [];
      const effective = caseSchedule(s, analysis);
      if (action === "versions" && method === "GET") {
        const offset = Number(new URLSearchParams(query).get("offset") ?? 0);
        return { original_schedule: caseOriginalSchedule(analysis), items: history.slice(offset, offset + 15), has_more: history.length > offset + 15 };
      }
      if (method !== "POST" || !["preview", "commit"].includes(action)) return undefined;
      const input = JSON.parse(body) as { weekly_hours: number; expected_revision?: number; fingerprint?: string; request_key?: string };
      const hours = input.weekly_hours;
      if (!Number.isInteger(hours) || hours < 1 || hours > 80 || !analysis.learning_path.length) {
        return Response.json({ detail: "请填写 1 到 80 小时的每周投入。" }, { status: 422 });
      }
      const existing = history.find((row) => row.requestKey === input.request_key);
      if (action === "commit" && existing?.fingerprint === input.fingerprint && existing?.weekly_hours === hours) return existing;
      let nextWeek = 1;
      const stages = analysis.learning_path.map((step) => {
        const override = rows.find((row) => row.skill === step.skill && row.stage === step.stage)?.estimated_hours_override;
        const estimated_hours = override ?? step.estimated_hours;
        const weeks = Math.max(1, Math.ceil((estimated_hours ?? 0) / hours));
        const scheduled = { ...step, estimated_hours, start_week: nextWeek, weeks };
        nextWeek += weeks;
        return scheduled;
      });
      const fingerprint = JSON.stringify([planId, hours, effective.version, rows.map((row) => [row.skill, row.stage, row.revision])]);
      const preview: ScheduleDraft = { base_revision: effective.version, fingerprint, weekly_hours: hours, stages, algorithm: "sequential-weeks-v1" };
      if (action === "preview") return preview;
      if (existing || !input.request_key || input.expected_revision !== effective.version || input.fingerprint !== fingerprint) {
        return Response.json({ detail: "排期或任务工时已变化。请重新预览后保存。" }, { status: 409 });
      }
      const next = { id: crypto.randomUUID(), version: effective.version + 1, requestKey: input.request_key,
        fingerprint, weekly_hours: hours, algorithm: preview.algorithm, stages, created_at: new Date().toISOString() };
      s.learningSchedules[planId] = [next, ...history];
      return next;
    }
    if (!resource && method === "GET") return {
      plan_id: planId, items: rows, original_schedule: caseOriginalSchedule(analysis),
      effective_schedule: caseSchedule(s, analysis),
    };
    if (resource === "progress" && method === "POST") {
      const { skill, stage, expected_revision, ...changes } = JSON.parse(body) as ProgressChanges &
        { skill: string; stage: number; expected_revision: number };
      const step = analysis.learning_path.find((row) => row.skill === skill && row.stage === stage);
      if (!step || changes.evidence_ids?.some((id) => !s.evidence.some((row) => row.id === id))) {
        return Response.json({ detail: "请核对学习任务和引用的证据。" }, { status: 422 });
      }
      const prior = rows.find((item) => item.skill === skill && item.stage === stage);
      if (expected_revision !== (prior?.revision ?? 0)) {
        return Response.json({ detail: "任务记录已变化，请核对最新版本后再保存。" }, { status: 409 });
      }
      const next: LearningProgressEntry = {
        skill, stage, status: "待开始", actual_hours: 0, evidence_ids: [], note: "",
        estimated_hours_override: null, effective_hours: step.estimated_hours ?? null,
        ...prior, ...changes, revision: expected_revision + 1,
      };
      next.effective_hours = next.estimated_hours_override ?? step.estimated_hours ?? null;
      s.learningProgress[planId] = [...rows.filter((item) => item !== prior), next];
      return next;
    }
  }

  // chat & wiki
  if (path === "/chat" && method === "POST") {
    const input = JSON.parse(body) as { user_id?: string; message?: string; mode?: string };
    if (input.user_id !== s.userId || input.mode !== "rag") return undefined;
    const question = caseQuestions.find((item) => item.id === input.message);
    if (!question) return undefined;
    const answer = question.id === "agent-evidence" ? s.chat.answer
      : "MCP 缺少可回查的实际成果，需要先核实。Kubernetes 是林澈本人确认的缺口，可以直接纳入后续学习。";
    return { ...s.chat, answer, evidence: question.id === "agent-evidence" ? s.chat.evidence : [],
      messages: [{ role: "user", content: question.question, created_at: TODAY },
        { role: "assistant", content: answer, intent: "evidence_explanation", created_at: TODAY }] };
  }
  if (path.split("?")[0] === "/wiki/topic-rag-evidence" && method === "GET") return s.wikiPage;

  // assessments
  if (path === "/assessments/instruments") return { instruments: s.assessmentInstruments, note: "可选量表，结果不写入事实画像。" };
  if (path === "/assessments/instruments/riasec" && method === "GET") return s.assessmentInstrument;
  if (path === "/assessments/instruments/riasec/submit" && method === "POST") {
    const { answers, consent } = JSON.parse(body) as { answers: Record<string, number>; consent: boolean };
    if (!consent || !s.assessmentInstrument.items.every(({ id }) =>
      Number.isInteger(answers[id]) && answers[id] >= 1 && answers[id] <= 5)) return undefined;
    const scores = s.assessmentInstrument.items.map(({ id, dimension }) => {
      const value = (answers[id] - 1) * 25;
      const label = s.assessmentInstrument.dimensions.find((row) => row.key === dimension)?.label ?? dimension;
      return { key: dimension, label, score: value, strength: value / 100 };
    }).sort((a, b) => b.score - a.score);
    const code = scores.map(({ key }) => key).join("");
    const codeLabel = scores.map(({ label }) => label).join(" / ");
    const row = {
      id: crypto.randomUUID(), instrument: "riasec", version: "1.0", source: "case",
      taken_at: new Date().toISOString(),
      result: { ...(s.assessmentResults[0] ?? createStore(s.userId).assessmentResults[0]).result, code, code_label: codeLabel, scores,
        hints: ["这两道样例题用于练习查看结果。"], item_count: scores.length,
        answered_count: scores.length, methodology: "演示题按你选择的符合程度换算为 0–100。" },
    };
    s.assessmentResults.unshift(row);
    s.overview.assessments = [{ instrument: row.instrument, title: "兴趣取向练习",
      version: row.version, code, taken_at: row.taken_at, note: "已完成" }];
    return { ...row, note: "练习结果已保存到本次案例。" };
  }
  if (path.startsWith("/assessments/results/") && method === "DELETE") {
    const id = decodeURIComponent(path.split("?")[0].split("/").pop() ?? "");
    s.assessmentResults = s.assessmentResults.filter((row) => row.id !== id);
    const latest = s.assessmentResults[0];
    s.overview.assessments = latest ? [{ instrument: latest.instrument, title: "兴趣取向量表",
      version: latest.version, code: latest.result.code, taken_at: latest.taken_at, note: "已完成" }] : [];
    return { deleted: true };
  }
  if (path.startsWith("/assessments/results?") && method === "GET") return s.assessmentResults;
  if (path.startsWith("/constraints/me")) return [];
  if (path.startsWith(`/profiles/${encodedUser}/proposals`)) return [s.proposal];

  // career dossier & documents
  const careerPath = `/career/${encodedUser}`;
  if (path.startsWith(`${careerPath}/documents/`) && path.includes("/download?")) {
    const [asset, query] = path.split("?");
    const format = new URLSearchParams(query).get("format");
    const id = decodeURIComponent(asset.slice(`${careerPath}/documents/`.length, -"/download".length));
    const document = s.documentVersions.find((row) => row.id === id);
    if (!document) return undefined;
    const sections = document.content.sections.filter((section) => section.visible);
    if (format === "md") {
      return [
        `# ${document.content.title}`,
        ...sections.map((section) => [`## ${section.heading}`, ...section.lines].join("\n")),
      ].join("\n\n");
    }
    if (format !== "doc") return undefined;
    // 案例返回 Word 兼容的 HTML 文档。
    const escape = (value: string) => value.replace(/[&<>"]/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;",
    })[char] ?? char);
    return [
      "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset=\"utf-8\">",
      `<title>${escape(document.content.title)}</title>`,
      "<style>body{font-family:'Microsoft YaHei',SimSun,serif;max-width:780px;margin:48px auto;padding:0 32px;color:#1d1a17;line-height:1.85}h1{font-size:26px;border-bottom:2px solid #a3441d;padding-bottom:12px}h2{font-size:17px;color:#a3441d;margin-top:28px}p{margin:6px 0;white-space:pre-wrap}</style>",
      "</head><body>",
      `<h1>${escape(document.content.title)}</h1>`,
      ...sections.flatMap((section) => [
        section.heading ? `<h2>${escape(section.heading)}</h2>` : "",
        ...section.lines.map((line) => `<p>${escape(line)}</p>`),
      ]).filter(Boolean),
      "</body></html>",
    ].join("\n");
  }
  if (path === `${careerPath}/dossier` && method === "GET") return s.dossier;
  if (path === `${careerPath}/dossier` && method === "PUT") {
    const payload = JSON.parse(body || "{}") as Omit<typeof s.dossier, "revision">;
    s.dossier = { ...payload, revision: s.dossier.revision + 1 };
    return s.dossier;
  }
  if (path.includes("/dossier/source-draft/")) {
    const id = decodeURIComponent(path.split("/source-draft/")[1]);
    const entry = s.dossier.entries.find((item) => item.id === id) ?? s.dossier.entries[0];
    return { ...entry, id: `draft-${Date.now()}` };
  }
  if (path === `${careerPath}/documents/draft` && method === "POST") {
    const input = JSON.parse(body || "{}") as { kind?: string };
    const sample = s.documentVersions.find((row) => row.kind === input.kind) ?? s.documentVersions[0];
    return { input, content: sample.content, dossier_revision: s.dossier.revision, deletion_epoch: 0, generation_method: "case-fixture", polish_status: "model_not_configured" };
  }
  if (path.startsWith(`${careerPath}/documents`) && method === "GET") return s.documentVersions;
  if (path === `${careerPath}/documents` && method === "POST") {
    const payload = JSON.parse(body || "{}") as { content?: typeof s.documentVersions[0]["content"] };
    const version = { ...s.documentVersions[0], id: `docv-${Date.now()}`, version: s.documentVersions[0].version + 1, content: payload.content ?? s.documentVersions[0].content, created_at: new Date().toISOString() };
    s.documentVersions = [version, ...s.documentVersions];
    return version;
  }

  // evaluation & telemetry
  if (path.startsWith("/evaluation/runs")) return [s.evaluation];
  if (path.startsWith("/evaluation/regression/")) return { status: "passed", run: s.evaluation, minimums: s.evaluation.details.regression?.minimums ?? {}, failures: [] };
  if (path === "/observability/summary") return s.telemetry;

  // connectors
  if (path === "/connectors/registry") return { sources: s.sources };
  if (path === "/connectors/github/import" && method === "POST") return { created_count: 2, skipped_count: 0, duplicate_count: 0, connector: "github", source_items_created: 2, evidence_chunks_created: 2, skipped_sources: 0, duplicate_sources: 0, diagnostics: [] };
  if (path.startsWith("/connectors/") && method === "POST") return { created_count: 2, skipped_count: 0, duplicate_count: 0 };

  // privacy
  if (path.startsWith("/privacy/") && path.endsWith("/audit")) return s.auditEvents;
  if (path.startsWith("/privacy/") && path.endsWith("/export")) return { user_id: s.userId, exported_at: TODAY, profile: s.profile, evidence: s.evidence, analysis: s.analysis, report: s.reports[0] };

  // agent / runtime
  if ((path === "/agent/sessions" || path.startsWith("/agent/sessions?")) && method === "GET") return s.agentSessions;
  if (path === "/agent/sessions" && method === "POST") {
    const payload = JSON.parse(body || "{}") as { title?: string };
    const session = { id: `agent-session-${Date.now()}`, user_id: s.userId, title: payload.title ?? "案例会话", created_at: new Date().toISOString(), updated_at: new Date().toISOString(), message_count: 0 };
    s.agentSessions = [session, ...s.agentSessions];
    return session;
  }
  const agentMessages = path.match(/^\/agent\/sessions\/([^/?]+)\/messages\?(.*)$/);
  if (agentMessages && method === "GET") {
    const after = Number(new URLSearchParams(agentMessages[2]).get("after_seq") ?? 0);
    return s.agentMessages.filter((row) => row.session_id === decodeURIComponent(agentMessages[1]) && row.message_seq > after);
  }
  if (path.startsWith("/agent/approvals?") && method === "GET") return [];
  if (path.startsWith("/agent/notifications?") && method === "GET") return s.agentNotifications;
  if (path === "/agent/notifications/read" && method === "POST") return { added: 0 };
  if (path.startsWith("/agent/schedules?") && method === "GET") return s.agentSchedules;
  if (path.startsWith("/agent/search?") && method === "GET") return { sessions: s.agentSessions, tasks: [], schedules: s.agentSchedules, roles: [] };
  if (path.startsWith("/agent/file-effects?") && method === "GET") return [];
  if (path === "/agent/tasks" && method === "GET") return [];
  if (path.startsWith("/runtime/status")) return {
    protocol: 1, slots: {}, runs: {}, pending_approvals: 0, expired_leases: 0, generated_at: TODAY,
  } satisfies RuntimeStatus;
  if (path.startsWith("/runtime/capabilities")) return {
    protocol: 1, agent_runtime_enabled: false, executor_kinds: [], model_provider: "demo",
    read_only_tools: [], write_tools: [], tool_ledger: false, limits: {},
  } satisfies RuntimeCapabilities;
  if (path.startsWith("/desktop/model")) return { active_provider: "demo", active_model: "case-fixture", provider: "demo", model: "case-fixture" };

  return undefined;
}

/** 案例模式下 SSE 直接重放预设事件，避免建立真实连接。 */
export function demoStreamEvents(path: string, onEvent: (event: {
  run_id: string; seq: number; generation: number; event_type: string;
  data: Record<string, unknown>;
}) => void): boolean {
  if (!demoCaseActive() || !path.startsWith("/runs/") || !path.includes("/stream")) return false;
  const s = getDemoStore();
  const runId = decodeURIComponent(path.split("/")[2] ?? s.runs[0].id);
  const run = s.runs.find((item) => item.id === runId) ?? s.runs[0];
  const labels = ["run.queued", "run.started", "step.running", "step.running", "run.succeeded"];
  labels.forEach((event_type, index) => onEvent({
    run_id: run.id, seq: index + 1, generation: 1, event_type,
    data: index === 2 ? { step: "requirement_analyst" } : index === 3 ? { step: "persist" } : {},
  }));
  return true;
}
