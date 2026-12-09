// Pure selection logic for the "gap -> course/改造 task" teaching navigator.
// Kept JSX-free so it can be unit-tested with node --experimental-strip-types.

export type GapLike = {
  id?: string;
  name: string;
  status: string;
  priority?: string;
  alternative_group?: string;
  unresolved_group?: boolean;
};

type ServerGroup = { id: string; status: string; priority?: string; scorable: boolean; representative?: { name: string } };

export type PracticeRecommendation = {
  skill: string;
  course: string;
  courseUrl: string;
  task: string;
  taskId: string;
  taskUrl: string;
  reason: string;
  kind: "learn" | "evidence" | "review";
};

const TUTORIAL = "https://wenmo-yu.github.io/careerlens/#/";
const TASK_LIST = "https://github.com/wenmo-yu/careerlens/blob/main/tutorials/%E4%B8%AA%E4%BA%BA%E4%BD%9C%E5%93%81/%E6%94%B9%E9%80%A0%E4%BB%BB%E5%8A%A1%E5%BA%93.md";
const REFLOW = "https://github.com/wenmo-yu/careerlens/blob/main/tutorials/%E4%B8%AA%E4%BA%BA%E4%BD%9C%E5%93%81/07-%E6%8A%8A%E5%AE%9E%E8%B7%B5%E6%88%90%E6%9E%9C%E5%B8%A6%E5%9B%9E%E8%81%8C%E4%B8%9A%E6%A1%A3%E6%A1%88.md";

/** Docsify resolves `#/tutorials/<file>` (with the real .md filename). */
const tutorialUrl = (file: string) => `${TUTORIAL}tutorials/${file}`;

/** GitHub anchor for a Markdown heading (same rules as github-slugger).
 * Note: each space becomes one dash; deleted punctuation leaves its adjacent
 * spaces intact, so "A4 · RAG" correctly becomes "a4--rag" (two dashes). */
export function githubAnchor(title: string): string {
  return title
    .toLowerCase()
    .replace(/-/g, "\u0000")
    .replace(/[\p{P}\p{S}]/gu, "")
    .replace(/\u0000/g, "-")
    .replace(/ /g, "-");
}

/** Link straight to the A1–A8 section instead of the top of the task list. */
const taskUrl = (title: string) => `${TASK_LIST}#${githubAnchor(title)}`;

type Seed = Omit<PracticeRecommendation, "courseUrl" | "taskUrl"> & {
  courseFile: string;
  taskUrl?: string;
};

// `task` is the exact heading in 改造任务库.md, so the anchor always resolves.
const SKILL_MAP: Record<string, Seed> = {
  rag: {
    skill: "RAG 检索", course: "10–17 · 检索与知识",
    courseFile: "10-相似不等于支持.md", task: "A4 · RAG 检索质量：Query Rewrite / Rerank / 分块实验", taskId: "A4",
    reason: "练习分块、混合检索与引用回查，用固定评测集做前后对照。", kind: "learn",
  },
  retrieval: {
    skill: "检索", course: "10–17 · 检索与知识",
    courseFile: "10-相似不等于支持.md", task: "A4 · RAG 检索质量：Query Rewrite / Rerank / 分块实验", taskId: "A4",
    reason: "从相似度走到引用校验，理解相似不等于支持。", kind: "learn",
  },
  qdrant: {
    skill: "Qdrant", course: "11–12 · 索引与混合检索",
    courseFile: "11-把证据索引进Qdrant.md", task: "A4 · RAG 检索质量：Query Rewrite / Rerank / 分块实验", taskId: "A4",
    reason: "理解向量索引是可从证据重建的派生状态。", kind: "learn",
  },
  mcp: {
    skill: "MCP", course: "50–54 · 受控执行",
    courseFile: "50-MCP服务与ACP对照.md", task: "A8 · 桌面与 MCP：新工具、连接器与权限策略", taskId: "A8",
    reason: "按准入白名单接一个只读工具，保留拒绝与超时证据。", kind: "learn",
  },
  agent: {
    skill: "Agent 开发", course: "26–33 · Agent 核心",
    courseFile: "26-从空目录写一个证据助手.md", task: "A5 · 面试复盘 Agent：多轮记录与受控任务生成", taskId: "A5",
    reason: "练状态图路由、工具调用与三道门，写入前要用户确认。", kind: "learn",
  },
  langgraph: {
    skill: "LangGraph", course: "27–30 · 状态图与会话",
    courseFile: "27-状态图与路由.md", task: "A5 · 面试复盘 Agent：多轮记录与受控任务生成", taskId: "A5",
    reason: "从固定拓扑图开始，理解状态与分支。", kind: "learn",
  },
  "task runtime": {
    skill: "任务运行时", course: "34–41 · 可靠运行时",
    courseFile: "34-为什么需要Run长任务不可靠.md", task: "A6 · 后台任务可靠性：故障注入、超时恢复与压力实验", taskId: "A6",
    reason: "用幂等键、租约与 SSE 事件重放做恢复实验。", kind: "learn",
  },
  "background task": {
    skill: "后台任务", course: "34–41 · 可靠运行时",
    courseFile: "34-为什么需要Run长任务不可靠.md", task: "A6 · 后台任务可靠性：故障注入、超时恢复与压力实验", taskId: "A6",
    reason: "练习取消、重复事件与 Worker 租约过期场景。", kind: "learn",
  },
  resume: {
    skill: "简历与求职材料", course: "42–49 · 完整产品",
    courseFile: "42-模型网关与流式SSE.md", task: "A3 · 求职跟踪：提醒、漏斗与失败补偿", taskId: "A3",
    reason: "把岗位、简历版本与投递状态串成可回查的过程。", kind: "learn",
  },
  "job tracking": {
    skill: "求职跟踪", course: "42–49 · 完整产品",
    courseFile: "42-模型网关与流式SSE.md", task: "A3 · 求职跟踪：提醒、漏斗与失败补偿", taskId: "A3",
    reason: "在现有收藏与档案上扩展，不另造平行实现。", kind: "learn",
  },
};

