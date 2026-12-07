"use client";

import { useEffect, useState } from "react";
import {
  changeApplicationStage, createCareerGoal, createJobApplication,
  deleteCareerGoal, deleteJobApplication, listCareerGoals, listJobApplications,
  updateCareerGoal,
  type ApplicationStage, type CareerGoal, type GoalFields, type JobApplication,
} from "@/lib/api";

const STAGES: ApplicationStage[] = ["待评估", "准备投递", "已投递", "笔试/面试", "Offer", "已结束"];

function GoalPanel({ userId, busy, onNotice }: {
  userId: string; busy: boolean; onNotice: (text: string) => void;
}) {
  const [goals, setGoals] = useState<CareerGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [weeklyHours, setWeeklyHours] = useState(6);

  async function load() {
    try {
      setGoals((await listCareerGoals(userId)).items);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取目标失败");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function add(event: React.FormEvent) {
    event.preventDefault();
    try {
      const fields: GoalFields = {
        title: title.trim(), target_role: targetRole.trim(), target_date: targetDate,
        weekly_hours: weeklyHours, status: "active", saved_job_ids: [], note: "",
      };
      await createCareerGoal(userId, fields);
      setTitle(""); setTargetRole(""); setTargetDate("");
      onNotice("目标已保存");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败");
    }
  }

  async function archive(goal: CareerGoal) {
    try {
      const fields: GoalFields = {
        title: goal.title, target_role: goal.target_role, target_date: goal.target_date,
        weekly_hours: goal.weekly_hours,
        status: goal.status === "active" ? "archived" : "active",
        saved_job_ids: goal.saved_job_ids, note: goal.note,
      };
      await updateCareerGoal(userId, goal.id, fields, goal.revision);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "更新失败");
    }
  }

  async function remove(goal: CareerGoal) {
    try {
      await deleteCareerGoal(userId, goal.id);
      onNotice("目标已删除");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "删除失败");
    }
  }

  return (
    <section className="tracking-section">
      <div className="section-heading"><div>
        <h3>长期职业目标</h3>
        <p>设定一个可持续跟进的方向。目标只是计划输入，不会自动写入画像或制造能力事实。</p>
      </div></div>
      <form className="input-panel tracking-form" onSubmit={add}>
        <label>目标名称<input value={title} maxLength={255} required disabled={busy}
          onChange={(e) => setTitle(e.target.value)} placeholder="如：AI Agent 工程师" /></label>
        <label>目标岗位<input value={targetRole} maxLength={255} disabled={busy}
          onChange={(e) => setTargetRole(e.target.value)} /></label>
        <label>目标时间<input type="month" value={targetDate} disabled={busy}
          onChange={(e) => setTargetDate(e.target.value)} /></label>
        <label>每周投入（小时）<input type="number" min="0" max="80" value={weeklyHours}
          disabled={busy} onChange={(e) => setWeeklyHours(Number(e.target.value))} /></label>
        <button disabled={busy || !title.trim()}>添加目标</button>
      </form>
      {error && <p role="alert" className="insight-note">{error}</p>}
      {loading ? <p className="insight-empty">正在读取目标…</p>
        : goals.length === 0 ? <p className="insight-empty">还没有目标。先写一个你想持续跟进的方向。</p>
        : <ul className="tracking-list">{goals.map((goal) => (
          <li key={goal.id}>
            <div><strong>{goal.title}</strong>
              <small>{goal.target_role || "未指定岗位"} · {goal.target_date || "未设时间"} · 每周 {goal.weekly_hours}h · {goal.status === "active" ? "进行中" : "已归档"}</small></div>
            <div className="tracking-actions">
              <button type="button" className="secondary" onClick={() => void archive(goal)}>
                {goal.status === "active" ? "归档" : "恢复"}</button>
              <button type="button" className="secondary" onClick={() => void remove(goal)}>删除</button>
            </div>
          </li>
        ))}</ul>}
    </section>
  );
}

function ApplicationPanel({ userId, busy, onNotice }: {
  userId: string; busy: boolean; onNotice: (text: string) => void;
}) {
  const [apps, setApps] = useState<JobApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [company, setCompany] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [stage, setStage] = useState<ApplicationStage>("待评估");

  async function load() {
    try { setApps((await listJobApplications(userId)).items); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "读取投递失败"); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function add(event: React.FormEvent) {
    event.preventDefault();
    try {
      await createJobApplication(userId, {
        company: company.trim(), role_title: roleTitle.trim(), stage,
        applied_at: "", next_follow_up_at: "", note: "",
      });
      setCompany(""); setRoleTitle(""); setStage("待评估");
      onNotice("投递记录已创建");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "创建失败"); }
  }

  async function advance(app: JobApplication, next: ApplicationStage) {
    if (next === app.stage) return;
    try {
      await changeApplicationStage(userId, app.id, next, "", app.revision);
      onNotice(`已更新为「${next}」`);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "状态更新失败"); }
  }

  async function remove(app: JobApplication) {
    try {
      await deleteJobApplication(userId, app.id);
      onNotice("投递记录已删除");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "删除失败"); }
  }

  return (
    <section className="tracking-section">
      <div className="section-heading"><div>
        <h3>求职投递跟踪</h3>
        <p>手工维护投递阶段与跟进时间；阶段变更保留时间记录。不自动投递、不外发邮件，也不虚构真实数据。</p>
      </div></div>
      <form className="input-panel tracking-form" onSubmit={add}>
        <label>公司<input value={company} maxLength={255} required disabled={busy}
          onChange={(e) => setCompany(e.target.value)} /></label>
        <label>岗位名称<input value={roleTitle} maxLength={255} required disabled={busy}
          onChange={(e) => setRoleTitle(e.target.value)} /></label>
        <label>当前阶段<select value={stage} disabled={busy} onChange={(e) => setStage(e.target.value as ApplicationStage)}>
          {STAGES.map((s) => <option key={s}>{s}</option>)}
        </select></label>
        <button disabled={busy || !company.trim() || !roleTitle.trim()}>添加记录</button>
      </form>
      {error && <p role="alert" className="insight-note">{error}</p>}
      {loading ? <p className="insight-empty">正在读取投递记录…</p>
        : apps.length === 0 ? <p className="insight-empty">还没有投递记录。</p>
        : <div className="application-grid">{apps.map((app) => (
          <article key={app.id} className="application-card">
            <div className="application-head"><strong>{app.company}</strong><span>{app.role_title}</span></div>
            <label>阶段
              <select value={app.stage} disabled={busy}
                onChange={(e) => void advance(app, e.target.value as ApplicationStage)}>
                {STAGES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <small>已记录 {app.history.length} 次阶段变更 · 最近 {app.history.at(-1)?.at ?? "—"}</small>
            {app.links.saved_job === "来源已删除" && <small>关联岗位已删除（历史快照保留）</small>}
            <button type="button" className="secondary" onClick={() => void remove(app)}>删除记录</button>
          </article>
        ))}</div>}
    </section>
  );
}

export function CareerTracking({ userId, busy, onNotice }: {
  userId: string; busy: boolean; onNotice: (text: string) => void;
}) {
  return (
    <div className="career-tracking">
      <GoalPanel userId={userId} busy={busy} onNotice={onNotice} />
      <ApplicationPanel userId={userId} busy={busy} onNotice={onNotice} />
    </div>
  );
}
