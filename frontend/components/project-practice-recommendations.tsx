"use client";

// 只依赖展示所需的最小结构，不引入业务类型，避免与 API 定义耦合。
type GapLike = { name: string; status: string };

type PracticeRecommendation = {
  skill: string;
  course: string;
  task: string;
  taskId: string;
  reason: string;
};

// 静态映射：把常见技能缺口对应到现行课程与改造任务。
// 这是教学导航，不声称"学完就能满足岗位要求"，也不自动判断用户真实能力。
const SKILL_MAP: Record<string, PracticeRecommendation> = {
  rag: {
    skill: "RAG 检索", course: "10–17 · 检索与知识", task: "A4 RAG 检索质量优化", taskId: "A4",
    reason: "练习分块、混合检索与引用回查，用固定评测集做前后对照。",
  },
  retrieval: {
    skill: "检索", course: "10–17 · 检索与知识", task: "A4 RAG 检索质量优化", taskId: "A4",
    reason: "从相似度走到引用校验，理解相似不等于支持。",
  },
  qdrant: {
    skill: "Qdrant", course: "11–12 · 索引与混合检索", task: "A4 RAG 检索质量优化", taskId: "A4",
    reason: "理解向量索引是可从证据重建的派生状态。",
  },
  mcp: {
    skill: "MCP", course: "50–54 · 受控执行", task: "A8 桌面与 MCP 扩展", taskId: "A8",
    reason: "按准入白名单接一个只读工具，保留拒绝与超时证据。",
  },
  agent: {
    skill: "Agent 开发", course: "26–33 · Agent 核心", task: "A5 面试复盘 Agent", taskId: "A5",
    reason: "练状态图路由、工具调用与三道门，写入前要用户确认。",
  },
  langgraph: {
    skill: "LangGraph", course: "27–30 · 状态图与会话", task: "A5 面试复盘 Agent", taskId: "A5",
    reason: "从固定拓扑图开始，理解状态与分支。",
  },
  "task runtime": {
    skill: "任务运行时", course: "34–41 · 可靠运行时", task: "A6 后台任务可靠性", taskId: "A6",
    reason: "用幂等键、租约与 SSE 事件重放做恢复实验。",
  },
  "background task": {
    skill: "后台任务", course: "34–41 · 可靠运行时", task: "A6 后台任务可靠性", taskId: "A6",
    reason: "练习取消、重复事件与 Worker 租约过期场景。",
  },
  resume: {
    skill: "简历与求职材料", course: "42–49 · 完整产品", task: "A3 求职跟踪工作台", taskId: "A3",
    reason: "把岗位、简历版本与投递状态串成可回查的过程。",
  },
  "job tracking": {
    skill: "求职跟踪", course: "42–49 · 完整产品", task: "A3 求职跟踪工作台", taskId: "A3",
    reason: "在现有收藏与档案上扩展，不另造平行实现。",
  },
};

function normalize(name: string) {
  return name.toLowerCase().replace(/[\s/_\-]+/g, " ").trim();
}

function recommend(match: GapLike): PracticeRecommendation | null {
  const text = normalize(match.name);
  for (const [key, value] of Object.entries(SKILL_MAP)) {
    if (text.includes(key)) return value;
  }
  return null;
}

export function ProjectPracticeRecommendations({ matches }: { matches: GapLike[] }) {
  const gaps = matches.filter((m) => m.status === "gap" || m.status === "partial" || m.status === "unknown");
  const seen = new Set<string>();
  const items: PracticeRecommendation[] = [];
  for (const gap of gaps) {
    const rec = recommend(gap);
    if (rec && !seen.has(rec.taskId)) {
      seen.add(rec.taskId);
      items.push(rec);
    }
  }
  if (!items.length) return null;

  return (
    <section className="practice-recommendations" aria-label="与你的目标岗位相关的项目实践">
      <div className="section-heading">
        <span className="site-kicker">PRACTICE / FROM GAP TO PORTFOLIO</span>
        <h3>与你的目标岗位相关的项目实践</h3>
        <p>下面是按缺口名称匹配的练习方向，不是能力评价，也不保证学完即满足岗位要求。</p>
      </div>
      <div className="practice-grid">
        {items.map((item) => (
          <article key={item.taskId} className="practice-card">
            <span className="practice-skill">{item.skill}</span>
            <strong>{item.task}</strong>
            <p className="practice-reason">{item.reason}</p>
            <p className="practice-course">推荐课程：{item.course}</p>
            <div className="practice-links">
              <a href={`https://wenmo-yu.github.io/careerlens/#/`} target="_blank" rel="noreferrer">查看课程</a>
              <a href="https://github.com/wenmo-yu/careerlens/tree/main/tutorials/%E4%B8%AA%E4%BA%BA%E4%BD%9C%E5%93%81" target="_blank" rel="noreferrer">查看改造任务</a>
            </div>
          </article>
        ))}
      </div>
      <p className="practice-note">
        完成后可到「档案与产出」记录实践成果，再走
        <a href="https://github.com/wenmo-yu/careerlens/blob/main/tutorials/%E4%B8%AA%E4%BA%BA%E4%BD%9C%E5%93%81/07-%E6%8A%8A%E5%AE%9E%E8%B7%B5%E6%88%90%E6%9E%9C%E5%B8%A6%E5%9B%9E%E8%81%8C%E4%B8%9A%E6%A1%A3%E6%A1%88.md" target="_blank" rel="noreferrer">成果回流指南</a>
        ，把真实做过的事带回职业档案。
      </p>
    </section>
  );
}
