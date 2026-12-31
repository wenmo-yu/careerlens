"use client";

import { recordGuideStep } from "@/lib/demo-guide";
import { registerWorkspaceDraft } from "@/lib/workspace-routes";
import { useEffect, useState, type FormEvent } from "react";
import {
  APPLICATION_STAGES, ApiError, changeApplicationStage, createCareerGoal, createJobApplication,
  deleteCareerGoal, deleteJobApplication, getCareerDocuments, getGoalOverview, listCareerGoals, listJobApplications,
  listJobAnalyses,
  updateCareerGoal, updateJobApplication,
  type ApplicationFields, type ApplicationStage, type CareerDocumentVersion, type CareerGoal,
  type GoalFields, type GoalOverview, type JobAnalysis, type JobApplication, type JobHistoryEntry, type SavedJob,
} from "@/lib/api";

type BaseProps = { userId: string; busy: boolean; savedJobs: SavedJob[]; onNotice: (text: string) => void };
const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const describe = (error: unknown) => error instanceof Error ? error.message : "暂时无法完成，请重试。";
const isConflict = (error: unknown) => error instanceof ApiError && error.status === 409 && /changed|已变化/i.test(error.message);
const liveRef = (value?: string | null) => value && value !== "来源已删除" ? value : "";
const today = () => new Date().toLocaleDateString("sv-SE");

const fieldNames: Record<string, string> = {
  title: "目标名称", target_role: "目标岗位", target_date: "目标月份",
  weekly_hours: "每周投入", status: "目标状态", saved_job_ids: "关联收藏岗位",
  note: "备注", company: "公司", role_title: "投递岗位", stage: "投递阶段",
  applied_at: "投递日期", next_follow_up_at: "下次跟进日期",
  saved_job_id: "收藏岗位", analysis_id: "岗位分析", resume_document_id: "简历版本",
};

function EditConflict<T extends GoalFields | ApplicationFields>({ baseline, draft, latest, onSave, onDiscard }: {
  baseline: T; draft: T; latest: T; onSave: (value: T) => void; onDiscard: () => void;
}) {
  const [choices, setChoices] = useState<Partial<Record<keyof T, "mine" | "remote">>>({});
  const fields = Object.keys(draft) as (keyof T)[];
  const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const conflicts = fields.filter((key) => !equal(baseline[key], draft[key])
    && !equal(baseline[key], latest[key]) && !equal(draft[key], latest[key]));
  const display = (value: T[keyof T]) => Array.isArray(value) ? value.join("、") || "无"
    : value === undefined ? "保留已失效的引用" : String(value ?? "无") || "无";
  return <section className="tracking-conflict" aria-label="合并编辑冲突">
    <p>其他窗口和你的草稿都已读取。只合并你修改过的字段。同一字段两边都改过时，请选择保留哪一项。</p>
    {conflicts.map((key) => <label key={String(key)}>{fieldNames[String(key)] ?? String(key)}
      <select value={choices[key] ?? ""} onChange={(event) => {
        const value = event.target.value as "mine" | "remote";
        setChoices((current) => ({ ...current, [key]: value }));
      }}>
        <option value="">请选择</option>
        <option value="mine">我的草稿 · {display(draft[key])}</option>
        <option value="remote">最新记录 · {display(latest[key])}</option>
      </select>
    </label>)}
    <button type="button" disabled={conflicts.some((key) => !choices[key])} onClick={() => {
      const merged = { ...latest };
      for (const key of fields) {
        if (!equal(baseline[key], draft[key]) && choices[key] !== "remote") merged[key] = draft[key];
      }
      onSave(merged);
    }}>保存合并结果</button>
    <button type="button" className="secondary" onClick={onDiscard}>放弃草稿</button>
  </section>;
}

const brokenRef = "__deleted_source__";
function applicationRef(value?: string | null) {
  return value === "来源已删除" ? undefined : value || null;
}

function applicationFields(row: JobApplication): ApplicationFields {
  return {
    company: row.company, role_title: row.role_title, stage: row.stage, note: row.note,
    applied_at: row.applied_at, next_follow_up_at: row.next_follow_up_at,
    saved_job_id: applicationRef(row.links.saved_job), analysis_id: applicationRef(row.links.analysis),
    resume_document_id: applicationRef(row.links.resume_document),
  };
}

