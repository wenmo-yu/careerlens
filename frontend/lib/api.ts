import { readRunEvents } from "./run-events";
import type { WorkspacePane } from "./workspace-routes";
import { demoCaseActive, demoResponse, demoStreamEvents, publicDemoForced } from "./demo-case";
import {
  desktopAvailable, desktopServer, desktopSessionToken, LOCAL_DESKTOP_API, normalizeDesktopServer,
  selectDesktopServer,
} from "./desktop";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

export function workspaceServiceIdentity() {
  return desktopServer() ?? API_URL;
}

/** D1: safe, stable messages; never expose raw server internals. */
export function describeApiError(error: unknown, fallback = "操作未完成，请重试。"): string {
  if (!(error instanceof ApiError)) return fallback;
  switch (error.status) {
    case 401: return "登录状态已失效，请重新连接工作区后重试。";
    case 403: return "当前权限不足以完成此操作，请检查工作区权限。";
    case 404: return "目标记录已不存在或不可访问，请返回列表确认。";
    case 409: return "记录已变化，请重新确认当前内容后再提交。";
    case 410: return "该记录已因隐私清理不可用，历史版本仍可查看。";
    case 422: return "填写内容不符合要求，请检查标出的输入。";
    case 429: return "操作过于频繁，请稍后重试。";
    default: return error.status >= 500 ? "服务暂时不可用，请重试。" : fallback;
  }
}

export const SESSION_CHANGE = "careerlens-session-change";
const SESSION_STORAGE_KEY = "careerlens_access_token";
let requestScope = new AbortController();

export class ApiError extends Error {
  // 不用构造器参数属性（parameter properties）：
  // 单测的 node --experimental-strip-types 只做类型剥离，不支持该语法。
  readonly status: number;
  readonly submissionRejected: boolean;
  constructor(status: number, message: string, submissionRejected = false) {
    super(message);
    this.status = status;
    this.submissionRejected = submissionRejected;
  }
}

export type ProfileItem = {
  id: string;
  user_id?: string;
  category: string;
  name: string;
  level: number;
  confidence: number;
  evidence_ids: string[];
  details?: Record<string, unknown>;
  updated_at?: string;
};

export type Profile = {
  user_id: string;
  items: ProfileItem[];
  count: number;
  freshness?: {
    status: "needs_evidence" | "needs_build" | "legacy_unknown" | "stale" | "current";
    evidence_revision: number;
    profile_revision: number;
    built_from_evidence_revision: number | null;
  };
};

export type ProfileProposal = {
  id: string;
  user_id: string;
  message: string;
  changes: Array<{
    action: "upsert" | "remove";
    category: string;
    name: string;
    level: number;
    confidence: number;
  }>;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  resolved_at: string | null;
};

export type Match = {
  id?: string;
  name: string;
  priority: "required" | "preferred";
  status: "strong" | "partial" | "gap" | "unknown";
  assessment_source?: "user_confirmed";
  alternative_group?: string;
  unresolved_group?: boolean;
  conflicting_evidence_ids?: string[];
  raw_quote?: string;
  confidence?: number;
  evidence_ids: string[];
};

export type JobSelfAssessment = {
  confirmed_gaps: string[];
  education: "" | "associate" | "bachelor" | "master" | "doctorate" | null;
};

export type RequirementReviewCandidate = {
  evidence_id: string;
  source_name?: string;
  quote: string;
  reference_check: "exact_quote" | "reference_only" | "normalized_match";
  semantic_review: "not_reviewed" | "not_applicable" | "partial" | "supported" | "unsupported" | "conflicting";
  claim_type?: "fact" | "advice" | "self_report" | "plan_goal";
  requires_evidence?: boolean;
  review_reason?: string;
  confirmation: "unconfirmed" | "confirmed" | "rejected";
  review_method?: string;
};

export type RequirementReview = {
  requirement_id?: string | null;
  requirement_name?: string | null;
  priority?: "required" | "preferred";
  baseline_status: Match["status"];
  review_status: "not_checked" | "candidates_found" | "no_candidate" | "degraded" | "conflicting";
  candidates: RequirementReviewCandidate[];
  diagnostics?: { reason?: string | null; backend?: string; candidate_count?: number };
};

export type AnalysisAvailability = {
  id: string;
  saved_job_id?: string | null;
  freshness: "current" | "historical";
  freshness_reasons: string[];
  source_status: "linked_current" | "linked_edited" | "linked_deleted" | "unlinked";
  capabilities: {
    view_history: boolean;
    generate_current_report: boolean;
    use_as_current_job: boolean;
  };
  analysis_schema_version: number;
};

export type JobAnalysis = {
  id: string;
  user_id: string;
  saved_job_id?: string | null;
  availability?: AnalysisAvailability | null;
  title: string;
  jd_text: string;
  score: number;
  score_applicable?: boolean | null;
  skill_match_score?: number | null;
  // 1 = written before requirement review; old payloads omit both fields.
  analysis_schema_version?: number;
  review_status?: "not_checked" | "candidates_found" | "no_candidate" | "degraded" | "conflicting";
  matches: Match[];
  gaps: Match[];
  learning_path: Array<{
    stage: number;
    skill: string;
    weeks: number;
    start_week?: number;
    estimated_hours?: number;
    current_level?: number;
    goal: string;
    deliverables: string[];
    source_evidence_ids?: string[];
  }>;
  report: {
    summary: string;
    recommendation: string;
    claim_policy: string;
    required_gap_count?: number;
    required_unknown_count?: number;
    weekly_hours?: number;
    self_assessment?: JobSelfAssessment;
    unresolved_required?: boolean;
    unplanned_gaps?: string[];
    analysis_schema_version?: number;
    requirement_reviews?: RequirementReview[];
    review_diagnostics?: {
      status: string;
      reason?: string | null;
      requirements_checked?: number;
      requirements_attempted?: number;
      requirements_pending?: number;
      requirements_unchecked?: number;
      unchecked?: Array<{ requirement_id?: string; requirement_name?: string; reason: string }>;
      partial_coverage?: boolean;
      candidates?: number;
      degraded_requirements?: number;
      truncated?: boolean;
    };
    group_results?: Array<Pick<Match, "priority" | "status"> & {
      id: string; scorable: boolean; representative?: Pick<Match, "name">;
    }>;
    match_coverage?: {
      assessed_groups: number;
      total_skill_groups: number;
      coverage: number | null;
      qualification_checks: Array<{
        requirement_id: string; name: string; status: "unknown" | "met" | "not_met";
        priority?: "required" | "preferred";
      }>;
    };
  };
};

export type CareerReport = {
  id: string;
  user_id: string;
  job_analysis_id: string;
  version: number;
  title: string;
  content: {
    executive_summary: string;
    interview_pitch: string;
    claim_policy: string;
    core_capabilities: Array<{
      name: string;
      category: string;
      level: number;
      confidence: number;
      evidence_ids: string[];
    }>;
    evidence_catalog: Array<{ id: string; source_type: string; source_name: string }>;
    career_direction: { primary_role: string; match_score: number | null; recommendation: string };
    job_matching: Match[];
    skill_gaps: Match[];
    learning_path: JobAnalysis["learning_path"];
    learning_schedule_version_id?: string | null;
    learning_schedule_version?: number;
    action_plan: string[];
    user_note?: string;
    self_exploration?: Array<{ instrument: string; version: string; scores: Record<string, unknown> }>;
    referenced_evidence_ids: string[];
  };
  markdown: string;
  model_diagnostics: { provider: string; model: string; fallback: boolean; reason?: string };
  is_stale: boolean;
  created_at: string;
};

export type KnowledgeMode = "rag" | "wiki" | "hybrid";

export type WikiPage = {
  id: string;
  slug: string;
  title: string;
  content: string;
  version: number;
  chunk_refs: string[];
};

export type EvidenceItem = {
  id: string;
  user_id?: string;
  source_type: string;
  source_name: string;
  content: string;
  content_type?: string;
  chunk_index?: number;
  source_metadata?: Record<string, unknown>;
  created_at?: string;
};

export type EvidenceBatch = {
  items: EvidenceItem[];
  count: number;
  parse_status?: string | null;
  source_document_id?: string | null;
  readable_count?: number;
  ocr_pending_count?: number;
  duplicate_count?: number;
  warnings?: string[];
};

