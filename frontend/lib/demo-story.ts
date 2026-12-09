import type { Match } from "./api";

function requirement(n: number, name: string, status: Match["status"], evidence_ids: string[], priority: Match["priority"] = "required"): Match {
  return { id: `m-0${n}`, name, status, priority, evidence_ids,
    ...(status === "gap" && { assessment_source: "user_confirmed" }) };
}

export const caseMatches = [
  requirement(1, "Python", "strong", ["ev-lc-01", "ev-lc-02", "ev-lc-05"]),
  requirement(2, "FastAPI", "strong", ["ev-lc-01", "ev-lc-02", "ev-lc-06"]),
  requirement(3, "LangGraph", "strong", ["ev-lc-01", "ev-lc-02", "ev-lc-03"]),
  requirement(4, "RAG", "strong", ["ev-lc-01", "ev-lc-02", "ev-lc-04"]),
  requirement(5, "PostgreSQL", "partial", ["ev-lc-01", "ev-lc-03"]),
  requirement(6, "Docker", "partial", ["ev-lc-01", "ev-lc-06", "ev-lc-07"]),
  requirement(7, "Agent", "strong", ["ev-lc-02", "ev-lc-03"]),
  requirement(8, "MCP", "unknown", [], "preferred"),
  requirement(9, "Kubernetes", "gap", [], "preferred"),
];

const weights = { required: 1, preferred: 0.5 };
const support = { strong: 1, partial: 0.65, gap: 0, unknown: 0 };
export function scoreCaseRequirements(matches: Match[]) {
  const contribution = matches.reduce((total, row) => total + weights[row.priority] * support[row.status], 0);
  const denominator = matches.reduce((total, row) => total + weights[row.priority], 0);
  return Number((100 * contribution / denominator).toFixed(1));
}
export const caseScore = scoreCaseRequirements(caseMatches);

export const demoStory = {
  person: "林澈",
  role: "AI Agent 开发实习生",
  summary: "计算机专业学生，做过 FastAPI 服务、LangGraph 多轮流程与 Qdrant 检索，希望转向 AI 应用开发。",
  statement: "我希望寻找 AI Agent 或 LLM 应用开发岗位。使用 Python、FastAPI 和 LangGraph 构建过多轮 Agent；使用 Qdrant 实现 RAG 检索，并通过 Docker 完成服务部署。熟悉 PostgreSQL、React 和 TypeScript。",
  jd: "要求熟悉 Python、FastAPI、LangGraph、RAG、PostgreSQL，了解 Docker，能搭建多轮 Agent。加分项：Kubernetes 部署经验；MCP 工具开发经验。",
} as const;

export const caseEvidenceExample = "补充材料：我为课程项目保存了 PostgreSQL 查询执行计划，并记录了加索引前后的对比。这是虚构练习材料，尚待核对。";

export const caseQuestions = [
  { id: "agent-evidence", question: "为什么认为我适合 Agent 开发？" },
  { id: "skill-gap", question: "MCP 待核实和 Kubernetes 缺口有什么区别？" },
] as const;