const STATUS_ORDER: Record<string, number> = { gap: 0, unknown: 1, partial: 2, strong: 3 };
const normalize = (name: string) => name.toLowerCase().replace(/[\s/_\-]+/g, " ").trim();

/** Collapse matches into final requirement groups, mirroring the backend's
 * aggregate rule: a satisfied member of an "A or B" group hides the other. */
export function groupByRequirement(matches: GapLike[], groups?: ServerGroup[]) {
  const byGroup = new Map<string, GapLike[]>();
  for (const item of matches) {
    const key = item.alternative_group || item.id || item.name.toLowerCase();
    byGroup.set(key, [...(byGroup.get(key) ?? []), item]);
  }
  const fallback = new Map([...byGroup.entries()].map(([id, members]) => {
    const strongest = members.reduce((best, item) =>
      (STATUS_ORDER[item.status] ?? 0) > (STATUS_ORDER[best.status] ?? 0) ? item : best,
    );
    return [id, { name: strongest.name,
      status: members.some((row) => row.unresolved_group) ? "review" : strongest.status,
      priority: members.some((row) => row.priority === "required") ? "required" : "preferred",
    }] as const;
  }));
  if (!groups) return [...fallback.values()];
  return groups.flatMap((group) => {
    const name = group.representative?.name ?? fallback.get(group.id)?.name;
    return name ? [{ name, status: group.scorable ? group.status : "review", priority: group.priority }] : [];
  });
}

/** Pure selection logic, exported for unit tests. */
export function selectRecommendations(matches: GapLike[], official?: ServerGroup[]): PracticeRecommendation[] {
  const groups = groupByRequirement(matches, official).sort((a, b) =>
    Number(b.priority === "required") - Number(a.priority === "required")
    || Number(b.status === "gap") - Number(a.status === "gap"),
  );
  const byTask = new Map<string, PracticeRecommendation>();
  for (const group of groups) {
    // unknown = not evidenced yet: guide to add evidence, never to learn a
    // skill the user may already have. Only confirmed gaps/partials map to courses.
    if (group.status !== "gap" && group.status !== "partial") continue;
    const text = normalize(group.name).replace(/检索增强(?:生成)?|向量检索/g, "rag").replace(/模型上下文协议/g, "mcp");
    for (const [key, value] of Object.entries(SKILL_MAP)) {
      if (text.includes(key) && !byTask.has(value.taskId)) {
        const { courseFile, taskUrl: override, ...rest } = value;
        byTask.set(value.taskId, {
          ...rest,
          courseUrl: tutorialUrl(courseFile),
          taskUrl: override ?? taskUrl(value.task),
        } as PracticeRecommendation);
        break;
      }
    }
  }
  const unresolved = [...new Set(groups.filter((g) => g.status === "unknown").map((g) => g.name))];
  if (unresolved.length) {
    byTask.set("evidence", {
      skill: "待核实能力", course: "先补证据",
      courseUrl: tutorialUrl("01-一张图看懂CareerLens.md"),
      task: "补充可核验材料", taskId: "evidence", taskUrl: REFLOW,
      reason: `${unresolved.join("、")}尚待核实。先提供可引用的证据，再决定是否安排学习。`,
      kind: "evidence",
    });
  }
  const review = [...new Set(groups.filter((group) => group.status === "review").map((group) => group.name))];
  if (review.length) {
    byTask.set("review", {
      skill: "招聘要求待核对", course: "", courseUrl: "", task: "先核对岗位原文",
      taskId: "review", taskUrl: "", kind: "review",
      reason: `${review.join("、")}的条件没有完整解析。请先打开岗位原文核对招聘方的要求。`,
    });
  }
  return [...byTask.values()];
}