export type ChatResult = {
  thread_id: string;
  intent: string;
  answer: string;
  evidence: Array<{
    source_kind?: "rag";
    evidence_id: string;
    score: number;
    source_name: string;
    content: string;
    rerank_score: number;
    retrieval_method: string;
  } | {
    source_kind: "wiki";
    page_id: string;
    slug: string;
    title: string;
    content: string;
    chunk_refs: string[];
  }>;
  retrieval: {
    mode?: KnowledgeMode;
    backend?: string;
    fusion?: string;
    knowledge_fusion?: string;
    reranker?: string;
    fallback?: boolean;
    reason?: string;
  };
  model: { provider: string; model: string; fallback: boolean; reason?: string };
  messages: Array<{ role: string; content: string; intent?: string | null; created_at?: string | null }>;
};

export type EvaluationRun = {
  id: string;
  dataset_name: string;
  profile_extraction_f1: number;
  evidence_recall_at_k: number;
  supported_claim_rate: number;
  requirement_matching_f1: number;
  metrics: { case_count: number; query_count: number; claim_count: number; recall_k: number };
  details: {
    regression?: {
      status: "passed" | "failed";
      minimums: Record<string, number>;
      failures: RegressionFailure[];
    };
  };
  created_at: string;
};

export type RegressionFailure = {
  metric: string;
  actual: number;
  minimum: number;
  delta: number;
};

export type RegressionResult = {
  status: "passed" | "failed";
  run: EvaluationRun;
  minimums: Record<string, number>;
  failures: RegressionFailure[];
};

export type ObservabilitySummary = {
  scope: "process_recent";
  window_size: number;
  request_count: number;
  success_rate: number;
  average_latency_ms: number;
  p95_latency_ms: number;
  prompt_tokens: number;
  completion_tokens: number;
  estimated_cost_usd: number;
  pricing_status?: "configured" | "unknown" | "partial";
  status_counts: Record<string, number>;
  providers: Record<string, number>;
};

export type AccessTokenCreated = {
  id: string;
  user_id: string;
  name: string;
  scopes: string[];
  token: string;
  created_at: string;
};

export type AuditEvent = {
  id: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
};

export type AccountDeletionResult = {
  deleted: boolean;
  receipt_id: string;
  deleted_counts: Record<string, number>;
  vector_result: Record<string, unknown>;
  checkpoint_result: { status: string; deleted: number };
  cleanup_status: "pending" | "completed" | "failed" | "unknown";
  created_at: string;
};

function accessTokenKey(server = desktopServer()) {
  return server ? SESSION_STORAGE_KEY + ":" + server : SESSION_STORAGE_KEY;
}

function accessToken(key = accessTokenKey()) {
  return typeof window === "undefined" ? null : window.sessionStorage.getItem(key);
}

export async function connectDesktopServer(address: string, token: string): Promise<WorkspaceSession> {
  if (!desktopAvailable()) throw new Error("请在桌面客户端中切换连接。");
  const server = normalizeDesktopServer(address);
  const response = await fetch(server + "/auth/me", {
    headers: { Authorization: "Bearer " + token },
    redirect: "error", credentials: "omit", cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw await responseError(response);
  const session = await response.json() as WorkspaceSession;
  if (!session.user_id || !["optional", "required"].includes(session.mode)) {
    throw new Error("服务器未确认此令牌对应的工作区身份。");
  }
  window.sessionStorage.setItem(accessTokenKey(server), token);
  selectDesktopServer(server);
  resetWorkspaceRequests();
  return session;
}

export function selectLocalDesktopServer() {
  selectDesktopServer(null);
  resetWorkspaceRequests();
}

export function resetWorkspaceRequests() {
  requestScope.abort();
  requestScope = new AbortController();
}

export function workspaceRequestSignal() {
  return requestScope.signal;
}

export type WorkspaceSession = {
  mode: "disabled" | "optional" | "required";
  user_id: string | null;
  scopes: string[];
  can_operate: boolean;
  registration_enabled: boolean;
};

export function getWorkspaceSession(signal?: AbortSignal) {
  return request<WorkspaceSession>("/auth/me", { signal });
}

export type ReviewDecision = {
  id: string; analysis_id: string; requirement_id: string; evidence_id: string;
  decision: "maybe_support" | "irrelevant" | "contradiction" | "uncertain";
  status: "draft" | "withdrawn"; note: string; revision: number;
  profile_effect: "draft_only";
};

export function listReviewDecisions(analysisId: string, userId: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ user_id: userId });
  return request<{ items: ReviewDecision[] }>(
    `/reviews/analyses/${encodeURIComponent(analysisId)}/decisions?${params}`, { signal },
  );
}

