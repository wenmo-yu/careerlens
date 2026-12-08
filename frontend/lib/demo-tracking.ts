import { APPLICATION_STAGES, type ApplicationFields, type CareerGoal, type GoalFields, type JobApplication } from "./api";

type Store = {
  userId: string;
  goals: CareerGoal[];
  applications: JobApplication[];
  savedJobs: { id: string }[];
  analysis: { id: string };
  analysis2: { id: string };
  documentVersions: { id: string; kind: string }[];
};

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
