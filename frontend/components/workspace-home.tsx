"use client";

import { useEffect, useState, type FormEvent } from "react";
import { listCareerGoals, listJobApplications, type CareerGoal, type CareerReport, type JobAnalysis,
  type JobApplication, type LearningProgressEntry, type Profile } from "@/lib/api";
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
  onNavigate: (pane: WorkspacePane) => void;
}) {
  const [goal, setGoal] = useState<CareerGoal>();
  const [followUp, setFollowUp] = useState<JobApplication>();
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    if (canOperate) void Promise.allSettled([listCareerGoals(userId), listJobApplications(userId)]).then(([goals, apps]) => {
      if (!active) return;
      if (goals.status === "fulfilled") setGoal(goals.value.items.find((row) => row.status === "active"));
      if (apps.status === "fulfilled") setFollowUp(apps.value.items
        .filter((row) => row.next_follow_up_at && row.stage !== "已结束")
        .sort((a, b) => a.next_follow_up_at.localeCompare(b.next_follow_up_at))[0]);
      setLoadError(goals.status === "rejected" || apps.status === "rejected");
    });
    return () => { active = false; };
  }, [canOperate, retry, userId]);

  const next: WorkspacePane = !profile || profile.freshness?.status !== "current" && profile.freshness?.status !== undefined
    ? "profile" : !analysis ? "matching" : analysis.learning_path.length ? "growth" : "dossier";
  const nextLabel = { profile: evidenceCount ? "核对资料并更新画像" : "添加第一段经历",
    matching: "分析目标岗位", growth: "查看下一项学习任务", dossier: "整理求职材料" }[next];
  const nextTask = analysis?.learning_path.find((step) => !planProgress?.some(
    (row) => row.stage === step.stage && row.skill === step.skill && row.status === "已核对",
  ));
  return <section className="workspace dashboard" aria-labelledby="dashboard-title">
    <div className="dashboard-intro">
      <div><h1 id="dashboard-title">职业工作台</h1>
        <p>{caseMode ? "用林澈的虚构资料练习，核对证据、岗位和下一步行动。"
          : "从已有的经历和目标继续。你也可以从当前最想解决的问题开始。"}</p></div>
      {caseMode && <a className="secondary dashboard-guide" href={siteHref("/demo/guide")}>查看案例引导</a>}
    </div>
    <div className="dashboard-grid">
      <article className="dashboard-card dashboard-next">
        <small>建议先做</small><h2>{nextLabel}</h2>
        <p>{next === "profile" ? "一段项目、自述或简历就够开始。导入后可以核对每条结论的来源。"
          : next === "matching" ? "把手头的招聘要求与已有材料逐项对照。"
          : next === "growth" ? nextTask?.goal || "回看已完成的任务和保存的成果。" : "从确认过的档案选出相关经历。"}</p>
        <button type="button" onClick={() => onNavigate(next)}>{nextLabel}</button>
      </article>
      <article className="dashboard-card">
        <h2>当前目标</h2>
        <p>{goal ? <><strong>{goal.title}</strong><br />{goal.target_role || "探索方向"} · 每周 {goal.weekly_hours} 小时</>
          : "可以先写一个方向，之后再关联合适的岗位。"}</p>
        <button type="button" className="secondary" onClick={() => onNavigate("growth")}>{goal ? "查看目标" : "设定职业目标"}</button>
      </article>
      <article className="dashboard-card">
        <h2>投递跟进</h2>
        <p>{followUp ? `${followUp.next_follow_up_at} · ${followUp.company} · ${followUp.role_title}` : "当前没有已安排日期的跟进。"}</p>
        <button type="button" className="secondary" onClick={() => onNavigate("applications")}>查看投递</button>
      </article>
      <article className="dashboard-card">
        <h2>已整理的材料</h2>
        <p>{evidenceCount} 条可回查资料{report ? ` · 职业报告 v${report.version}` : ""}</p>
        <button type="button" className="secondary" onClick={() => onNavigate(report ? "report" : "profile")}>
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

export function SchedulePreview({ analysis, onApply, busy, caseMode, progress }: {
  analysis: JobAnalysis;
  onApply: (event: FormEvent<HTMLFormElement>, hours: number) => void;
  busy: boolean; caseMode: boolean; progress: LearningProgressEntry[] | null;
}) {
  const [preview, setPreview] = useState(false);
  const savedHours = analysis.report.weekly_hours ?? 10;
  const [weeklyHours, setWeeklyHours] = useState(savedHours);
  if (!analysis.learning_path.length) return null;
  const valid = Number.isInteger(weeklyHours) && weeklyHours >= 1 && weeklyHours <= 80;
  let next = 1;
  const steps = valid ? analysis.learning_path.map((row) => {
    const override = caseMode ? progress?.find((item) => item.skill === row.skill && item.stage === row.stage)?.estimated_hours_override : undefined;
    const hours = override ?? row.estimated_hours ?? 0;
    const weeks = Math.max(1, Math.ceil(hours / weeklyHours));
    const start = next;
    next += weeks;
    return { ...row, hours, weeks, start };
  }) : [];
  return <form className="input-panel schedule-preview" onSubmit={(event) => {
    onApply(event, weeklyHours);
    setPreview(false);
  }}>
    <h3>重新安排学习时间</h3>
    <label>每周学习小时<input type="number" min="1" max="80" step="1" required
      value={weeklyHours || ""} disabled={busy} onChange={(event) => { setWeeklyHours(Number(event.target.value)); setPreview(false); }} /></label>
    {!preview && <button type="button" className="secondary" disabled={!valid || busy}
      onClick={() => setPreview(true)}>预览新排期</button>}
    {preview && <div className="schedule-preview-result" aria-label="排期预览">
      <p><strong>约 {next - 1} 周</strong> · {steps.reduce((sum, row) => sum + row.hours, 0)} 小时</p>
      <ol>{steps.map((row) => <li key={row.stage}>{row.skill} · 第 {row.start} 周起 · {row.weeks} 周 / {row.hours} 小时</li>)}</ol>
      <p>{caseMode ? "确认后更新本窗口的学习计划。" : "确认后提交新的岗位分析。实际计划以任务结果为准，旧分析和进度仍可回看。"}</p>
      <div className="report-actions">
        <button type="submit" disabled={!valid || busy}>{caseMode ? "保存案例排期" : "提交新分析"}</button>
        <button type="button" className="secondary" onClick={() => { setWeeklyHours(savedHours); setPreview(false); }}>取消预览</button>
      </div>
    </div>}
  </form>;
}
