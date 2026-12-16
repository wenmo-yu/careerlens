import { APPLICATION_STAGES, type ApplicationFields, type CareerGoal, type GoalFields, type GoalOverview, type GoalOverviewFocus, type GoalOverviewJob, type GoalOverviewRequirement, type JobApplication } from "./api";

type Store = {
  userId: string;
  goals: CareerGoal[];
  applications: JobApplication[];
  savedJobs: { id: string; title: string }[];
  analysis: { id: string };
  analysis2: { id: string };
  documentVersions: { id: string; kind: string }[];
};

function demoGoalOverview(store: Store, goal: CareerGoal): GoalOverview {
  const jobs: GoalOverviewJob[] = goal.saved_job_ids.map((jobId) => {
    const job = store.savedJobs.find((row) => row.id === jobId);
    if (!job) return {
      saved_job_id: jobId, title: null, state: "deleted", analysis_id: null,
      candidate: null, reasons: ["saved_job_deleted"],
    };
    if (jobId === "sj-01") return {
      saved_job_id: jobId, title: job.title, state: "current", analysis_id: store.analysis.id,
      candidate: null, reasons: [], analyzed_at: "2026-12-01T09:20:00Z",
    };
    return {
      saved_job_id: jobId, title: job.title, state: "missing", analysis_id: null,
      candidate: null, reasons: ["job_not_analyzed"],
    };
  });
  const current = jobs.filter((job) => job.state === "current");
  const analyzedCurrent = current.length;
  const stale = jobs.filter((job) => job.state === "stale").length;
  const missing = jobs.filter((job) => job.state === "missing").length;
  const candidates = jobs.filter((job) => job.state === "candidate").length;
  const deleted = jobs.filter((job) => job.state === "deleted").length;
  const requirements: GoalOverviewRequirement[] = analyzedCurrent ? [{
    key: "skill:required:python:", name: "Python", category: "skill", priority: "required",
    minimum_level: null, alternative: false, alternative_names: null,
    jobs: current.map((job) => ({ saved_job_id: job.saved_job_id, status: "covered" as const })),
    sources: current.map((job) => ({
      analysis_id: job.analysis_id ?? "", requirement_ids: ["r-python"],
    })),
    job_count: analyzedCurrent, required_jobs: analyzedCurrent, preferred_jobs: 0,
    covered_jobs: analyzedCurrent, partial_jobs: 0, unknown_jobs: 0, gap_jobs: 0,
    status: "covered",
  }] : [];
  const focus: GoalOverviewFocus | null = current.length ? {
    saved_job_id: current[0].saved_job_id, analysis_id: current[0].analysis_id ?? "",
    title: current[0].title ?? "", has_learning_path: true, needs_review: false,
    score_applicable: true, skill_match_score: null, unresolved_required: false,
    required_unknown_count: 0, required_gap_count: 0,
    qualification_summary: { required_not_met: 0, required_unknown: 0 },
  } : null;
  const warnings = [
    ...jobs.filter((job) => job.state === "missing").map((job) => ({
      code: "job_not_analyzed", saved_job_id: job.saved_job_id,
      message: "岗位尚未分析，不计入要求聚合，也不算已满足。",
    })),
    ...jobs.filter((job) => job.state === "deleted").map((job) => ({
      code: "saved_job_deleted", saved_job_id: job.saved_job_id,
      message: "关联的收藏岗位已删除，未计入要求聚合。",
    })),
    ...(jobs.length ? [] : [{ code: "goal_has_no_jobs", saved_job_id: null, message: "目标尚未关联收藏岗位，暂无可聚合的要求。" }]),
  ];
  const problem = jobs.find((job) => ["deleted", "candidate", "missing", "stale"].includes(job.state));
  const decision = problem ? {
    primary: {
      priority: 3, code: `job_${problem.state}`,
      message: `岗位 ${problem.title ?? "收藏岗位"}：请先处理该岗位的分析状态。`,
      target: {
        pane: "matching" as const,
        detail: { savedJob: problem.saved_job_id },
        scope: "goal" as const,
      },
    },
    candidates: [], remaining_count: 0,
    counts: { jobs_needing_attention: 1, learning_tasks: 0 },
  } : {
    primary: {
      priority: 6, code: "prepare_outputs",
      message: "关键要求已处理，可整理成果与投递材料（不代表已就业）。",
      target: { pane: "dossier" as const, detail: {}, scope: "goal" as const },
    },
    candidates: [], remaining_count: 0,
    counts: { jobs_needing_attention: 0, learning_tasks: 0 },
  };
  return {
    schema: "goal_overview_v1",
    demo_scope: {
      mode: "static_case",
      note: "静态案例仅展示固定合成场景；候选检索、正式预算快照与真实 Agent 未执行。",
    },
    goal: {
      id: goal.id, title: goal.title, target_role: goal.target_role,
      weekly_hours: goal.weekly_hours, status: goal.status, revision: goal.revision,
    },
    counts: {
      linked_jobs: goal.saved_job_ids.length,
      jobs_present: goal.saved_job_ids.length - deleted,
      jobs_deleted: deleted,
      analyzed_current: analyzedCurrent,
      analyzed_stale: stale,
      not_analyzed: missing + candidates,
      missing,
      candidates,
    },
    complete: jobs.length > 0 && analyzedCurrent === jobs.length,
    focus,
    decision,
    jobs,
    requirements,
    actions: [],
    budget_preview: {
      algorithm: "sequential-weeks-v1",
      weekly_hours: goal.weekly_hours,
      shared_budget: true,
      total_hours: 0,
      total_weeks: 0,
      stages: [],
      needs_attention: [],
      unestimated: [],
      digest: "demo-budget-empty",
      note: "统一预算只读预览：同一技能跨岗位只计一次估算；正式目标计划存储未启用。",
    },
    warnings,
    disclaimer: "只读聚合：仅统计目标关联岗位中记录完整且仍然有效的分析；不修改画像、计划、进度或历史报告。",
  };
}

