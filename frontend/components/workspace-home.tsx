"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, listLearningSchedules, previewLearningSchedule, saveLearningSchedule,
  listCareerGoals, listJobApplications, listSavedJobs, workspaceServiceIdentity, type CareerGoal, type CareerReport, type JobAnalysis,
  type LearningSchedule, type ScheduleDraft, type SavedJob,
  type JobApplication, type LearningProgressEntry, type Profile } from "@/lib/api";
import { recordGuideStep } from "@/lib/demo-guide";
import { siteHref, type WorkspacePane } from "@/lib/workspace-routes";

export function WorkspaceHome({ userId, caseMode, profile, evidenceCount, analysis, report, planProgress, canOperate, onNavigate }: {
  userId: string;
  caseMode: boolean;
  profile: Profile | null;
  evidenceCount: number;
  analysis: JobAnalysis | null;
  report: CareerReport | null;
  planProgress: LearningProgressEntry[] | null;
  canOperate: boolean;
  onNavigate: (pane: WorkspacePane, detail?: { analysis?: string; report?: string }) => void;
}) {
  const [goals, setGoals] = useState<CareerGoal[] | null>(null);
  const [saved, setSaved] = useState<SavedJob[] | null>(null);
  const [selectedGoal, setSelectedGoal] = useState("");
  const [goalFeedback, setGoalFeedback] = useState("");
  const [applicationsReady, setApplicationsReady] = useState(false);
  const preferenceKey = `careerlens-focus-goal:${JSON.stringify([caseMode ? "case" : "workspace", userId])}`;

  function selectGoal(id: string) {
    setSelectedGoal(id);
    setGoalFeedback("");
    try { window.sessionStorage.setItem(preferenceKey + workspaceServiceIdentity(), id); } catch { /* in-tab state remains */ }
  }
  const [followUp, setFollowUp] = useState<JobApplication>();
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    if (canOperate) void Promise.allSettled([
      listCareerGoals(userId), listJobApplications(userId), listSavedJobs(userId, "", 0, 50),
    ]).then(([goals, apps, jobs]) => {
      if (!active) return;
      if (goals.status === "fulfilled") {
        const active = goals.value.items.filter((row) => row.status === "active");
        setGoals(active);
        try {
          const key = preferenceKey + workspaceServiceIdentity();
          const prior = window.sessionStorage.getItem(key);
          if (prior && !active.some((row) => row.id === prior)) {
            window.sessionStorage.removeItem(key);
            setGoalFeedback("此前关注的目标已归档、删除或不可访问。");
          }
          setSelectedGoal(active.some((row) => row.id === prior) ? prior! : "");
        } catch { /* goals remain available */ }
      }
      if (jobs.status === "fulfilled") setSaved(jobs.value);
      if (apps.status === "fulfilled") setFollowUp(apps.value.items
        .filter((row) => row.next_follow_up_at && row.stage !== "已结束")
        .sort((a, b) => a.next_follow_up_at.localeCompare(b.next_follow_up_at))[0]);
      if (apps.status === "fulfilled") setApplicationsReady(true);
      setLoadError(goals.status === "rejected" || apps.status === "rejected" || jobs.status === "rejected");
    });
    return () => { active = false; };
  }, [canOperate, preferenceKey, retry, userId]);

  const goal = goals?.find((row) => row.id === selectedGoal);
  const goalJobs = saved?.filter((job) => goal?.saved_job_ids.includes(job.id)) ?? [];
  const relevantAnalysis = !goal || goalJobs.some((job) => job.jd_text.trim() === analysis?.jd_text.trim()) ? analysis : null;
  const nextTask = planProgress && relevantAnalysis?.learning_path.find((step) => !planProgress.some(
    (row) => row.stage === step.stage && row.skill === step.skill && ["已核对", "暂停"].includes(row.status),
  ));
  const overdue = followUp && followUp.next_follow_up_at <= new Date().toLocaleDateString("sv-SE");
  const qualification = relevantAnalysis?.report.match_coverage?.qualification_checks.some((row) => row.status === "unknown");
  const next: WorkspacePane = overdue ? "applications"
    : !profile || profile.freshness && profile.freshness.status !== "current" ? "profile"
    : !relevantAnalysis || qualification || relevantAnalysis.report.unresolved_required ? "matching"
    : nextTask ? "growth" : followUp ? "applications" : "dossier";
  const nextLabel = {
    profile: evidenceCount ? "核对资料并更新画像" : "添加第一段经历",
    matching: qualification || relevantAnalysis?.report.unresolved_required ? "核对岗位要求"
      : goal && !goalJobs.length ? "为目标关联岗位" : "分析目标岗位",
    growth: "继续 " + (nextTask ? nextTask.skill : "学习"),
    applications: "查看投递跟进", dossier: "整理求职材料",
  }[next];
  const nextDestination = next === "matching" && goal && !goalJobs.length ? "growth" : next;
  return <section className="workspace dashboard" aria-labelledby="dashboard-title">
    <div className="dashboard-intro">
      <div><h1 id="dashboard-title">职业工作台</h1>
        <p>{caseMode ? "用林澈的虚构资料练习，核对证据、岗位和下一步行动。"
          : "从已有的经历和目标继续。你也可以从当前最想解决的问题开始。"}</p></div>
      {caseMode && <a className="secondary dashboard-guide" href={siteHref("/demo/guide")}>查看案例引导</a>}
    </div>
    <div className="dashboard-grid">
      <div className="dashboard-goal-select">
        <label>当前关注目标<select value={selectedGoal} disabled={!goals}
          onChange={(event) => selectGoal(event.target.value)}>
          <option value="">{goals ? "暂不选择目标" : loadError ? "读取目标失败" : "正在读取目标…"}</option>
          {goals?.map((row) => <option value={row.id} key={row.id}>{row.title}</option>)}
        </select></label>
        <small>选择保存在本窗口。改变关注目标时可以重新核对关联岗位。</small>
        {goalFeedback && <p role="status">{goalFeedback}</p>}
      </div>
      <article className="dashboard-card dashboard-next">
        <small>建议先做</small><h2>{nextLabel}</h2>
        <p>{next === "profile" ? "一段项目、自述或简历就够开始。导入后可以核对每条结论的来源。"
          : next === "matching" ? goal && !goalJobs.length ? "先为目标关联一个收藏岗位。" : "把手头的招聘要求与已有材料逐项对照。"
          : next === "growth" ? nextTask?.goal : next === "applications" ? followUp?.role_title : "从确认过的档案选出相关经历。"}</p>
        <button type="button" onClick={() => onNavigate(nextDestination, relevantAnalysis ? { analysis: relevantAnalysis.id } : undefined)}>{nextLabel}</button>
      </article>
      <article className="dashboard-card">
        <h2>当前目标</h2>
        <p>{goal ? <><strong>{goal.title}</strong><br />{goal.target_role || "探索方向"} · 每周 {goal.weekly_hours} 小时</>
          : goals ? "可选择一个关注目标，也可以直接分析岗位。" : "正在读取目标…"}</p>
        <button type="button" className="secondary" onClick={() => onNavigate("growth")}>{goal ? "查看目标" : "设定职业目标"}</button>
      </article>
      <article className="dashboard-card">
        <h2>投递跟进</h2>
        <p>{followUp ? `${followUp.next_follow_up_at} · ${followUp.company} · ${followUp.role_title}` : applicationsReady ? "当前没有已安排日期的跟进。" : "正在读取跟进安排…"}</p>
        <button type="button" className="secondary" onClick={() => onNavigate("applications")}>查看投递</button>
      </article>
      <article className="dashboard-card">
        <h2>已整理的材料</h2>
        <p>{evidenceCount} 条可回查资料{report ? ` · 职业报告 v${report.version}` : ""}</p>
        <button type="button" className="secondary" onClick={() => report ? onNavigate("report", { report: report.id }) : onNavigate("profile")}>
          {report ? "查看报告" : "查看个人档案"}
        </button>
      </article>
    </div>
    {loadError && <p role="alert">暂时无法读取部分目标或投递信息。<button type="button" className="secondary"
      onClick={() => setRetry((value) => value + 1)}>重试</button></p>}
    {!profile && !caseMode && <nav className="dashboard-choice" aria-label="按目的开始">
      <button type="button" className="secondary" onClick={() => onNavigate("profile")}>我想探索职业方向</button>
      <button type="button" className="secondary" onClick={() => onNavigate("matching")}>我有目标岗位</button>
      <a href={siteHref("/learn")}>我想学习开发与项目实践</a>
    </nav>}
  </section>;
}