function formReference(input: FormData, name: string) {
  const value = field(input, name);
  return value === brokenRef ? undefined : value || null;
}

export function GoalPanel({ userId, busy, savedJobs, onNotice, onOpenJob, analysis, onPreviewBudget }: BaseProps & {
  onOpenJob: (job: SavedJob) => void;
  analysis: JobAnalysis | null;
  onPreviewBudget: (hours: number) => void;
}) {
  const [rows, setRows] = useState<CareerGoal[] | null>(null);
  const [edit, setEdit] = useState<CareerGoal | "new" | null>(null);
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [draft, setDraft] = useState<GoalFields | null>(null);
  const [edited, setEdited] = useState(false);
  const [overviewState, setOverviewState] = useState<{
    key: string; items: Record<string, GoalOverview>;
  } | null>(null);
  const goalRowsKey = rows
    ? rows.map((row) => `${row.id}:${row.revision}:${row.saved_job_ids.join(",")}`).join("|")
    : "";
  const overviews = rows && overviewState?.key === goalRowsKey ? overviewState.items : null;
  useEffect(() => {
    if (edit && edited) return registerWorkspaceDraft();
  }, [edit, edited]);

  useEffect(() => {
    let active = true;
    void listCareerGoals(userId).then(({ items }) => { if (active) setRows(items); },
      (error: unknown) => { if (active) setError(describe(error)); });
    return () => { active = false; };
  }, [userId, reload]);

  useEffect(() => {
    if (!rows) return;
    let active = true;
    const controller = new AbortController();
    const key = rows.map((row) => `${row.id}:${row.revision}:${row.saved_job_ids.join(",")}`).join("|");
    void Promise.allSettled(rows.map((row) => getGoalOverview(userId, row.id, controller.signal)))
      .then((results) => {
        if (!active) return;
        const items: Record<string, GoalOverview> = {};
        for (const result of results) {
          if (result.status === "fulfilled") items[result.value.goal.id] = result.value;
        }
        setOverviewState({ key, items });
      });
    return () => { active = false; controller.abort(); };
  }, [rows, userId]);

  async function perform(action: () => Promise<unknown>, notice: string, close = false) {
    setSaving(true);
    setError("");
    setConflict(false);
    try {
      await action();
      if (close) { setEdited(false); setEdit(null); }
      onNotice(notice);
      setReload((value) => value + 1);
    } catch (error) {
      setConflict(isConflict(error));
      setError(isConflict(error) ? "其他窗口已修改这条目标。当前草稿已保留，可以先读取最新记录。" : describe(error));
    } finally { setSaving(false); }
  }

  const editing = edit && edit !== "new" ? edit : null;
  const locked = busy || saving;
  const newer = rows?.find((row) => row.id === editing?.id);
  const missing = editing?.saved_job_ids.filter((key) => !savedJobs.some((job) => job.id === key)) ?? [];
  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    const fields: GoalFields = {
      title: field(input, "title"), target_role: field(input, "target_role"), target_date: field(input, "target_date"),
      weekly_hours: Number(field(input, "weekly_hours")), note: field(input, "note"),
      status: editing?.status ?? "active", saved_job_ids: input.getAll("saved_jobs").map(String),
    };
    if (!fields.title) { setError("请输入目标名称。"); return; }
    setDraft(fields);
    void perform(() => editing ? updateCareerGoal(userId, editing.id, fields, editing.revision)
      : createCareerGoal(userId, fields), "目标已保存。", true);
  };

  return <section className="tracking-section" aria-labelledby="goal-title">
    <div className="tracking-heading"><div><h3 id="goal-title">长期职业目标</h3>
      <p>目标帮助你选择岗位和投入时间。能力记录由真实成果支撑。</p></div>
      {!edit && <button type="button" disabled={locked} onClick={() => { setError(""); setEdit("new"); }}>新建目标</button>}
    </div>
    {edit && <form key={editing?.id ?? "new"} className="input-panel tracking-editor" onChangeCapture={() => setEdited(true)} onSubmit={apply}>
      <fieldset disabled={locked}>
        <legend>{editing ? "编辑目标" : "填写新目标"}</legend>
        <div className="tracking-fields">
          <label>目标名称<input name="title" required maxLength={255} defaultValue={editing?.title} /></label>
          <label>目标岗位<input name="target_role" maxLength={255} defaultValue={editing?.target_role} /></label>
          <label>目标月份<input name="target_date" type="month" min="2000-01" max="2100-12" defaultValue={editing?.target_date} /></label>
          <label>每周投入（小时）<input name="weekly_hours" type="number" min="1" max="80" required defaultValue={editing?.weekly_hours ?? 6} /></label>
        </div>
        <fieldset className="tracking-references"><legend>关联收藏岗位</legend>
          {savedJobs.map((job) => <label key={job.id}><input type="checkbox" name="saved_jobs" value={job.id}
            defaultChecked={editing?.saved_job_ids.includes(job.id)} />{job.title}</label>)}
          {missing.map((id) => <label key={id}><input type="checkbox" name="saved_jobs" value={id} defaultChecked />
            此页未加载的原有岗位引用</label>)}
          {!savedJobs.length && !missing.length && <p>可先保存目标，再到「求职与岗位」收藏感兴趣的岗位。</p>}
        </fieldset>
        <label>下一步或备注<textarea name="note" maxLength={4000} defaultValue={editing?.note} rows={3} /></label>
        <div className="report-actions"><button disabled={conflict}>保存目标</button>
          <button type="button" className="secondary" onClick={() => { setEdited(false); setEdit(null); setConflict(false); setError(""); }}>取消编辑</button></div>
      </fieldset>
    </form>}
    {error && <div role="alert" className="tracking-error"><p>{error}</p>
      <button type="button" className="secondary" disabled={locked} onClick={() => setReload((n) => n + 1)}>读取最新目标</button>
      {conflict && draft && editing && newer && newer.revision > editing.revision &&
        <EditConflict key={newer.revision} baseline={editing} draft={draft} latest={newer}
          onSave={(fields) => {
            setDraft(fields);
            setEdit(newer);
            void perform(() => updateCareerGoal(userId, newer.id, fields, newer.revision), "目标已保存。", true);
          }} onDiscard={() => { setEdited(false); setEdit(null); setDraft(null); setConflict(false); setError(""); }} />}
    </div>}
    {rows === null ? <p role="status">正在读取目标…</p>
      : rows.length === 0 ? <p className="insight-empty">还没有目标。可以从一个想持续跟进的方向开始。</p>
      : <ul className="tracking-list">{rows.map((row) => <li key={row.id}>
        <div><strong>{row.title}</strong>
          <small>{row.target_role || "方向探索"} · 每周 {row.weekly_hours} 小时{row.target_date ? " · " + row.target_date : ""}
            {row.status === "archived" ? " · 已归档" : ""}</small>
          {overviews === null ? <small>正在核对关联岗位…</small>
            : overviews[row.id] ? <small>
              {overviews[row.id].counts.linked_jobs} 个关联岗位 · 当前分析 {overviews[row.id].counts.analyzed_current}
              {overviews[row.id].counts.analyzed_stale ? ` · 已过期 ${overviews[row.id].counts.analyzed_stale}` : ""}
              {overviews[row.id].counts.not_analyzed ? ` · 待分析 ${overviews[row.id].counts.not_analyzed}` : ""}
              {overviews[row.id].counts.jobs_deleted ? ` · 已删除 ${overviews[row.id].counts.jobs_deleted}` : ""}
              {overviews[row.id].complete ? "" : " · 数据不完整"}
            </small> : <small>暂时无法核对关联岗位。</small>}
          {row.note && <p>{row.note}</p>}
          {savedJobs.filter((job) => row.saved_job_ids.includes(job.id)).map((job) => <button key={job.id} type="button"
            className="linklike" disabled={locked} onClick={() => onOpenJob(job)}>打开岗位 · {job.title}</button>)}
        </div>
        <div className="tracking-actions">
          {row.status === "active" && row.weekly_hours > 0 && analysis?.learning_path.length
            && overviews?.[row.id]?.jobs.some(
              (job) => job.state === "current" && job.analysis_id === analysis.id,
            )
            ? <button className="secondary" type="button" disabled={locked} onClick={() => onPreviewBudget(row.weekly_hours)}>
              按目标预算准备排期
            </button> : null}
          <button className="secondary" type="button" disabled={locked || !!edit} onClick={() => { setError(""); setEdit(row); }}>编辑目标</button>
          <button className="secondary" type="button" disabled={locked || !!edit} onClick={() => void perform(
            () => updateCareerGoal(userId, row.id, { ...row, status: row.status === "active" ? "archived" : "active" }, row.revision),
            row.status === "active" ? "目标已归档。" : "目标已恢复。",
          )}>{row.status === "active" ? "归档" : "恢复"}</button>
          <button className="secondary" type="button" disabled={locked || !!edit} onClick={() => {
            if (window.confirm(`删除目标「${row.title.length > 20 ? row.title.slice(0, 20) + "…" : row.title}」？删除后不可恢复。`)) void perform(() => deleteCareerGoal(userId, row.id), "目标已删除。");
          }}>删除目标</button>
        </div>
      </li>)}</ul>}
  </section>;
}

