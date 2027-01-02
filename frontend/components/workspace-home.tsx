"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, archiveGoalPlan, confirmGoalPlan, describeApiError, getGoalOverview, listCareerGoals, listGoalPlans,
  listJobApplications, listLearningSchedules,
  previewLearningSchedule, saveLearningSchedule, workspaceServiceIdentity,
  type CareerGoal, type CareerReport, type GoalOverview, type GoalPlan, type GoalRequirementStatus,
  type JobAnalysis, type JobApplication, type LearningProgressEntry, type LearningSchedule,
  type Profile, type ScheduleDraft } from "@/lib/api";
import { recordGuideStep, useCaseGuide } from "@/lib/demo-guide";
import { caseGuide, caseGuideHref, siteHref, type WorkspacePane } from "@/lib/workspace-routes";

const REQUIREMENT_STATUS_LABEL: Record<GoalRequirementStatus, string> = {
  covered: "已有证据支持", partial: "部分支持", unknown: "待核实", gap: "已确认缺口",
};

export function WorkspaceHome({ userId, caseMode, profile, evidenceCount, analysis, report, planProgress, canOperate, onNavigate, focusedGoalId }: {
  userId: string;
  caseMode: boolean;
  profile: Profile | null;
  evidenceCount: number;
  analysis: JobAnalysis | null;
  report: CareerReport | null;
  planProgress: LearningProgressEntry[] | null;
  canOperate: boolean;
  focusedGoalId?: string | null;
  onNavigate: (pane: WorkspacePane, detail?: {
    analysis?: string; report?: string; savedJob?: string; requirement?: string;
    goal?: string; application?: string; action?: string;
    anchor?: "import-form" | "sources";
  }) => void;
}) {
  const [goals, setGoals] = useState<CareerGoal[] | null>(null);
  const [overview, setOverview] = useState<GoalOverview | null>(null);
  const [overviewResourceKey, setOverviewResourceKey] = useState("");
  const [goalPlans, setGoalPlans] = useState<GoalPlan[]>([]);
  const [goalPlansEnabled, setGoalPlansEnabled] = useState(false);
  const [planBusy, setPlanBusy] = useState(false);
  const [planFeedback, setPlanFeedback] = useState("");
  const planRequestKeys = useRef<Record<string, string>>({});
  const planKeySequence = useRef(0);
  const [planResourceKey, setPlanResourceKey] = useState("");
  const [overviewErrorGoal, setOverviewErrorGoal] = useState<string | null>(null);
  const [selectedGoal, setSelectedGoal] = useState("");
  // F4: 深链 ?goal= 只决定初始关注目标；用户手动切换后必须以选择为准，
  // 否则下拉框会被 focusedGoalId 锁死。
  const [userPickedGoal, setUserPickedGoal] = useState(false);
  const activeGoalId = !userPickedGoal && focusedGoalId && goals?.some((row) => row.id === focusedGoalId)
    ? focusedGoalId : selectedGoal;
  const [goalFeedback, setGoalFeedback] = useState("");
  const [applicationsReady, setApplicationsReady] = useState(false);
  const preferenceKey = `careerlens-focus-goal:${JSON.stringify([caseMode ? "case" : "workspace", userId])}`;

  const selectGoal = useCallback((id: string) => {
    setUserPickedGoal(true);
    setSelectedGoal(id);
    setGoalFeedback("");
    try { window.sessionStorage.setItem(preferenceKey + workspaceServiceIdentity(), id); } catch { /* in-tab state remains */ }
  }, [preferenceKey]);
  const activeGoalRef = useRef(activeGoalId);
  useEffect(() => { activeGoalRef.current = activeGoalId; }, [activeGoalId]);
  const [followUp, setFollowUp] = useState<JobApplication>();
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    if (canOperate) void Promise.allSettled([
      listCareerGoals(userId), listJobApplications(userId),
    ]).then(([goals, apps]) => {
      if (!active) return;
      if (goals.status === "fulfilled") {
        const activeGoals = goals.value.items.filter((row) => row.status === "active");
        setGoals(activeGoals);
        try {
          const key = preferenceKey + workspaceServiceIdentity();
          const prior = window.sessionStorage.getItem(key);
          if (prior && !activeGoals.some((row) => row.id === prior)) {
            window.sessionStorage.removeItem(key);
            setGoalFeedback("此前关注的目标已归档、删除或不可访问。");
          }
          setSelectedGoal(activeGoals.some((row) => row.id === prior) ? prior! : "");
        } catch { /* goals remain available */ }
      }
      if (apps.status === "fulfilled") setFollowUp(apps.value.items
        .filter((row) => row.next_follow_up_at && row.stage !== "已结束")
        .sort((a, b) => a.next_follow_up_at.localeCompare(b.next_follow_up_at))[0]);
      if (apps.status === "fulfilled") setApplicationsReady(true);
      setLoadError(goals.status === "rejected" || apps.status === "rejected");
    });
    return () => { active = false; };
  }, [canOperate, preferenceKey, retry, userId]);

  useEffect(() => {
    if (!canOperate || !activeGoalId) return;
    let active = true;
    const controller = new AbortController();
    const resourceKey = `${workspaceServiceIdentity()}|${userId}|${activeGoalId}`;
    void getGoalOverview(userId, activeGoalId, controller.signal).then((data) => {
      if (!active || data.goal.id !== activeGoalId) return;
      setOverview(data);
      setOverviewResourceKey(resourceKey);
      setOverviewErrorGoal((current) => current === activeGoalId ? null : current);
    }, () => {
      if (!active) return;
      setOverviewResourceKey(resourceKey);
      setOverviewErrorGoal(activeGoalId);
    });
    return () => { active = false; controller.abort(); };
  }, [canOperate, retry, activeGoalId, userId]);

  const goal = goals?.find((row) => row.id === activeGoalId);
  const planIdentity = `${workspaceServiceIdentity()}|${userId}|${activeGoalId ?? ""}`;
  // Overviews are keyed by goal id, so a previous goal's data never shows.
  const overviewIdentity = `${workspaceServiceIdentity()}|${userId}|${activeGoalId ?? ""}`;
  const goalOverview = goal && overview?.goal.id === goal.id
    && overviewResourceKey === overviewIdentity ? overview : null;
  useEffect(() => {
    // The storage flag is off by default: a 404 simply hides this entry.
    if (!canOperate || caseMode || !activeGoalId || !goalOverview) return;
    let active = true;
    const resourceKey = `${workspaceServiceIdentity()}|${userId}|${activeGoalId}`;
    const controller = new AbortController();
    void listGoalPlans(activeGoalId, userId, controller.signal).then((data) => {
      if (!active) return;
      setGoalPlansEnabled(true);
      setGoalPlans(data.items);
      setPlanResourceKey(resourceKey);
    }, (error: unknown) => {
      if (!active) return;
      setGoalPlansEnabled(false);
      setGoalPlans([]);
      setPlanResourceKey(resourceKey);
      if (!(error instanceof ApiError && error.status === 404)) setPlanFeedback("目标计划列表暂时无法读取。");
    });
    return () => { active = false; controller.abort(); };
  }, [canOperate, caseMode, goalOverview, retry, activeGoalId, userId]);

  async function saveGoalPlan() {
    if (!goalOverview || !goal || planBusy) return;
    const digest = goalOverview.budget_preview.digest;
    // B2: keep the key stable for retries of the same confirmed preview.
    const resourceKey = `${workspaceServiceIdentity()}|${userId}|${goal.id}|${digest}`;
    let requestKey = planRequestKeys.current[resourceKey];
    if (!requestKey) {
      planKeySequence.current += 1;
      requestKey = globalThis.crypto?.randomUUID?.() ?? `plan-${planKeySequence.current}`;
      planRequestKeys.current[resourceKey] = requestKey;
    }
    setPlanBusy(true);
    setPlanFeedback("");
    try {
      const writeIdentity = `${workspaceServiceIdentity()}|${userId}|${goal.id}`;
      const saved = await confirmGoalPlan(goal.id, {
        user_id: userId, weekly_hours: goal.weekly_hours,
        expected_digest: digest, request_key: requestKey,
        expected_goal_revision: goal.revision, confirmed: true,
      });
      if (activeGoalRef.current !== goal.id
        || writeIdentity !== `${workspaceServiceIdentity()}|${userId}|${activeGoalRef.current}`) return;
      setGoalPlans((current) => [saved, ...current.filter((row) => row.id !== saved.id)]);
      setPlanFeedback(`已保存目标预算快照 v${saved.version}；不是可执行排期，原排期与进度未改动。`);
    } catch (error) {
      setPlanFeedback(describeApiError(error, "保存失败，请重新确认预览。"));
    } finally {
      setPlanBusy(false);
    }
  }

  async function archivePlan(plan: GoalPlan) {
    if (!goal || planBusy) return;
    setPlanBusy(true); setPlanFeedback("");
    try {
      await archiveGoalPlan(goal.id, plan.id, {
        user_id: userId, expected_version: plan.version,
      });
      const writeIdentity = `${workspaceServiceIdentity()}|${userId}|${goal.id}`;
      const refreshed = await listGoalPlans(goal.id, userId);
      if (activeGoalRef.current !== goal.id
        || writeIdentity !== `${workspaceServiceIdentity()}|${userId}|${activeGoalRef.current}`) return;
      setGoalPlans(refreshed.items);
      setPlanFeedback(`预算快照 v${plan.version} 已归档，历史版本保留。`);
    } catch (error) {
      setPlanFeedback(describeApiError(error, "归档失败，请重试。"));
    } finally {
      setPlanBusy(false);
    }
  }

  const overviewError = Boolean(goal) && overviewErrorGoal === activeGoalId;
  const goalFocus = goalOverview?.focus ?? null;
  const goalAnalysisLinked = Boolean(goalOverview?.jobs.some(
    (job) => job.state === "current" && job.analysis_id === analysis?.id,
  ));
  const relevantAnalysis = goal ? (goalAnalysisLinked ? analysis : null) : analysis;
  const nextTask = planProgress && relevantAnalysis?.learning_path.find((step) => !planProgress.some(
    (row) => row.stage === step.stage && row.skill === step.skill && ["已核对", "暂停"].includes(row.status),
  ));
  const overdue = followUp && followUp.next_follow_up_at <= new Date().toLocaleDateString("sv-SE");
  const qualification = relevantAnalysis?.report.match_coverage?.qualification_checks.some((row) => row.status === "unknown");
  const profilePending = !profile || Boolean(profile.freshness && profile.freshness.status !== "current");
  const contextAnalysisId = goal ? goalFocus?.analysis_id : analysis?.id;

  let next: { pane: WorkspacePane; label: string; description: string; analysis?: string };
  if (overdue && followUp) {
    next = {
      pane: "applications", label: "查看投递跟进",
      description: `${followUp.company} · ${followUp.role_title} · ${followUp.next_follow_up_at}`,
      analysis: contextAnalysisId,
    };
  } else if (profilePending) {
    next = {
      pane: "profile", label: evidenceCount ? "核对资料并更新画像" : "添加第一段经历",
      description: "一段项目、自述或简历就够开始。导入后可以核对每条结论的来源。",
      analysis: contextAnalysisId,
    };
  } else if (goal && overviewError) {
    next = {
      pane: "growth", label: "查看目标",
      description: "暂时无法读取目标岗位聚合，可重试后再看下一步建议。",
      analysis: contextAnalysisId,
    };
  } else if (goal && !goalOverview) {
    next = {
      pane: "growth", label: "正在读取目标岗位…",
      description: "正在核对目标关联岗位与最新分析，稍后给出下一步。",
      analysis: analysis?.id,
    };
  } else if (goal && goalOverview) {
    if (goalOverview.counts.linked_jobs === 0) {
      next = {
        pane: "growth", label: "为目标关联岗位",
        description: "先为目标关联一个收藏岗位。", analysis: analysis?.id,
      };
    } else if (!goalFocus) {
      next = {
        pane: "matching", label: "分析目标岗位",
        description: "把手头的招聘要求与已有材料逐项对照。",
      };
    } else if (goalFocus.needs_review) {
      next = {
        pane: "matching", label: "核对岗位要求",
        description: "把手头的招聘要求与已有材料逐项对照。", analysis: goalFocus.analysis_id,
      };
    } else if (!relevantAnalysis) {
      next = {
        pane: "matching", label: "查看目标岗位分析",
        description: goalFocus.title, analysis: goalFocus.analysis_id,
      };
    } else if (nextTask) {
      next = { pane: "growth", label: "继续 " + nextTask.skill, description: nextTask.goal, analysis: relevantAnalysis.id };
    } else if (followUp) {
      next = {
        pane: "applications", label: "查看投递跟进",
        description: `${followUp.company} · ${followUp.role_title}`, analysis: relevantAnalysis.id,
      };
    } else {
      next = {
        pane: "dossier", label: "整理求职材料",
        description: "从确认过的档案选出相关经历。", analysis: relevantAnalysis.id,
      };
    }
  } else if (!relevantAnalysis || qualification || relevantAnalysis.report.unresolved_required) {
    const review = Boolean(relevantAnalysis && (qualification || relevantAnalysis.report.unresolved_required));
    next = {
      pane: "matching", label: review ? "核对岗位要求" : "分析目标岗位",
      description: "把手头的招聘要求与已有材料逐项对照。", analysis: relevantAnalysis?.id,
    };
  } else if (nextTask) {
    next = { pane: "growth", label: "继续 " + nextTask.skill, description: nextTask.goal, analysis: relevantAnalysis.id };
  } else if (followUp) {
    next = {
      pane: "applications", label: "查看投递跟进",
      description: `${followUp.company} · ${followUp.role_title}`, analysis: relevantAnalysis.id,
    };
  } else {
    next = {
      pane: "dossier", label: "整理求职材料",
      description: "从确认过的档案选出相关经历。", analysis: analysis?.id,
    };
  }
  return <section className="workspace dashboard" aria-labelledby="dashboard-title">
    <div className="dashboard-intro">
      <div><h1 id="dashboard-title">职业工作台</h1>
        <p>{caseMode ? "用林澈的虚构资料练习，核对证据、岗位和下一步行动。"
          : "从已有的经历和目标继续。你也可以从当前最想解决的问题开始。"}</p></div>
      {caseMode && <a className="secondary dashboard-guide" href={siteHref("/demo/guide")}>查看案例引导</a>}
    </div>
    {caseMode && <CaseHomeProgress />}
    <div className="dashboard-grid">
      <div className="dashboard-goal-select">
        <label>当前关注目标<select value={activeGoalId} disabled={!goals}
          onChange={(event) => selectGoal(event.target.value)}>
          <option value="">{goals ? "暂不选择目标" : loadError ? "读取目标失败" : "正在读取目标…"}</option>
          {goals?.map((row) => <option value={row.id} key={row.id}>{row.title}</option>)}
        </select></label>
        <small>选择保存在本窗口。改变关注目标时可以重新核对关联岗位。</small>
        {goalFeedback && <p role="status">{goalFeedback}</p>}
      </div>
      {goalOverview?.decision && <article className="dashboard-card dashboard-decision" aria-label="下一步决策">
        <small>具体下一步</small><h2>{goalOverview.decision.primary.message}</h2>
        <button type="button" onClick={() => {
          const target = goalOverview.decision.primary.target;
          onNavigate(target.pane, target.detail);
        }}>打开具体事项</button>
        {goalOverview.decision.primary.target.scope === "global" && <small> · 全局投递提醒</small>}
        {goalOverview.decision.remaining_count > 0 && <p><small>
          另有 {goalOverview.decision.remaining_count} 项待处理；这只是推荐，不影响手动探索。
        </small></p>}
      </article>}
      {!goalOverview && !caseMode && <article className="dashboard-card dashboard-next">
        <small>建议先做</small><h2>{next.label}</h2>
        <p>{next.description}</p>
        <button type="button" onClick={() => onNavigate(
          next.pane, next.analysis ? { analysis: next.analysis } : undefined,
        )}>{next.label}</button>
      </article>}
      <article className="dashboard-card">
        <h2>当前目标</h2>
        <p>{goal ? <><strong>{goal.title}</strong><br />{goal.target_role || "探索方向"} · 每周 {goal.weekly_hours} 小时</>
          : goals ? "可选择一个关注目标，也可以直接分析岗位。" : "正在读取目标…"}</p>
        <button type="button" className="secondary" onClick={() => onNavigate("growth")}>{goal ? "查看目标" : "设定职业目标"}</button>
      </article>
      {goal && <article className="dashboard-card dashboard-goal-overview" aria-label="目标岗位聚合">
        <h2>目标岗位聚合</h2>
        {overviewError ? <p role="alert">暂时无法读取目标岗位聚合。<button type="button" className="secondary"
          onClick={() => { setOverviewErrorGoal(null); setRetry((value) => value + 1); }}>重试</button></p>
        : !goalOverview ? <p role="status">正在读取目标岗位聚合…</p>
        : <>
          <p><strong>{goalOverview.counts.linked_jobs} 个关联岗位</strong>
            {" · "}当前分析 {goalOverview.counts.analyzed_current}
            {goalOverview.counts.analyzed_stale ? ` · 已过期 ${goalOverview.counts.analyzed_stale}` : ""}
            {goalOverview.counts.not_analyzed ? ` · 待分析 ${goalOverview.counts.not_analyzed}` : ""}
            {goalOverview.counts.jobs_deleted ? ` · 已删除 ${goalOverview.counts.jobs_deleted}` : ""}
          </p>
          {goalOverview.requirements.length > 0 && <ul className="goal-requirement-list">
            {goalOverview.requirements.slice(0, 4).map((row) => <li key={row.key}>
              {row.name} · {row.priority === "required" ? "必需" : "加分"} · {row.job_count} 个岗位 · {REQUIREMENT_STATUS_LABEL[row.status]}
            </li>)}
          </ul>}
          {goalOverview.actions.length > 0 && <p>候选共性行动：
            {goalOverview.actions.slice(0, 3).map((row) => row.skill).join("、")}
            {goalOverview.actions.length > 3 ? ` 等 ${goalOverview.actions.length} 项` : ""}
          </p>}
          {goalOverview.budget_preview && <p>
            统一预算预览：{goalOverview.budget_preview.total_hours} 小时 · {goalOverview.budget_preview.total_weeks} 周
            （每周 {goal.weekly_hours} 小时，同一技能跨岗位只计一次）
            {goalOverview.budget_preview.unestimated.length
              ? ` · ${goalOverview.budget_preview.unestimated.length} 项缺工时估算，未排入周数` : ""}
          </p>}
          {goalOverview.budget_preview?.stages.length > 0 && <small>
            预览阶段：{goalOverview.budget_preview.stages.slice(0, 3).map((row) =>
              `${row.skill} ${row.estimated_hours}h/${row.weeks}周${row.progress_status && row.progress_status !== "not_started" ? `（${row.progress_status}）` : ""}`,
            ).join("、")}
            {goalOverview.budget_preview.stages.length > 3 ? "…" : ""} · 只读，不覆盖原排期
          </small>}
          {goalOverview.budget_preview.needs_attention.length > 0 && <small>
            另有 {goalOverview.budget_preview.needs_attention.length} 项待核实/暂停/已核对/任选，未计入学习工时。
          </small>}
          {goalPlansEnabled && planResourceKey === planIdentity && <div className="goal-plan-actions">
            {goalPlans.some((row) => row.source_digest === goalOverview.budget_preview.digest)
              ? <small>该预算快照已保存为 v{goalPlans.find(
                  (row) => row.source_digest === goalOverview.budget_preview.digest,
                )?.version}；重复确认不会生成新版本。</small>
              : <button type="button" disabled={planBusy} onClick={() => void saveGoalPlan()}>
                  {planBusy ? "保存中…" : "确认保存预算快照"}
                </button>}
            {goalPlans.length > 0 && <ul className="goal-plan-history">
              {goalPlans.slice(0, 5).map((row) => <li key={row.id}>
                <small>v{row.version} · {row.status}
                  {row.source_status ? ` · ${row.source_status === "source_changed" ? "来源已变化" : row.source_status === "current" ? "与当前一致" : row.source_status === "archived" ? "已归档" : "已清理"}` : ""}
                </small>
                {row.can_reconfirm && <button type="button" className="secondary"
                  onClick={() => onNavigate("growth", { goal: goal.id })}>重新预览</button>}
                {row.snapshot.redacted && <small> · 已按隐私规则清理，不可恢复</small>}
                {!row.snapshot.redacted && !row.snapshot.stages && <small> · 旧版快照，来源与任务未记录</small>}
                {!row.snapshot.redacted && row.snapshot.stages?.[0]?.saved_job_ids?.[0]
                  && <button type="button" className="secondary"
                    onClick={() => onNavigate("matching", {
                      savedJob: row.snapshot.stages![0].saved_job_ids![0],
                    })}>来源岗位</button>}
                {row.status === "confirmed" && <button type="button" className="secondary"
                  disabled={planBusy} onClick={() => void archivePlan(row)}>归档</button>}
              </li>)}
            </ul>}
            {planFeedback && <small role="status">{planFeedback}</small>}
          </div>}
          {!goalOverview.complete && <small>{goalOverview.warnings[0]?.message}
            {goalOverview.warnings.length > 1 ? `（另有 ${goalOverview.warnings.length - 1} 条说明）` : ""}</small>}
          <small>只读聚合，不修改画像、计划或进度。</small>
        </>}
      </article>}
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
      onClick={() => { setOverviewErrorGoal(null); setRetry((value) => value + 1); }}>重试</button></p>}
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
    {!valid && <p className="insight-note" role="status">每周学习小时需为 1–80 的整数，调整后才能预览。</p>}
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

function CaseHomeProgress() {
  const receipts = useCaseGuide();
  const done = caseGuide.filter(({ id }) => receipts[id]?.status === "done").length;
  const next = caseGuide.find(({ id }) => receipts[id]?.status !== "done" && receipts[id]?.status !== "skipped");
  return (
    <section className="dashboard-card dashboard-case-progress" aria-label="案例引导进度">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <small>案例引导 {done} / {caseGuide.length}</small>
          <h2 className="m-0 mt-1">{next ? `下一步：${next.title}` : "六步已走完，可以继续自由探索"}</h2>
          <p className="m-0 mt-1">{next ? next.task : "回到案例引导查看每一步状态，或用自己的资料开始。"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {next && <a href={caseGuideHref(next.pane)}>进入下一步</a>}
          <a href={siteHref("/demo/guide")} className="secondary">查看全部步骤</a>
        </div>
      </div>
      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
        <div className="h-full rounded-full bg-brand" style={{ width: `${(done / caseGuide.length) * 100}%` }} />
      </div>
    </section>
  );
}