const failure = (status: number, detail: string) => Response.json({ detail }, { status });
const dateShape = (value: string, month = false) => !value || (month
  ? /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
  : /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value);

export function demoTracking(store: Store, path: string, method: string, body: string) {
  const url = new URL(path, "https://case.invalid");
  const [, resource, id, action] = url.pathname.split("/");
  if (resource !== "career-goals" && resource !== "job-applications") return undefined;
  const payload = body ? JSON.parse(body) : {};
  if ((payload.user_id ?? url.searchParams.get("user_id")) !== store.userId) return failure(404, "案例记录不存在。");
  const now = new Date().toISOString();
  if (resource === "career-goals") {
    if (method === "GET" && action === "overview" && id) {
      const goal = store.goals.find((record) => record.id === id);
      if (!goal) return failure(404, "找不到该案例目标。");
      return demoGoalOverview(store, goal);
    }
    if (method === "GET" && !id) return { items: store.goals };
    const existing = store.goals.find((record) => record.id === id);
    if (method === "DELETE" && existing) {
      store.goals = store.goals.filter((record) => record.id !== id);
      return { deleted: true };
    }
    if (method !== "POST" && method !== "PUT") return failure(404, "找不到该案例目标。");
    if (method === "PUT" && (!existing || existing.revision !== payload.expected_revision)) {
      return failure(existing ? 409 : 404, "目标已变化，请先核对最新记录。");
    }
    const { title, target_role, target_date, weekly_hours, status, saved_job_ids, note } = (payload.fields ?? payload) as GoalFields;
    if (!title?.trim() || !dateShape(target_date, true) || !Number.isInteger(weekly_hours)
      || weekly_hours < 0 || weekly_hours > 80 || !["active", "archived"].includes(status)
      || !Array.isArray(saved_job_ids) || saved_job_ids.length > 20
      || saved_job_ids.some((key) => !store.savedJobs.some((job) => job.id === key))) return failure(422, "请检查目标名称、日期、工时及岗位引用。");
    const next = { id: existing?.id ?? crypto.randomUUID(), title, target_role, target_date, weekly_hours,
      status, saved_job_ids, note, revision: (existing?.revision ?? -1) + 1, created_at: existing?.created_at ?? now, updated_at: now };
    store.goals = [next, ...store.goals.filter((record) => record.id !== id)];
    return next;
  }

  if (method === "GET" && !id) {
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    return { stages: APPLICATION_STAGES, items: store.applications
      .filter((row) => `${row.company} ${row.role_title}`.toLowerCase().includes(q))
      .map((row) => ({ ...row, links: {
        ...row.links,
        saved_job: row.links.saved_job && !store.savedJobs.some((job) => job.id === row.links.saved_job)
          ? "来源已删除" : row.links.saved_job,
        resume_document: row.links.resume_document && !store.documentVersions.some((doc) => doc.id === row.links.resume_document)
          ? "来源已删除" : row.links.resume_document,
      } })) };
  }
  const existing = store.applications.find((row) => row.id === id);
  if (id && !existing) return failure(404, "找不到该案例投递。");
  if (method === "DELETE" && id) {
    store.applications = store.applications.filter((record) => record.id !== id);
    return { deleted: true };
  }
  if (existing && payload.expected_revision !== existing.revision) return failure(409, "投递记录已变化，请先核对最新记录。");
  if (existing && action === "stage" && method === "POST") {
    const { stage, note } = payload as Pick<JobApplication, "stage" | "note">;
    if (!APPLICATION_STAGES.includes(stage)) return failure(422, "请选择有效的投递阶段。");
    const next = { ...existing, stage, revision: existing.revision + 1, updated_at: now,
      history: [...existing.history, { stage, at: now.slice(0, 10), note }] };
    store.applications = store.applications.map((row) => row.id === id ? next : row);
    return next;
  }
  if (method !== "POST" && method !== "PUT") return failure(404, "不支持此案例投递操作。");
  const { company, role_title, stage, applied_at, next_follow_up_at, note, saved_job_id, analysis_id, resume_document_id }
    = (payload.fields ?? payload) as ApplicationFields;
  if (!company?.trim() || !role_title?.trim() || !APPLICATION_STAGES.includes(stage)
    || !dateShape(applied_at) || !dateShape(next_follow_up_at)
    || (saved_job_id && !store.savedJobs.some((row) => row.id === saved_job_id))
    || (analysis_id && ![store.analysis.id, store.analysis2.id].includes(analysis_id))
    || (resume_document_id && !store.documentVersions.some((row) => row.id === resume_document_id && row.kind === "resume"))) {
    return failure(422, "请核对投递名称、日期和引用的案例资料。");
  }
  if (store.applications.some((row) => row.id !== id && row.company === company && row.role_title === role_title)) {
    return failure(409, "这家公司和岗位已在投递列表中。");
  }
  const history = existing?.history ?? [];
  const next: JobApplication = {
    id: existing?.id ?? crypto.randomUUID(), company, role_title, stage, applied_at, next_follow_up_at, note,
    history: existing?.stage === stage ? history : [...history, { stage, at: now.slice(0, 10), note: existing ? "编辑阶段" : "创建记录" }],
    links: {
      saved_job: saved_job_id === undefined ? existing?.links.saved_job : saved_job_id,
      analysis: analysis_id === undefined ? existing?.links.analysis : analysis_id,
      resume_document: resume_document_id === undefined ? existing?.links.resume_document : resume_document_id,
    },
    revision: (existing?.revision ?? -1) + 1, created_at: existing?.created_at ?? now, updated_at: now,
  };
  store.applications = [next, ...store.applications.filter((record) => record.id !== id)];
  return next;
}