export function SchedulePreview({ planId, userId, schedule, initialHours, onApply }: {
  planId: string; userId: string; schedule: LearningSchedule; initialHours?: number;
  onApply: (schedule: LearningSchedule) => void;
}) {
  const [weeklyHours, setWeeklyHours] = useState(initialHours ?? schedule.weekly_hours ?? 8);
  const [preview, setPreview] = useState<ScheduleDraft | null>(null);
  const [history, setHistory] = useState<{ items: LearningSchedule[]; hasMore: boolean } | null>(null);
  const [inspected, setInspected] = useState<LearningSchedule | null>(null);
  const [status, setStatus] = useState<{ error: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const requestKey = useRef("");
  const valid = Number.isInteger(weeklyHours) && weeklyHours >= 1 && weeklyHours <= 80;

  async function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setStatus(null);
    try {
      await action();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setPreview(null);
      setStatus({ error: true, text: error instanceof Error ? error.message : "暂时无法读取学习安排。" });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function loadVersions() {
    void run(async () => {
      const offset = history?.items.filter((row) => row.version !== 0).length ?? 0;
      const page = await listLearningSchedules(planId, userId, offset);
      setHistory({ items: [...(history?.items ?? [page.original_schedule]), ...page.items], hasMore: page.has_more });
    });
  }

  return <form className="input-panel schedule-preview" onSubmit={(event) => {
    event.preventDefault();
    if (!preview) return;
    void run(async () => {
      const saved = await saveLearningSchedule(planId, userId, preview, requestKey.current);
      onApply(saved);
      if (saved.id) recordGuideStep("schedule", saved.id);
      setHistory(null);
      setInspected(null);
      setPreview(null);
      setStatus({ error: false, text: `排期 v${saved.version} 已生效。原岗位分析、历史报告和实际学习进度保持原记录。` });
    });
  }}>
    <h3>重新安排学习时间</h3>
    <p>按任务顺序估算整周。上次保存的预计工时会纳入下一次预览。</p>
    <label>每周学习小时<input type="number" min="1" max="80" step="1" required
      value={weeklyHours || ""} disabled={busy} onChange={(event) => { setWeeklyHours(Number(event.target.value)); setPreview(null); }} /></label>
    {!preview && <button type="button" className="secondary" disabled={!valid || busy}
      onClick={() => void run(async () => {
        setPreview(await previewLearningSchedule(planId, userId, weeklyHours));
        requestKey.current = crypto.randomUUID();
      })}>预览新排期</button>}
    {preview && <div className="schedule-preview-result" aria-label="排期预览">
      <p><strong>约 {preview.stages.reduce((sum, row) => sum + row.weeks, 0)} 周</strong>
        {" · "}{preview.stages.reduce((sum, row) => sum + (row.estimated_hours ?? 0), 0)} 小时</p>
      <ScheduleStages stages={preview.stages} />
      <div className="report-actions">
        <button type="submit" disabled={!valid || busy}>保存新排期</button>
        <button type="button" className="secondary" disabled={busy}
          onClick={() => { setWeeklyHours(schedule.weekly_hours ?? 8); setPreview(null); }}>取消预览</button>
      </div>
    </div>}
    {status && <p role={status.error ? "alert" : "status"}>{status.text}</p>}
    <details onToggle={(event) => { if (event.currentTarget.open && !history) loadVersions(); }}>
      <summary>排期历史</summary>
      {history?.items.map((item) => <button className="secondary" key={item.version} type="button"
        onClick={() => setInspected(item)}>{item.version === 0 ? "原始安排" : `排期 v${item.version}`}</button>)}
      {history?.hasMore && <button className="secondary" type="button" disabled={busy} onClick={loadVersions}>更多历史</button>}
      {!history && !busy && <button className="secondary" type="button" onClick={loadVersions}>读取历史</button>}
      {inspected && <div className="schedule-preview-result" aria-label="历史排期">
        <p>{inspected.version ? `排期 v${inspected.version}` : "原始安排"} · 每周 {inspected.weekly_hours ?? "未记录"} 小时</p>
        <ScheduleStages stages={inspected.stages} />
      </div>}
    </details>
  </form>;
}

function ScheduleStages({ stages }: { stages: LearningSchedule["stages"] }) {
  return <ol>{stages.map((row) => <li key={`${row.stage}:${row.skill}`}>
    {row.skill} · 第 {row.start_week ?? row.stage} 周起 · {row.weeks} 周 / {row.estimated_hours ?? "未记录"} 小时
  </li>)}</ol>;
}