export function ApplicationPanel({ userId, busy, savedJobs, analysis, onNotice, focusedApplication }: BaseProps & {
  analysis: JobAnalysis | null; focusedApplication?: JobApplication | null;
}) {
  const [rows, setRows] = useState<JobApplication[] | null>(null);
  const [versions, setVersions] = useState<CareerDocumentVersion[]>([]);
  const [analyses, setAnalyses] = useState<JobHistoryEntry[]>([]);
  const [analysisOffset, setAnalysisOffset] = useState(0);
  const [moreAnalyses, setMoreAnalyses] = useState(false);
  const [filter, setFilter] = useState<"all" | "due" | ApplicationStage>("all");
  const [edit, setEdit] = useState<JobApplication | "new" | null>(null);
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  const [docsError, setDocsError] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [draft, setDraft] = useState<ApplicationFields | null>(null);
  const [edited, setEdited] = useState(false);
  useEffect(() => {
    if (edit && edited) return registerWorkspaceDraft();
  }, [edit, edited]);


  useEffect(() => {
    let active = true;
    void listJobApplications(userId).then(({ items }) => { if (active) setRows(items); },
      (error: unknown) => { if (active) setError(describe(error)); });
    void getCareerDocuments(userId).then((items) => {
      if (active) { setVersions(items.filter((item) => item.kind === "resume")); setDocsError(false); }
    }, () => { if (active) setDocsError(true); });
    return () => { active = false; };
  }, [reload, userId]);

  useEffect(() => {
    let active = true;
    void listJobAnalyses(userId, "", analysisOffset).then((page) => {
      if (!active) return;
      setAnalyses((prior) => analysisOffset
        ? [...prior, ...page.items.filter((item) => !prior.some((row) => row.id === item.id))]
        : page.items);
      setMoreAnalyses(page.has_more);
    }, () => {
      if (active) setError("暂时无法读取历史分析。现有投递的引用仍可保留。");
    });
    return () => { active = false; };
  }, [userId, analysisOffset]);

  const currentDate = today();
  const focusedEdit = focusedApplication && rows?.some((row) => row.id === focusedApplication.id)
    ? focusedApplication : null;
  const editing = edit && edit !== "new" ? edit : focusedEdit;
  const newer = rows?.find((row) => row.id === editing?.id);
  const locked = busy || saving;
  async function perform(action: () => Promise<JobApplication | { deleted: boolean }>, message: string, close = false) {
    setSaving(true); setError(""); setConflict(false);
    try {
      const result = await action();
      if ("id" in result) recordGuideStep("followup", result.id);
      if (close) { setEdited(false); setEdit(null); }
      setReload((value) => value + 1);
      onNotice(message);
    } catch (error) {
      setConflict(isConflict(error));
      setError(isConflict(error) ? "其他窗口已修改这条投递。当前草稿已保留，可以先读取最新记录。" : describe(error));
    } finally { setSaving(false); }
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    const fields: ApplicationFields = {
      company: field(input, "company"), role_title: field(input, "role"),
      stage: field(input, "stage") as ApplicationStage, applied_at: field(input, "applied_at"),
      next_follow_up_at: field(input, "follow_up"), note: field(input, "note"),
      saved_job_id: formReference(input, "saved_job"), analysis_id: formReference(input, "analysis"),
      resume_document_id: formReference(input, "resume"),
    };
    if (!fields.company || !fields.role_title) { setError("请填写公司和岗位名称。"); return; }
    setDraft(fields);
    void perform(() => editing ? updateJobApplication(userId, editing.id, fields, editing.revision)
      : createJobApplication(userId, fields), editing ? "投递已更新。" : "投递已记录。", true);
  }

  return <section className="tracking-section" aria-labelledby="applications-title">
    <div className="tracking-heading"><div><h1 id="applications-title">投递跟进</h1>
      <p>保存自己准备投递或已投递的岗位。跟进日期和投递阶段可以独立编辑。</p></div>
      {!edit && <button type="button" disabled={locked} onClick={() => { setError(""); setEdit("new"); }}>新建投递记录</button>}
    </div>
    {edit && <form key={editing?.id ?? "new"} className="input-panel tracking-editor" onChangeCapture={() => setEdited(true)} onSubmit={apply}>
      <fieldset disabled={locked}>
        <legend>{editing ? "编辑投递" : "填写投递信息"}</legend>
        <div className="tracking-fields">
          <label>公司<input name="company" required maxLength={255} defaultValue={editing?.company} /></label>
          <label>投递岗位<input name="role" required maxLength={255} defaultValue={editing?.role_title ?? analysis?.title} /></label>
          <label>当前阶段<select name="stage" defaultValue={editing?.stage ?? "待评估"}>
            {APPLICATION_STAGES.map((stage) => <option key={stage}>{stage}</option>)}</select></label>
          <label>投递日期<input name="applied_at" type="date" defaultValue={editing?.applied_at} /></label>
          <label>下次跟进日期<input name="follow_up" type="date" defaultValue={editing?.next_follow_up_at} /></label>
          <label>关联收藏岗位<select name="saved_job" defaultValue={editing?.links.saved_job === "来源已删除" ? brokenRef : liveRef(editing?.links.saved_job)}>
            {editing?.links.saved_job === "来源已删除" && <option value={brokenRef}>保留原引用（来源已删除）</option>}
            <option value="">暂不关联</option>
            {savedJobs.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}
            {liveRef(editing?.links.saved_job) && !savedJobs.some((job) => job.id === editing?.links.saved_job) &&
              <option value={liveRef(editing?.links.saved_job)}>保留原有岗位引用</option>}
          </select></label>
          <label>关联岗位分析<select name="analysis" defaultValue={editing?.links.analysis === "来源已删除" ? brokenRef : editing ? liveRef(editing.links.analysis) : analysis?.id ?? ""}>
            {editing?.links.analysis === "来源已删除" && <option value={brokenRef}>保留原引用（来源已删除）</option>}
            <option value="">暂不关联</option>
            {analysis && <option value={analysis.id}>{analysis.title} · 当前分析</option>}
            {analyses.filter((row) => row.id !== analysis?.id).map((row) => <option key={row.id} value={row.id}>
              {row.title} · {row.created_at.slice(0, 10)}
            </option>)}
            {liveRef(editing?.links.analysis) && analysis?.id !== editing?.links.analysis
              && !analyses.some((row) => row.id === editing?.links.analysis) &&
              <option value={liveRef(editing?.links.analysis)}>保留原有分析引用</option>}
          </select></label>
          <label>使用的简历版本<select name="resume" defaultValue={editing?.links.resume_document === "来源已删除" ? brokenRef : liveRef(editing?.links.resume_document)}>
            {editing?.links.resume_document === "来源已删除" && <option value={brokenRef}>保留原引用（来源已删除）</option>}
            <option value="">暂不关联</option>
            {versions.map((row) => <option key={row.id} value={row.id}>{row.content.title} · v{row.version}</option>)}
            {liveRef(editing?.links.resume_document) && !versions.some((row) => row.id === editing?.links.resume_document) &&
              <option value={liveRef(editing?.links.resume_document)}>保留原有简历版本</option>}
          </select></label>
        </div>
        {moreAnalyses && <button className="secondary" type="button" onClick={() => setAnalysisOffset((offset) => offset + 15)}>
          加载更多历史分析
        </button>}
        {docsError && <p role="status">暂时无法加载简历版本。可保留当前引用，或稍后重试。</p>}
        <label>备注<textarea name="note" maxLength={4000} defaultValue={editing?.note} rows={3} /></label>
        <div className="report-actions"><button disabled={conflict}>保存投递</button>
          <button type="button" className="secondary" onClick={() => { setEdited(false); setEdit(null); setConflict(false); setError(""); }}>取消编辑</button></div>
      </fieldset>
    </form>}
    {error && <div role="alert" className="tracking-error"><p>{error}</p>
      <button type="button" className="secondary" disabled={locked} onClick={() => setReload((n) => n + 1)}>读取最新投递</button>
      {conflict && draft && editing && newer && newer.revision > editing.revision &&
        <EditConflict key={newer.revision} baseline={applicationFields(editing)} draft={draft} latest={applicationFields(newer)}
          onSave={(fields) => {
            setDraft(fields);
            setEdit(newer);
            void perform(() => updateJobApplication(userId, newer.id, fields, newer.revision), "投递已更新。", true);
          }} onDiscard={() => { setEdited(false); setEdit(null); setDraft(null); setConflict(false); setError(""); }} />}
    </div>}
    {rows && rows.length > 0 && <label>筛选投递<select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
      <option value="all">全部投递</option><option value="due">跟进已到期</option>
      {APPLICATION_STAGES.map((stage) => <option key={stage}>{stage}</option>)}
    </select></label>}
    {rows === null ? <p role="status">正在读取投递记录…</p>
      : rows.length === 0 ? <div className="insight-empty application-empty">
        <p>还没有投递记录。新建一条练练手，或先到「岗位匹配」分析并收藏感兴趣的岗位。</p>
        {!edit && <button type="button" className="secondary" disabled={locked}
          onClick={() => { setError(""); setEdit("new"); }}>新建第一条投递</button>}
      </div>
      : <div className="application-grid">
        {rows.filter((row) => filter === "all" || (filter === "due"
          ? row.stage !== "已结束" && row.next_follow_up_at && row.next_follow_up_at <= currentDate
          : row.stage === filter))
          .sort((a, b) => (a.next_follow_up_at || "9999").localeCompare(b.next_follow_up_at || "9999") || a.id.localeCompare(b.id))
          .map((row) => <article key={row.id} className="application-card">
          <div className="application-head"><h3>{row.role_title}</h3><span>{row.company}</span></div>
          <p>{row.next_follow_up_at ? `${row.next_follow_up_at <= currentDate && row.stage !== "已结束" ? "待跟进" : "下次跟进"} · ${row.next_follow_up_at}`
            : "未设跟进日期"}{row.applied_at ? " · 投递于 " + row.applied_at : ""}</p>
          {row.note && <p>{row.note}</p>}
          {Object.values(row.links).includes("来源已删除") && <p role="status">部分关联资料已删除，可编辑这条记录重新选择引用。</p>}
          {versions.find((doc) => doc.id === row.links.resume_document) && <small>使用的简历：{versions.find((doc) => doc.id === row.links.resume_document)?.content.title}</small>}
          <label>阶段<select value={row.stage} disabled={locked || !!edit} onChange={(event) => void perform(
            () => changeApplicationStage(userId, row.id, event.target.value as ApplicationStage, "", row.revision), "投递阶段已更新。",
          )}>{APPLICATION_STAGES.map((stage) => <option key={stage}>{stage}</option>)}</select></label>
          <details><summary>阶段记录（{row.history.length}）</summary><ol>
            {row.history.map((item, index) => <li key={index}>{item.at} · {item.stage}{item.note && ` · ${item.note}`}</li>)}
          </ol></details>
          <div className="tracking-actions"><button className="secondary" type="button" disabled={locked || !!edit}
            onClick={() => { setError(""); setEdit(row); }}>编辑投递</button>
            <button className="secondary" type="button" disabled={locked || !!edit} onClick={() => {
              const short = (t: string) => t.length > 20 ? t.slice(0, 20) + "…" : t;
              if (window.confirm(`删除「${short(row.company)} · ${short(row.role_title)}」的投递记录？删除后不可恢复。`)) {
                void perform(() => deleteJobApplication(userId, row.id), "投递记录已删除。");
              }
            }}>删除投递</button></div>
        </article>)}
      </div>}
  </section>;
}