export function recordReviewDecision(analysisId: string, payload: {
  user_id: string; requirement_id: string; evidence_id: string;
  decision: ReviewDecision["decision"]; note?: string; expected_revision?: number;
}) {
  return request<ReviewDecision>(
    `/reviews/analyses/${encodeURIComponent(analysisId)}/decisions`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function withdrawReviewDecision(decisionId: string, payload: {
  user_id: string; expected_revision: number;
}) {
  return request<ReviewDecision>(
    `/reviews/decisions/${encodeURIComponent(decisionId)}/withdraw`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export type RunRequest =
  | { operation: "job_analysis"; input: {
    title: string; jd_text: string; weekly_hours: number; self_assessment?: JobSelfAssessment;
    saved_job_id?: string;
  } }
  | { operation: "report"; input: { job_analysis_id: string; assessment_result_ids?: string[]; schedule_version_id?: string | null } }
  | { operation: "wiki_compile"; input: {
      slug: string; title: string; evidence_ids: string[]; base_version?: number;
    }; requires_confirmation?: boolean };

export type RunStatus = "queued" | "running" | "waiting_confirmation" |
  "succeeded" | "failed" | "cancelled" | "interrupted";

export type BackgroundRun = {
  id: string;
  user_id: string;
  cancel_outcome?: "cancelled" | "already_cancelled" | "already_terminal";
  operation: RunRequest["operation"] | "file_import" | "media_import" | "agent_turn";
  session_id?: string | null;
  status: RunStatus;
  confirmation: string;
  attempts: number;
  event_seq: number;
  error_code: string | null;
  result: null | {
    job_analysis_id?: string;
    report_id?: string;
    wiki_slug?: string;
    count?: number;
    parse_status?: string;
    source_document_id?: string;
    readable_count?: number;
    ocr_pending_count?: number;
    duplicate_count?: number;
    warnings?: string[];
    evidence_ids?: string[];
    version?: number;
    saved_outputs?: Array<{ id: string; kind: "analysis" | "report" | "proposal"; title: string }>;
  };
  created_at: string;
};

export type RunEvent = {
  run_id: string;
  seq: number;
  generation: number;
  event_type: string;
  data: {
    step?: string;
    reason?: string;
    attempt?: number;
    citation_count?: number;
    duration_ms?: number;
    error_type?: string;
    fallback?: boolean;
    block_count?: number;
    text?: string;
    turn?: number;
    tool?: string;
    team_id?: string;
  };
};

export const terminalRun = (status: RunStatus) =>
  status === "succeeded" || status === "failed" || status === "cancelled";

const runQuery = (userId: string) => new URLSearchParams({ user_id: userId }).toString();
const runPath = (userId: string, id: string, suffix = "") =>
  `/runs/${encodeURIComponent(id)}${suffix}?${runQuery(userId)}`;

export function createRun(userId: string, payload: RunRequest, key: string) {
  return request<BackgroundRun>("/runs", {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: JSON.stringify({ user_id: userId, ...payload }),
  });
}

export function createUploadRun(userId: string, file: File, media: boolean, key: string) {
  const form = new FormData();
  form.append("user_id", userId);
  form.append("upload", file);
  form.append("media", String(media));
  return upload<BackgroundRun>("/runs/uploads", form, { "Idempotency-Key": key });
}

export function listRuns(userId: string, signal?: AbortSignal, sessionId?: string) {
  const query = new URLSearchParams({ user_id: userId });
  if (sessionId) query.set("session_id", sessionId);
  return request<BackgroundRun[]>("/runs?" + query, { signal });
}

export function getRun(userId: string, id: string, signal?: AbortSignal) {
  return request<BackgroundRun>(runPath(userId, id), { signal });
}

export function cancelRun(userId: string, id: string) {
  return request<BackgroundRun>(runPath(userId, id, "/cancel"), { method: "POST" });
}

export function decideRun(userId: string, id: string, approve: boolean) {
  return request<BackgroundRun>(runPath(userId, id, "/decision"), {
    method: "POST", body: JSON.stringify({ approve }),
  });
}

export async function streamRun(
  userId: string, id: string, after: number,
  signal: AbortSignal, onEvent: (event: RunEvent) => void,
) {
  if (typeof window !== "undefined" && demoStreamEvents(runPath(userId, id, "/stream"), onEvent)) return;
  const response = await scopedFetch(runPath(userId, id, "/stream"), {
    headers: {
      Accept: "text/event-stream", "Last-Event-ID": String(after),
    },
    signal, cache: "no-store",
  });
  if (!response.ok) throw await responseError(response);
  if (!response.body) throw new Error("任务进度响应缺少事件流。");
  await readRunEvents(response.body, (event) => onEvent(event as RunEvent));
}

export function getJobAnalysis(id: string) {
  return request<JobAnalysis>(`/jobs/${encodeURIComponent(id)}`);
}

export function getCareerReport(id: string) {
  return request<CareerReport>(`/reports/${encodeURIComponent(id)}`);
}

export function setAccessToken(token: string) {
  window.sessionStorage.setItem(accessTokenKey(), token);
  resetWorkspaceRequests();
  window.dispatchEvent(new Event(SESSION_CHANGE));
}

export function clearAccessToken() {
  window.sessionStorage.removeItem(accessTokenKey());
  resetWorkspaceRequests();
  window.dispatchEvent(new Event(SESSION_CHANGE));
}

async function scopedFetch(path: string, init: RequestInit = {}) {
  if (typeof window !== "undefined" && demoCaseActive()) {
    const mocked = demoResponse(path, init);
    if (mocked === undefined) {
      throw new ApiError(409, publicDemoForced() ? "演示模式暂不开放此操作。" : "此操作在林澈案例中暂不可用。请返回自己的工作区后再试。", true);
    }
    if (mocked instanceof Response) return mocked;
    return typeof mocked === "string"
      ? new Response(mocked, {
        headers: { "Content-Type": path.endsWith("/download?format=doc")
          ? "application/msword;charset=utf-8" : "text/plain;charset=utf-8" },
      })
      : Response.json(mocked);
  }
  const scope = requestScope.signal;
  const server = desktopServer();
  const base = server ?? API_URL;
  const key = accessTokenKey(server);
  const localToken = base === LOCAL_DESKTOP_API ? await desktopSessionToken() : null;
  const token = localToken ?? accessToken(key);
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  scope.throwIfAborted();
  const response = await fetch(base + path, {
    ...init, headers, signal: init.signal ? AbortSignal.any([scope, init.signal]) : scope,
    ...(server || localToken ? { redirect: "error", credentials: "omit" } : {}),
  });
  scope.throwIfAborted();
  if (response.status === 401 && localToken) {
    throw new ApiError(401, "本机凭证已失效，请退出桌面客户端后重新打开。");
  }
  if (response.status === 401 && token && token === accessToken(key)) {
    clearAccessToken();
    throw new ApiError(401, "会话已失效，请重新连接。");
  }
  return response;
}

async function responseError(response: Response) {
  const payload = await response.json().catch(() => null);
  const message = typeof payload?.detail === "string" ? payload.detail
    : response.status === 403 ? "当前身份没有权限执行此操作。"
    : response.status === 422 ? "输入未通过校验，请检查后重试。"
    : `请求失败（HTTP ${response.status}）。`;
  return new ApiError(
    response.status, message, response.headers.get("X-Submission-Outcome") === "rejected",
  );
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (typeof window !== "undefined") {
    const mocked = demoResponse(path, init);
    if (mocked !== undefined) {
      // F2: 演示模式也会返回 409/422 等错误响应，必须与真实分支走同一套错误处理。
      if (mocked instanceof Response) {
        if (!mocked.ok) throw await responseError(mocked);
        return mocked.json() as Promise<T>;
      }
      return mocked as T;
    }
  }
  const response = await scopedFetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) throw await responseError(response);
  return response.json() as Promise<T>;
}

async function upload<T>(path: string, form: FormData, headers?: Record<string, string>): Promise<T> {
  if (typeof window !== "undefined") {
    const mocked = demoResponse(path, { method: "POST", body: form });
    if (mocked !== undefined) {
      if (mocked instanceof Response) {
        if (!mocked.ok) throw await responseError(mocked);
        return mocked.json() as Promise<T>;
      }
      return mocked as T;
    }
  }
  const response = await scopedFetch(path, {
    method: "POST",
    headers,
    body: form,
  });
  if (!response.ok) throw await responseError(response);
  return response.json() as Promise<T>;
}

async function requestText(path: string): Promise<string> {
  if (typeof window !== "undefined") {
    const mocked = demoResponse(path);
    if (mocked !== undefined) {
      if (mocked instanceof Response) {
        if (!mocked.ok) throw await responseError(mocked);
        return mocked.text();
      }
      return typeof mocked === "string" ? mocked : JSON.stringify(mocked);
    }
  }
  const response = await scopedFetch(path);
  if (!response.ok) throw await responseError(response);
  return response.text();
}

export function importEvidence(userId: string, content: string) {
  return request<EvidenceBatch>("/evidence/text", {
    method: "POST",
    body: JSON.stringify({
      user_id: userId,
      source_type: "self_statement",
      source_name: "career-workspace",
      content,
    }),
  });
}

export function importBilibiliExport(userId: string, file: File) {
  const form = new FormData();
  form.append("user_id", userId);
  form.append("upload", file);
  return upload<{ created_count: number; skipped_count: number; duplicate_count: number }>(
    "/connectors/bilibili/import",
    form,
  );
}

export function importWeiboExport(userId: string, file: File) {
  const form = new FormData();
  form.append("user_id", userId);
  form.append("upload", file);
  return upload<{ created_count: number; skipped_count: number; duplicate_count: number }>(
    "/connectors/weibo/import",
    form,
  );
}

export type SourceSpec = {
  key: string;
  label: string;
  auth_level: "A" | "B" | "T" | "C";
  auth_label: string;
  formats: string[];
  endpoint: string | null;
  available: boolean;
  evidence_kind: string;
  note: string;
};

export function getSourceRegistry() {
  return request<{ sources: SourceSpec[] }>("/connectors/registry");
}

export function importPublicLinks(userId: string, cards: Array<{
  url: string; title: string; note?: string; confirmed: boolean;
}>) {
  return request<{ created_count: number; skipped_count: number; duplicate_count: number }>(
    "/connectors/public-link/import",
    { method: "POST", body: JSON.stringify({ user_id: userId, cards }) },
  );
}

export type GitHubPreview = {
  choices: Array<{ repo: string; name: string; snapshot: string; content: string; visibility: string }>;
  diagnostics: Array<{ repo: string; status: string; message: string }>;
};
export function previewGitHubRepos(userId: string, token: string, repos: string[]) {
  return request<GitHubPreview>("/connectors/github/preview", {
    method: "POST", body: JSON.stringify({ user_id: userId, token, repos }),
  });
}
export function importGitHubRepos(userId: string, token: string, repos: string[], reviewed?: Record<string, string>) {
  return request<{
    created_count: number; skipped_count: number; duplicate_count: number; connector: string;
    source_items_created: number; evidence_chunks_created: number; skipped_sources: number;
    duplicate_sources: number; diagnostics: GitHubPreview["diagnostics"];
  }>(
    "/connectors/github/import",
    { method: "POST", body: JSON.stringify({ user_id: userId, token, repos, reviewed_snapshots: reviewed }) },
  );
}

export function importBrowserCapture(userId: string, file: File) {
  const form = new FormData();
  form.append("user_id", userId);
  form.append("upload", file);
  return upload<{ created_count: number; skipped_count: number; duplicate_count: number }>(
    "/connectors/browser/import",
    form,
  );
}

export function importMedia(userId: string, file: File) {
  const form = new FormData();
  form.append("user_id", userId);
  form.append("source_type", "personal_media");
  form.append("upload", file);
  return upload<{ count: number }>("/evidence/media", form);
}

export function importFile(userId: string, file: File) {
  const form = new FormData();
  form.append("user_id", userId);
  form.append("source_type", "resume");
  form.append("upload", file);
  return upload<EvidenceBatch>("/evidence/file", form);
}

export function rebuildProfile(userId: string) {
  return request<Profile>(`/profiles/${encodeURIComponent(userId)}/rebuild`, { method: "POST" });
}

export function getProfile(userId: string) {
  return request<Profile>(`/profiles/${encodeURIComponent(userId)}`);
}

export function getProfileOverview(userId: string) {
  return request<{
    user_id: string;
    evidence_count: number;
    source_document_count: number;
    readable_evidence_count: number;
    profile_item_count: number;
    confirmed_item_count: number;
    self_report_item_count: number;
    coverage: { supported: number; weak: number; missing: number };
    by_category: Record<string, number>;
    assessments: Array<{
      instrument: string; title: string | null; version: string;
      code: string | null; taken_at: string; note: string;
    }>;
    generated_at: string;
    methodology: string;
  }>(`/profiles/${encodeURIComponent(userId)}/overview`);
}

export function getAgentManifest(userId: string) {
  return request<{
    schema_version: string;
    user_id: string;
    writable_policy: string;
    active_dimensions: string[];
    enabled_dimensions: string[];
    capabilities: Array<{
      name: string;
      endpoint: string;
      requires_scope: string;
      evidence_policy: string;
    }>;
    notes: string[];
  }>(`/profiles/${encodeURIComponent(userId)}/agent-manifest`);
}

export function listEvidence(userId: string, limit = 100) {
  const query = new URLSearchParams({ user_id: userId, limit: String(limit) });
  return request<EvidenceBatch>(`/evidence?${query}`);
}

export function getEvidence(id: string) {
  return request<EvidenceItem>("/evidence/" + encodeURIComponent(id));
}

export type RoleTemplate = {
  role_id: string;
  name: string;
  family: string;
  typical_tasks: string[];
  required_skills: string[];
  nice_to_have: string[];
  entry_evidence: string[];
  growth_path: string[];
  source_note: string;
};

export type Course = {
  course_id: string;
  title: string;
  skill: string;
  level: string;
  format: string;
  provider: string;
  estimated_hours: number;
  cost: string;
  prerequisites: string[];
  url: string;
  license: string;
  language: string;
  last_checked_at: string;
  alternative_ids: string[];
  verification: string;
};

export type RoleSuggestion = {
  role_id: string;
  name: string;
  family: string;
  matched_required: string[];
  matched_nice_to_have: string[];
  gaps: string[];
  evidence_ids: string[];
  reason: string;
  typical_tasks: string[];
  growth_path: string[];
  source_note: string;
  coverage: number;
};

export type SavedJob = {
  id: string;
  title: string;
  jd_text: string;
  source_type: string;
  source_url: string | null;
  notes: string;
  created_at: string;
  revision: string;
};

export type SavedJobComparison = SavedJob & {
  analysis?: { freshness: "missing" | "stale" } | {
    freshness: "current";
    analysis_id: string;
    skill_match_score: number | null;
    unresolved_required: boolean;
    required_unknown_count: number;
    required_gap_count: number;
    qualification_summary: { required_not_met: number; required_unknown: number };
    coverage: NonNullable<JobAnalysis["report"]["match_coverage"]>;
    estimated_hours: number;
    recommendation: string;
  };
};

export type LearningPlanStep = JobAnalysis["learning_path"][number] & {
  priority?: string;
  target_level?: number;
  resources?: Array<{ course_id: string; title: string; url: string; estimated_hours: number; prerequisites: string[] }>;
  verification?: string;
  progress_status?: string;
};

export function getRoles() { return request<RoleTemplate[]>("/catalog/roles"); }
export function getCourses() { return request<Course[]>("/catalog/courses"); }
export function recommendRoles(userId: string, limit = 5) {
  return request<RoleSuggestion[]>("/recommendations/roles", {
    method: "POST", body: JSON.stringify({ user_id: userId, limit }),
  });
}
export function saveJob(payload: {
  user_id: string; title: string; jd_text: string; source_type?: string;
  source_url?: string | null; notes?: string; analysis_id?: string;
}) { return request<SavedJob>("/saved-jobs", { method: "POST", body: JSON.stringify(payload) }); }
export function getSavedJob(userId: string, id: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ user_id: userId });
  return request<SavedJob>(
    `/saved-jobs/${encodeURIComponent(id)}?${params}`, { signal },
  );
}

export function listSavedJobs(userId: string, q = "", offset = 0, limit = 11) {
  const query = new URLSearchParams({ user_id: userId, q, offset: String(offset), limit: String(limit) });
  return request<SavedJob[]>(`/saved-jobs?${query}`);
}
export function updateSavedJob(userId: string, row: SavedJob) {
  const { id, title, jd_text, source_type, source_url, notes, revision } = row;
  return request<SavedJob>(`/saved-jobs/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify({ user_id: userId, title, jd_text, source_type, source_url, notes, revision }),
  });
}
export type JobHistoryEntry = {
  id: string; title: string; created_at: string; freshness: "current" | "historical";
};
export function listJobAnalyses(userId: string, q = "", offset = 0) {
  const query = new URLSearchParams({ user_id: userId, q, offset: String(offset) });
  return request<{ items: JobHistoryEntry[]; has_more: boolean }>(`/jobs?${query}`);
}
export function deleteSavedJob(id: string, userId: string) {
  const query = new URLSearchParams({ user_id: userId });
  return request<{ deleted: boolean }>(`/saved-jobs/${encodeURIComponent(id)}?${query}`, { method: "DELETE" });
}
export function compareSavedJobs(userId: string, ids: string[] = []) {
  const query = new URLSearchParams({ user_id: userId });
  for (const id of ids) query.append("ids", id);
  return request<{ count: number; jobs: SavedJobComparison[]; note: string }>(`/saved-jobs/compare?${query}`);
}
export type LearningProgressEntry = {
  skill: string;
  stage: number;
  status: string;
  evidence_ids: string[];
  estimated_hours_override: number | null;
  effective_hours: number | null;
  actual_hours: number;
  note: string;
  revision: number;
};

export type ProgressChanges = Partial<Pick<LearningProgressEntry,
  "status" | "evidence_ids" | "estimated_hours_override" | "actual_hours" | "note">>;

export type LearningSchedule = {
  id: string | null; version: number; weekly_hours: number | null; algorithm: string;
  stages: LearningPlanStep[]; created_at: string | null;
};
export type ScheduleDraft = {
  base_revision: number; fingerprint: string; weekly_hours: number;
  algorithm: string; stages: LearningPlanStep[];
};
export type LearningPlan = {
  plan_id: string; items: LearningProgressEntry[];
  original_schedule: LearningSchedule; effective_schedule: LearningSchedule;
};

function schedulePath(planId: string, userId: string, suffix = "", extra = {}) {
  return `/learning/plans/${encodeURIComponent(planId)}${suffix}?${new URLSearchParams({ user_id: userId, ...extra })}`;
}

export function getLearningPlan(planId: string, userId: string) {
  return request<LearningPlan>(schedulePath(planId, userId));
}
export function previewLearningSchedule(planId: string, userId: string, weeklyHours: number) {
  return request<ScheduleDraft>(schedulePath(planId, userId, "/schedule/preview"), {
    method: "POST", body: JSON.stringify({ weekly_hours: weeklyHours }),
  });
}
export function saveLearningSchedule(planId: string, userId: string, preview: ScheduleDraft, requestKey: string) {
  return request<LearningSchedule>(schedulePath(planId, userId, "/schedule/commit"), {
    method: "POST", body: JSON.stringify({
      weekly_hours: preview.weekly_hours, expected_revision: preview.base_revision,
      fingerprint: preview.fingerprint, request_key: requestKey,
    }),
  });
}
export function listLearningSchedules(planId: string, userId: string, offset: number) {
  return request<{ original_schedule: LearningSchedule; items: LearningSchedule[]; has_more: boolean }>(
    schedulePath(planId, userId, "/schedule/versions", { offset: String(offset) }),
  );
}
export function updateLearningProgress(planId: string, userId: string, payload:
  ProgressChanges & { skill: string; stage: number; expected_revision: number }) {
  const query = new URLSearchParams({ user_id: userId });
  return request<LearningProgressEntry>(
    `/learning/plans/${encodeURIComponent(planId)}/progress?${query}`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export type AssessmentQuestion = { id: string; text: string };

export type AssessmentLicense = {
  items: string;
  license: string;
  attribution: string;
  not_used: string[];
};

export type AssessmentInstrumentSummary = {
  instrument_id: string;
  version: string;
  title: string;
  subtitle: string;
  estimated_minutes: number;
  item_count: number;
  scoring_type: "dichotomy" | "interest" | "trait";
  license_summary: string;
  disclaimer: string;
};

export type AssessmentPole = {
  key: string;
  label: string;
  mean?: number;
  percent?: number;
  answered?: number;
};

export type AssessmentDimension = {
  key: string;
  label: string;
  description: string;
  poles?: Array<{ key: string; label: string }>;
};

export type AssessmentInstrument = AssessmentInstrumentSummary & {
  construct: string;
  response_scale: { min: number; max: number; labels: string[]; prompt: string };
  license: AssessmentLicense;
  dimensions: AssessmentDimension[];
  items: Array<{ id: string; text: string; dimension: string }>;
};

export type AssessmentScore = {
  key?: string;
  dimension?: string;
  label: string;
  letter?: string;
  score?: number;
  mean?: number;
  band?: string;
  strength?: number;
  balanced?: boolean;
  description?: string;
  poles?: AssessmentPole[];
};

export type AssessmentComputed = {
  scoring_type: "dichotomy" | "interest" | "trait";
  code: string | null;
  code_label: string | null;
  scores: AssessmentScore[];
  hints: string[];
  role_hints?: Array<{
    role_id: string; name: string; family: string; riasec: string[];
    match: number; reason: string;
  }>;
  clarity?: number;
  balanced_dimensions?: string[];
  consistency?: { level: string; note: string };
  differentiation?: number;
  completeness: number;
  answered_count: number;
  item_count: number;
  methodology: string;
  disclaimer: string;
  license: AssessmentLicense;
  instrument_title: string;
  instrument_version: string;
};

export type AssessmentSubmission = {
  id: string;
  instrument: string;
  version: string;
  result: AssessmentComputed;
  taken_at: string;
  note: string;
};

export function listAssessmentInstruments() {
  return request<{ instruments: AssessmentInstrumentSummary[]; note: string }>(
    "/assessments/instruments",
  );
}

export function getAssessmentInstrument(instrumentId: string) {
  return request<AssessmentInstrument>(
    `/assessments/instruments/${encodeURIComponent(instrumentId)}`,
  );
}

export function submitInstrumentAssessment(instrumentId: string, payload: {
  user_id: string; answers: Record<string, number>; consent: boolean;
}) {
  return request<AssessmentSubmission>(
    `/assessments/instruments/${encodeURIComponent(instrumentId)}/submit`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export type AssessmentResult = {
  id: string;
  instrument: string;
  version: string;
  result: Record<string, unknown>;
  taken_at: string;
  source: string;
};

export type DimensionView = {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
  source: string;
  value: Record<string, unknown> | null;
  evidence_ids: string[];
};

export function getAssessmentQuestions(instrument: string) {
  return request<{ instrument: string; version: string; questions: AssessmentQuestion[]; note: string }>(
    `/assessments/questions/${encodeURIComponent(instrument)}`,
  );
}
export function submitAssessment(instrument: string, payload: {
  user_id: string; instrument: string; answers: Record<string, number>;
  label?: string; consent: boolean;
}) {
  return request<{ id: string; instrument: string; result: Record<string, unknown>; note: string }>(
    `/assessments/${encodeURIComponent(instrument)}/submit`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}
export function listAssessmentResults(userId: string) {
  const query = new URLSearchParams({ user_id: userId });
  return request<AssessmentResult[]>(`/assessments/results?${query}`);
}
export function deleteAssessmentResult(id: string, userId: string) {
  const query = new URLSearchParams({ user_id: userId });
  return request<{ deleted: boolean }>(
    `/assessments/results/${encodeURIComponent(id)}?${query}`, { method: "DELETE" },
  );
}
export function getConstraints(userId: string) {
  const query = new URLSearchParams({ user_id: userId });
  return request<Array<{ kind: string; value: string; strength: number }>>(`/constraints/me?${query}`);
}
export function clearConstraint(userId: string, kind: string) {
  const query = new URLSearchParams({ user_id: userId });
  return request<{ deleted: boolean }>(`/constraints/me/${encodeURIComponent(kind)}?${query}`, { method: "DELETE" });
}
export function putConstraint(payload: {
  user_id: string; kind: string; value: string; strength?: number;
}) { return request<{ kind: string; value: string }>("/constraints/me", { method: "PUT", body: JSON.stringify(payload) }); }
export function getDimensions(userId: string) {
  return request<{ dimensions: DimensionView[]; note: string }>(
    `/profiles/${encodeURIComponent(userId)}/dimensions`,
  );
}
export function putDimension(userId: string, payload: {
  user_id: string; key: string; label: string; description?: string;
  enabled: boolean; value?: Record<string, unknown> | null; evidence_ids?: string[];
}) {
  return request<{ key: string; enabled: boolean }>(
    `/profiles/${encodeURIComponent(userId)}/dimensions`,
    { method: "PUT", body: JSON.stringify(payload) },
  );
}

export type ViewPreferences = {
  mode: string;
  mode_label: string;
  available_modes: Array<{ key: string; label: string }>;
  modules: Record<string, boolean>;
  note: string;
};

export type InterviewStory = {
  id: string;
  key: string;
  title: string;
  situation?: string;
  task?: string;
  action?: string;
  result?: string;
  status: string;
  evidence_ids: string[];
};

export function getViewPreferences(userId: string) {
  return request<ViewPreferences>(
    `/profiles/${encodeURIComponent(userId)}/view-preferences`
  );
}
export function putViewPreferences(userId: string, payload: {
  user_id: string; mode: string; modules: Record<string, boolean>;
}) {
  return request<{ mode: string; mode_label: string; modules: Record<string, boolean> }>(
    `/profiles/${encodeURIComponent(userId)}/view-preferences`,
    { method: "PUT", body: JSON.stringify(payload) },
  );
}
export function getInterviewStories(userId: string) {
  return request<{ stories: InterviewStory[]; note: string }>(
    `/profiles/${encodeURIComponent(userId)}/interview-stories`
  );
}
export type InterviewStoryDraft = Pick<InterviewStory,
  "title" | "situation" | "task" | "action" | "result" | "evidence_ids"> & { notes: string[] };

export function draftInterviewStory(userId: string, entryId: string) {
  return request<InterviewStoryDraft>(
    `/profiles/${encodeURIComponent(userId)}/interview-stories/draft/${encodeURIComponent(entryId)}`,
  );
}

export function createInterviewStory(userId: string, payload: {
  user_id: string; title: string; situation?: string; action?: string;
  task?: string; result?: string; evidence_ids: string[];
}) {
  return request<{ id: string; status: string }>(
    `/profiles/${encodeURIComponent(userId)}/interview-stories`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}
export function deleteInterviewStory(userId: string, storyId: string) {
  return request<{ deleted: boolean }>(
    `/profiles/${encodeURIComponent(userId)}/interview-stories/${encodeURIComponent(storyId)}`,
    { method: "DELETE" },
  );
}

export function proposeProfileUpdate(userId: string, message: string) {
  return request<ProfileProposal>(`/profiles/${encodeURIComponent(userId)}/proposals`, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

export function listPendingProfileUpdates(userId: string) {
  return request<ProfileProposal[]>(`/profiles/${encodeURIComponent(userId)}/proposals?status=pending`);
}

export function decideProfileUpdate(proposalId: string, approve: boolean) {
  return request<ProfileProposal>(`/profiles/proposals/${proposalId}/decision`, {
    method: "POST",
    body: JSON.stringify({ approve }),
  });
}

export function analyzeJob(userId: string, title: string, jdText: string, weeklyHours: number, savedJobId?: string) {
  return request<JobAnalysis>("/jobs/analyze", {
    method: "POST",
    body: JSON.stringify({
      user_id: userId, title, jd_text: jdText, weekly_hours: weeklyHours,
      ...(savedJobId ? { saved_job_id: savedJobId } : {}),
    }),
  });
}

export function generateCareerReport(userId: string, jobAnalysisId: string) {
  return request<CareerReport>("/reports", {
    method: "POST",
    body: JSON.stringify({ user_id: userId, job_analysis_id: jobAnalysisId }),
  });
}

export function downloadCareerReport(reportId: string) {
  return requestText(`/reports/${encodeURIComponent(reportId)}/markdown`);
}
export function saveReportRevision(reportId: string, actions: string[], note: string) {
  return request<CareerReport>(`/reports/${encodeURIComponent(reportId)}/revision`, {
    method: "POST", body: JSON.stringify({ action_plan: actions, note }),
  });
}

export type DossierEntry = {
  id: string;
  section: "education" | "project" | "work" | "internship" | "award" | "research"
    | "skill" | "certificate" | "volunteering";
  title: string;
  organization: string;
  role: string;
  period: string;
  status: string;
  url: string | null;
  skills: string[];
  bullets: string[];
  source_refs: string[];
};
export type CareerDossier = {
  revision: number;
  basic_info: { name: string; headline: string; city: string; email: string; phone: string; website: string | null };
  section_states: Partial<Record<DossierEntry["section"], "not_provided" | "none" | "provided">>;
  entries: DossierEntry[];
};
export type DocumentInput = {
  kind: "personal_bio" | "interview_intro" | "resume";
  entry_ids: string[] | null;
  language: "zh-CN" | "en";
  purpose: string;
  max_chars: number;
  analysis_id: string | null;
  polish?: boolean;
};
export type DocumentContent = {
  title: string;
  sections: Array<{ heading: string; lines: string[]; visible: boolean }>;
};
export type CareerDocumentDraft = {
  input: DocumentInput;
  content: DocumentContent;
  dossier_revision: number;
  deletion_epoch: number;
  generation_method: string;
  polish_status?: string;
  polish_suggestions?: Array<{ section: number; index: number; original: string; text: string }>;
};
export type CareerDocumentVersion = {
  id: string;
  document_id: string;
  version: number;
  kind: DocumentInput["kind"];
  dossier_revision: number;
  input_snapshot: DocumentInput;
  content: DocumentContent;
  created_at: string;
};

function careerPath(userId: string) {
  return `/career/${encodeURIComponent(userId)}`;
}
export function getCareerDossier(userId: string) {
  return request<CareerDossier>(`${careerPath(userId)}/dossier`);
}
export function saveCareerDossier(userId: string, value: CareerDossier) {
  const { revision, ...data } = value;
  return request<CareerDossier>(`${careerPath(userId)}/dossier`, {
    method: "PUT", body: JSON.stringify({ ...data, expected_revision: revision }),
  });
}
export function getDossierSourceDraft(userId: string, id: string) {
  return request<DossierEntry>(`${careerPath(userId)}/dossier/source-draft/${encodeURIComponent(id)}`);
}
export function getCareerDocuments(userId: string, offset = 0) {
  return request<CareerDocumentVersion[]>(`${careerPath(userId)}/documents?offset=${offset}`);
}
export function draftCareerDocument(userId: string, input: DocumentInput) {
  return request<CareerDocumentDraft>(`${careerPath(userId)}/documents/draft`, {
    method: "POST", body: JSON.stringify(input),
  });
}
export function saveCareerDocument(
  userId: string, draft: CareerDocumentDraft, key: string, version?: CareerDocumentVersion,
) {
  const { input, content, dossier_revision, deletion_epoch } = draft;
  return request<CareerDocumentVersion>(`${careerPath(userId)}/documents`, {
    method: "POST", body: JSON.stringify({
      input, content, dossier_revision, deletion_epoch, save_key: key,
      document_id: version?.document_id, expected_version: version?.version ?? 0,
    }),
  });
}
export async function downloadCareerDocument(userId: string, id: string, format: "docx" | "doc" | "md") {
  const response = await scopedFetch(`${careerPath(userId)}/documents/${encodeURIComponent(id)}/download?format=${format}`);
  if (!response.ok) throw await responseError(response);
  return response.blob();
}
export async function deleteCareerDocument(userId: string, id: string) {
  const response = await scopedFetch(`${careerPath(userId)}/documents/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!response.ok) throw await responseError(response);
}

export function listWikiEvidence(userId: string, offset = 0) {
  const query = new URLSearchParams({ user_id: userId, limit: "50", offset: String(offset) });
  return request<{ items: EvidenceItem[] }>(`/evidence?${query}`);
}

export function getWikiPage(userId: string, slug: string) {
  const query = new URLSearchParams({ user_id: userId });
  return request<WikiPage>(`/wiki/${encodeURIComponent(slug)}?${query}`);
}

export function compileWikiPage(userId: string, slug: string, title: string, evidenceIds: string[]) {
  return request<{ page: WikiPage }>("/wiki/compile", {
    method: "POST",
    body: JSON.stringify({ user_id: userId, slug, title, evidence_ids: evidenceIds }),
  });
}

export function sendChat(
  userId: string, message: string, threadId?: string, jobAnalysisId?: string,
  mode: KnowledgeMode = "rag",
) {
  return request<ChatResult>("/chat", {
    method: "POST",
    body: JSON.stringify({
      user_id: userId,
      message,
      thread_id: threadId ?? null,
      job_analysis_id: jobAnalysisId ?? null,
      mode,
    }),
  });
}

export function runSampleRegression() {
  return request<RegressionResult>("/evaluation/regression/sample", { method: "POST" });
}

export function runBenchmarkRegression() {
  return request<RegressionResult>("/evaluation/regression/benchmark", { method: "POST" });
}

export function getEvaluationRuns() {
  return request<EvaluationRun[]>("/evaluation/runs?limit=1");
}

export function getObservabilitySummary() {
  return request<ObservabilitySummary>("/observability/summary");
}

export function registerOwner(userId: string, registrationSecret: string) {
  return request<AccessTokenCreated>("/auth/register", {
    method: "POST",
    headers: registrationSecret ? { "X-Registration-Secret": registrationSecret } : {},
    body: JSON.stringify({ user_id: userId, name: "owner" }),
  });
}

export function exportUserData(userId: string) {
  return request<Record<string, unknown>>(`/privacy/${encodeURIComponent(userId)}/export`);
}

export function getAuditLog(userId: string) {
  return request<AuditEvent[]>(`/privacy/${encodeURIComponent(userId)}/audit?limit=20`);
}

export function deleteEvidence(evidenceId: string) {
  return request<{ deleted: boolean; removed_profile_items: number }>(
    `/evidence/${encodeURIComponent(evidenceId)}`,
    { method: "DELETE" },
  );
}

export function deleteAccount(userId: string) {
  return request<AccountDeletionResult>(`/privacy/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
}

export type AgentSession = {
  id: string;
  user_id: string;
  workspace_id: string;
  title: string;
  head_revision: number;
  history_epoch?: number;
  runtime_generation: number;
  status: string;
  created_at: string;
  updated_at: string;
};

export type AgentMessage = {
  id: string;
  session_id: string;
  run_id: string | null;
  role: "user" | "assistant" | "tool";
  content: string;
  citations: Array<Record<string, unknown>>;
  message_seq: number;
  created_at: string;
};

export type AgentApproval = {
  id: string;
  run_id: string;
  session_id: string | null;
  invocation_id: string;
  tool: string;
  args_digest: string;
  scope: string;
  status: string;
  created_at: string;
};

export type ApprovalPreview = {
  tool: "save_career_note" | "write_workspace_file" | "save_career_report" |
    "save_job_analysis" | "save_profile_proposal" | "update_learning_progress" | "save_career_document";
  target: string;
  content: string;
  expected_version: string | null;
  requires_self_assessment_confirmation?: boolean;
};

export type RuntimeCapabilities = {
  protocol: number;
  agent_runtime_enabled: boolean;
  executor_kinds: string[];
  model_provider: string;
  read_only_tools: string[];
  write_tools: string[];
  tool_ledger: boolean;
  limits: Record<string, number>;
};

export type RuntimeProfile = {
  profile: "demo" | "learning" | "full" | "custom";
  label: string;
  retrieval: {
    configured_backend: string;
    embedding: string;
    semantic_embeddings: boolean;
    sparse: string;
    fusion: string;
    rerank_stages: boolean;
    fingerprint: string;
    requires_model_download: boolean;
  };
  model: {
    configured_provider: string;
    requires_key: boolean;
    key_present: boolean;
    failure_policy: string;
    agent_provider: string;
    agent_requires_key: boolean;
  };
  warnings: Array<{ code: string; message: string }>;
};

export type DeploymentPreflight = {
  status: "passed" | "failed";
  app_env: string;
  summary: { checks: number; errors: number; warnings: number };
  errors: Array<{ code: string; message: string }>;
  warnings: Array<{ code: string; message: string }>;
};

export type RuntimeStatus = {
  protocol: number;
  slots: Record<string, number>;
  runs: Record<string, number>;
  pending_approvals: number;
  expired_leases: number;
  heartbeats?: Record<string, {
    healthy: boolean;
    state: "ok" | "stale" | "not_started" | "degraded";
    age_seconds: number | null;
  }>;
  runtime_profile?: RuntimeProfile;
  deployment?: DeploymentPreflight;
  generated_at: string;
};

export function createAgentSession(userId: string, title: string) {
  return request<AgentSession>("/agent/sessions", {
    method: "POST",
    body: JSON.stringify({ user_id: userId, title }),
  });
}

export function listAgentSessions(userId: string) {
  return request<AgentSession[]>(`/agent/sessions?user_id=${encodeURIComponent(userId)}`);
}

export function listAgentMessages(userId: string, sessionId: string, options: {
  after?: number; before?: number; latest?: boolean; limit?: number; signal?: AbortSignal;
} = {}) {
  const { after, before, latest, limit, signal } = options;
  const query = new URLSearchParams({ user_id: userId });
  if (after !== undefined) query.set("after_seq", String(after));
  if (before !== undefined) query.set("before_seq", String(before));
  if (latest) query.set("latest", "true");
  if (limit) query.set("limit", String(limit));
  return request<AgentMessage[]>(`/agent/sessions/${encodeURIComponent(sessionId)}/messages?${query}`, { signal });
}

export function submitAgentTurn(
  userId: string, sessionId: string, text: string, idempotencyKey: string,
) {
  return request<BackgroundRun>(`/agent/sessions/${encodeURIComponent(sessionId)}/runs`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ user_id: userId, text }),
  });
}

export function listAgentApprovals(userId: string) {
  return request<AgentApproval[]>(`/agent/approvals?user_id=${encodeURIComponent(userId)}`);
}

export function previewAgentApproval(userId: string, id: string) {
  const query = new URLSearchParams({ user_id: userId });
  return request<ApprovalPreview>("/agent/approvals/" + encodeURIComponent(id) + "/preview?" + query);
}

export function decideAgentApproval(userId: string, approval: AgentApproval, approve: boolean,
  confirmSelfAssessment = false) {
  return request<Record<string, unknown>>(
    "/agent/approvals/" + encodeURIComponent(approval.run_id) + "/decision",
    { method: "POST", body: JSON.stringify({ user_id: userId, approve, approval_id: approval.id,
      confirm_self_assessment: confirmSelfAssessment }) },
  );
}

export function getRuntimeCapabilities(userId: string) {
  return request<RuntimeCapabilities>(`/runtime/capabilities?user_id=${encodeURIComponent(userId)}`);
}

export function getRuntimeStatus(userId: string) {
  return request<RuntimeStatus>(`/runtime/status?user_id=${encodeURIComponent(userId)}`);
}

export type DesktopModelProvider = "demo" | "openai_compatible" | "local";
export type DesktopModelSettings = {
  provider: DesktopModelProvider;
  base_url: string;
  model: string;
};

export function getDesktopModel(signal?: AbortSignal) {
  return request<DesktopModelSettings & { active_provider: string; active_model: string }>(
    "/desktop/model", { signal },
  );
}

export function saveDesktopModel(settings: DesktopModelSettings, key: string) {
  return request<{ restart_required: boolean }>("/desktop/model", {
    method: "PUT", body: JSON.stringify({ ...settings, api_key: key }),
  });
}

export type AgentNotification = {
  fact_key: string;
  kind: "approval_pending" | "run_failed" | "task_failed" | "schedule_skipped" | "schedule_failed";
  title: string;
  detail: string;
  ref_id: string | null;
  created_at: string | null;
  read: boolean;
};

export type AgentSchedule = {
  id: string;
  name: string;
  state: string;
  interval_seconds: number;
  misfire_policy: string;
  role_id: string | null;
  next_due: number;
  last_occurrence: number | null;
};

export type AgentSearchResult = {
  sessions: { id: string; title: string; status: string }[];
  tasks: { id: string; title: string; status: string; team_id: string }[];
  roles: { id: string; name: string; version: number; state: string }[];
  schedules: { id: string; name: string; state: string; next_due: number }[];
};

export function listAgentNotifications(userId: string) {
  return request<AgentNotification[]>(
    `/agent/notifications?user_id=${encodeURIComponent(userId)}`,
  );
}

export function markAgentNotificationsRead(userId: string, factKeys: string[]) {
  return request<{ added: number }>("/agent/notifications/read", {
    method: "POST",
    body: JSON.stringify({ user_id: userId, fact_keys: factKeys }),
  });
}

export function listAgentSchedules(userId: string) {
  return request<AgentSchedule[]>(`/agent/schedules?user_id=${encodeURIComponent(userId)}`);
}

export function searchAgentFacts(userId: string, query: string) {
  const params = new URLSearchParams({ user_id: userId, q: query });
  return request<AgentSearchResult>(`/agent/search?${params}`);
}

export type AgentTask = {
  id: string;
  team_id: string;
  parent_id: string | null;
  owner_task_id?: string | null;
  role: string;
  title: string;
  status: string;
  budget: Record<string, unknown>;
  result: Record<string, unknown>;
  run_id: string | null;
  error: string | null;
};

export type FileEffect = {
  id: string;
  run_id: string;
  path: string;
  content: string | null;
  before_version: string | null;
  expected_version: string | null;
  actual_version: string | null;
};

export function listFileEffects(userId: string) {
  const params = new URLSearchParams({ user_id: userId });
  return request<{ id: string; run_id: string }[]>(`/agent/file-effects?${params}`);
}

export function inspectFileEffect(userId: string, id: string) {
  const params = new URLSearchParams({ user_id: userId });
  return request<FileEffect>(`/agent/file-effects/${encodeURIComponent(id)}?${params}`);
}

export function decideFileEffect(userId: string, id: string, confirm: boolean) {
  return request<FileEffect>(`/agent/file-effects/${encodeURIComponent(id)}/decision`, {
    method: "POST", body: JSON.stringify({ user_id: userId, confirm }),
  });
}

export function listTeamTasks(userId: string, teamId: string) {
  const params = new URLSearchParams({ user_id: userId });
  return request<AgentTask[]>(
    `/agent/teams/${encodeURIComponent(teamId)}/tasks?${params}`,
  );
}

export function cancelAgentTask(userId: string, taskId: string) {
  const params = new URLSearchParams({ user_id: userId });
  return request<AgentTask>(
    `/agent/tasks/${encodeURIComponent(taskId)}/cancel?${params}`,
    { method: "POST" },
  );
}

export function retryAgentTask(userId: string, taskId: string) {
  return request<{ team_id: string; parent_task_id: string }>(
    `/agent/tasks/${encodeURIComponent(taskId)}/retry`,
    { method: "POST", body: JSON.stringify({ user_id: userId }) },
  );
}

// ---- 长期职业目标与求职投递跟踪 ----

export type CareerGoal = {
  id: string; title: string; target_role: string; target_date: string;
  weekly_hours: number; status: "active" | "archived";
  saved_job_ids: string[]; note: string; revision: number;
  created_at: string; updated_at: string;
};

export type GoalFields = {
  title: string; target_role: string; target_date: string;
  weekly_hours: number; status: "active" | "archived";
  saved_job_ids: string[]; note: string;
};

export type ApplicationStage =
  | "待评估" | "准备投递" | "已投递" | "笔试/面试" | "Offer" | "已结束";

export const APPLICATION_STAGES: readonly ApplicationStage[] =
  ["待评估", "准备投递", "已投递", "笔试/面试", "Offer", "已结束"];

export type JobApplication = {
  id: string; company: string; role_title: string; stage: ApplicationStage;
  applied_at: string; next_follow_up_at: string; note: string;
  history: Array<{ stage: string; at: string; note: string }>;
  links: { saved_job?: string | null; analysis?: string | null; resume_document?: string | null };
  revision: number; created_at: string; updated_at: string;
};

export type ApplicationFields = {
  company: string; role_title: string; stage: ApplicationStage;
  saved_job_id?: string | null; analysis_id?: string | null; resume_document_id?: string | null;
  applied_at: string; next_follow_up_at: string; note: string;
};

export function listCareerGoals(userId: string) {
  return request<{ items: CareerGoal[] }>(`/career-goals?${new URLSearchParams({ user_id: userId })}`);
}
export function createCareerGoal(userId: string, fields: GoalFields) {
  return request<CareerGoal>("/career-goals", {
    method: "POST", body: JSON.stringify({ user_id: userId, ...fields }),
  });
}
export function updateCareerGoal(userId: string, id: string, fields: GoalFields, revision: number) {
  return request<CareerGoal>(`/career-goals/${encodeURIComponent(id)}`, {
    method: "PUT", body: JSON.stringify({ user_id: userId, fields, expected_revision: revision }),
  });
}
export function deleteCareerGoal(userId: string, id: string) {
  return request<{ deleted: boolean }>(
    `/career-goals/${encodeURIComponent(id)}?${new URLSearchParams({ user_id: userId })}`,
    { method: "DELETE" },
  );
}

// read-only goal aggregation across the goal's linked saved jobs.
export type GoalRequirementStatus = "covered" | "partial" | "unknown" | "gap";

export type GoalOverviewRequirement = {
  key: string; name: string; category: string;
  priority: "required" | "preferred"; minimum_level: number | null;
  alternative: boolean; alternative_names: string[] | null;
  jobs: Array<{ saved_job_id: string; status: GoalRequirementStatus }>;
  sources: Array<{ analysis_id: string; requirement_ids: string[] }>;
  job_count: number; required_jobs: number; preferred_jobs: number;
  covered_jobs: number; partial_jobs: number; unknown_jobs: number; gap_jobs: number;
  status: GoalRequirementStatus;
};

export type GoalOverviewAction = {
  key: string; skill: string; category: string;
  priority: "required" | "preferred"; status: Exclude<GoalRequirementStatus, "covered">;
  alternative: boolean; alternative_names: string[] | null;
  job_count: number; required_jobs: number; preferred_jobs: number;
  covered_jobs: number; partial_jobs: number; unknown_jobs: number; gap_jobs: number;
  saved_job_ids: string[]; source_analysis_ids: string[]; requirement_ids: string[];
};

export type GoalOverviewBudgetStage = {
  stage: number;
  skill: string;
  action_type: "learn_skill";
  priority: "required" | "preferred";
  minimum_level?: number | null;
  estimate_basis: "effective_schedule" | "analysis_learning_path";
  estimated_hours: number;
  progress_status?: "not_started" | "in_progress" | "submission_pending" | "paused" | "verified";
  actual_hours?: number;
  pending_override_hours?: number | null;
  start_week: number;
  weeks: number;
  source_analysis_ids: string[];
  saved_job_ids?: string[];
  requirement_ids: string[];
};

export type GoalOverviewBudgetPreview = {
  algorithm: string;
  weekly_hours: number;
  shared_budget: boolean;
  total_hours: number;
  total_weeks: number;
  stages: GoalOverviewBudgetStage[];
  needs_attention: Array<{ key: string; skill: string; action_type: string;
    priority: "required" | "preferred"; status: string; reason: string;
    source_analysis_ids: string[]; requirement_ids: string[] }>;
  unestimated: Array<{ skill: string; priority: "required" | "preferred";
    source_analysis_ids: string[]; requirement_ids: string[] }>;
  digest: string;
  note: string;
};

export type GoalPlan = {
  id: string;
  goal_id: string;
  version: number;
  status: string;
  source_status?: "current" | "source_changed" | "redacted" | "archived";
  can_reconfirm?: boolean;
  weekly_hours: number;
  source_digest: string;
  source_goal_revision: number;
  request_key: string;
  snapshot: Partial<GoalOverviewBudgetPreview> & {
    redacted?: boolean; reason?: string; source_schema?: string; legacy?: boolean;
  };
  kind: "goal_budget_snapshot";
  executable: false;
  created_at: string | null;
  updated_at: string | null;
  dedup: boolean;
};

export type GoalOverviewJob = {
  saved_job_id: string; title: string | null;
  state: "current" | "stale" | "missing" | "candidate" | "deleted";
  analysis_id: string | null;
  candidate: {
    analysis_id: string; title: string; created_at: string | null;
    freshness: "current" | "stale"; requires_confirmation: boolean;
  } | null;
  reasons: string[];
  analyzed_at?: string;
};

export type GoalOverviewFocus = {
  saved_job_id: string; analysis_id: string; title: string;
  has_learning_path: boolean; needs_review: boolean;
  score_applicable: boolean | null; skill_match_score: number | null;
  unresolved_required: boolean;
  required_unknown_count: number | null; required_gap_count: number | null;
  qualification_summary: { required_not_met: number; required_unknown: number };
};

export type GoalDecision = {
  primary: {
    priority: number;
    code: string;
    message: string;
    target: {
      pane: WorkspacePane;
      detail: Record<string, string | undefined>;
      scope: "goal" | "global";
    };
  };
  candidates: Array<{
    priority: number; code: string; message: string;
    target: { pane: WorkspacePane; detail: Record<string, string | undefined>; scope: "goal" | "global" };
  }>;
  remaining_count: number;
  counts: Record<string, number>;
};

export type GoalOverview = {
  schema: string;
  demo_scope?: { mode: "static_case"; note: string };
  goal: {
    id: string; title: string; target_role: string; weekly_hours: number;
    status: "active" | "archived"; revision: number;
  };
  counts: {
    linked_jobs: number; jobs_present: number; jobs_deleted: number;
    analyzed_current: number; analyzed_stale: number; not_analyzed: number;
    missing: number; candidates: number;
  };
  complete: boolean;
  focus: GoalOverviewFocus | null;
  decision: GoalDecision;
  jobs: GoalOverviewJob[];
  requirements: GoalOverviewRequirement[];
  actions: GoalOverviewAction[];
  budget_preview: GoalOverviewBudgetPreview;
  warnings: Array<{ code: string; saved_job_id: string | null; message: string }>;
  disclaimer: string;
};

export function getGoalOverview(userId: string, goalId: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ user_id: userId });
  return request<GoalOverview>(
    `/career-goals/${encodeURIComponent(goalId)}/overview?${params}`, { signal },
  );
}

export function listGoalPlans(goalId: string, userId: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ user_id: userId });
  return request<{ items: GoalPlan[] }>(
    `/career-goals/${encodeURIComponent(goalId)}/plans?${params}`, { signal },
  );
}

export function archiveGoalPlan(goalId: string, planId: string, payload: {
  user_id: string; expected_version: number;
}) {
  return request<GoalPlan>(
    `/career-goals/${encodeURIComponent(goalId)}/plans/${encodeURIComponent(planId)}/archive`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function confirmGoalPlan(goalId: string, payload: {
  user_id: string;
  weekly_hours: number;
  expected_digest: string;
  request_key: string;
  expected_goal_revision?: number | null;
  confirmed: true;
}) {
  return request<GoalPlan>(`/career-goals/${encodeURIComponent(goalId)}/plans`, {
    method: "POST", body: JSON.stringify(payload),
  });
}

export function listJobApplications(userId: string, q = "") {
  const params = new URLSearchParams({ user_id: userId });
  if (q.trim()) params.set("q", q);
  return request<{ items: JobApplication[]; stages: ApplicationStage[] }>(
    `/job-applications?${params}`,
  );
}
export function getJobApplication(userId: string, id: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ user_id: userId });
  return request<JobApplication>(
    `/job-applications/${encodeURIComponent(id)}?${params}`, { signal },
  );
}

export function createJobApplication(userId: string, fields: ApplicationFields) {
  return request<JobApplication>("/job-applications", {
    method: "POST", body: JSON.stringify({ user_id: userId, ...fields }),
  });
}
export function updateJobApplication(userId: string, id: string, fields: ApplicationFields, revision: number) {
  return request<JobApplication>(`/job-applications/${encodeURIComponent(id)}`, {
    method: "PUT", body: JSON.stringify({ user_id: userId, fields, expected_revision: revision }),
  });
}
export function changeApplicationStage(userId: string, id: string, stage: ApplicationStage, note: string, revision: number) {
  return request<JobApplication>(`/job-applications/${encodeURIComponent(id)}/stage`, {
    method: "POST", body: JSON.stringify({ user_id: userId, stage, note, expected_revision: revision }),
  });
}
export function deleteJobApplication(userId: string, id: string) {
  return request<{ deleted: boolean }>(
    `/job-applications/${encodeURIComponent(id)}?${new URLSearchParams({ user_id: userId })}`,
    { method: "DELETE" },
  );
}
