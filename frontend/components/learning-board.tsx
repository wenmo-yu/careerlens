"use client";

import { EvidenceReference } from "@/components/score-breakdown";
import { useState } from "react";
import { getLearningPlan, listJobAnalyses, type Course, type EvidenceItem, type JobHistoryEntry,
  type LearningPlan, type LearningPlanStep, type LearningProgressEntry, type ProgressChanges, type RoleSuggestion } from "@/lib/api";

const STATUS_OPTIONS = ["待开始", "进行中", "待提交作品", "已核对", "暂停"];

export function RoleSuggestions({ rows }: { rows: RoleSuggestion[] }) {
  if (!rows.length) return <p className="insight-empty">先导入证据并生成画像，再查看职业方向建议。</p>;
  return (
    <div className="role-grid">
      {rows.map((row) => (
        <article key={row.role_id}>
          <span>{row.family}</span>
          <h4>{row.name}</h4>
          <div className="role-coverage"><div className="bar"><i style={{ width: `${row.coverage * 100}%` }} /></div><b>{Math.round(row.coverage * 100)}%</b></div>
          <p>{row.reason}</p>
          <small>匹配必需：{row.matched_required.join("、") || "暂无"}</small>
          <small>缺口：{row.gaps.join("、") || "无"}</small>
          <small>可回查证据 {row.evidence_ids.length} 条 · {row.source_note}</small>
        </article>
      ))}
    </div>
  );
}

export function CourseCatalog({ courses, skill }: { courses: Course[]; skill?: string }) {
  const rows = skill ? courses.filter((row) => row.skill.toLowerCase() === skill.toLowerCase()) : courses;
  if (!rows.length) return <p className="insight-empty">当前技能在目录里没有对应资源。</p>;
  return (
    <div className="course-catalog">
      <div className="catalog-head">
        <h4>本地课程目录</h4>
        <p>按技能关联的公开学习资源，标注许可、成本与核对日期；链接指向原始站点。</p>
      </div>
      <div className="course-grid">
      {rows.map((row) => (
        <article key={row.course_id}>
          <div><span>{row.level} · {row.format}</span><b>{row.estimated_hours}h</b></div>
          <h4><a href={row.url} target="_blank" rel="noreferrer">{row.title}</a></h4>
          <small>{row.provider} · {row.language} · {row.license} · {row.cost}</small>
          <p>{row.verification}</p>
          <small>先修：{row.prerequisites.join("、") || "无"} · 核对于 {row.last_checked_at}</small>
        </article>
      ))}
      </div>
    </div>
  );
}

function ProgressEditor({ value, stepEstimate, evidenceChoices, busy, onSave }: {
  value?: LearningProgressEntry;
  stepEstimate?: number;
  evidenceChoices: EvidenceItem[];
  busy: boolean;
  onSave: (changes: ProgressChanges, revision: number) => void;
}) {
  const [status, setStatus] = useState(value?.status ?? "待开始");
  const [estimate, setEstimate] = useState<number | "">(
    value?.estimated_hours_override ?? "",
  );
  const [hours, setHours] = useState(value?.actual_hours ?? 0);
  const [note, setNote] = useState(value?.note ?? "");
  const [evidence, setEvidence] = useState(value?.evidence_ids.join("、") ?? "");
  return (
    <form className="learning-actions" onSubmit={(event) => {
      event.preventDefault();
      const ids = evidence.split(/[、，,\s]+/).filter(Boolean);
      const changes: ProgressChanges = {};
      if (status !== (value?.status ?? "待开始")) changes.status = status;
      const override = estimate === "" ? null : Number(estimate);
      if (override !== (value?.estimated_hours_override ?? null)) {
        changes.estimated_hours_override = override;
      }
      if (hours !== (value?.actual_hours ?? 0)) changes.actual_hours = hours;
      if (note !== (value?.note ?? "")) changes.note = note;
      if (JSON.stringify(ids) !== JSON.stringify(value?.evidence_ids ?? [])) changes.evidence_ids = ids;
      if (Object.keys(changes).length) onSave(changes, value?.revision ?? 0);
    }}>
      <label>进度状态<select value={status} disabled={busy} onChange={(event) => setStatus(event.target.value)}>
        {STATUS_OPTIONS.map((option) => <option key={option}>{option}</option>)}
      </select></label>
      <label>预计工时（留空用计划值）<input type="number" min="1" max="1000" value={estimate}
        placeholder={String(stepEstimate ?? "")} disabled={busy}
        onChange={(event) => setEstimate(event.target.value === "" ? "" : Number(event.target.value))} />
        <small>调整工时仅保存为下一次重排的输入。当前周数和开始周以已生效排期为准。</small></label>
      <label>实际学习小时<input type="number" min="0" max="10000" value={hours}
        disabled={busy} onChange={(event) => setHours(Number(event.target.value))} /></label>
      <label>关联已有成果<select value="" disabled={busy || !evidenceChoices.length} onChange={(event) => {
        if (event.target.value) setEvidence((prior) =>
          [...new Set([...prior.split(/[、，,\s]+/).filter(Boolean), event.target.value])].join("、"));
      }}>
        <option value="">选择一条资料</option>
        {evidenceChoices.map((item) => <option key={item.id} value={item.id}>{item.source_name}</option>)}
      </select></label>
      <label>成果证据 ID<input value={evidence} disabled={busy} onChange={(event) => setEvidence(event.target.value)} /></label>
      <small>关联和核对成果会保存在学习记录里。能力更新需要再到档案核对与确认。</small>
      <label>备注<input value={note} maxLength={2000} disabled={busy} onChange={(event) => setNote(event.target.value)} /></label>
      <button className="secondary" disabled={busy}>保存学习进度</button>
    </form>
  );
}

export function LearningBoard({ steps, originalSteps = steps, items, busy, evidenceChoices, onAddEvidence, onProgress }: {
  steps: LearningPlanStep[];
  originalSteps?: LearningPlanStep[];
  items: LearningProgressEntry[] | null;
  evidenceChoices: EvidenceItem[];
  onAddEvidence: () => void;
  busy: boolean;
  onProgress: (step: LearningPlanStep, changes: ProgressChanges, revision: number) => void;
}) {
  if (!steps.length) return <p className="insight-empty">完成岗位分析后可生成按周排布的学习计划。</p>;
  return (
    <div className="learning-board">
      {steps.map((step) => {
        const value = items?.find((row) => row.skill === step.skill && row.stage === step.stage);
        const original = originalSteps.find((item) => item.stage === step.stage && item.skill === step.skill);
        const planned = value?.estimated_hours_override ?? original?.estimated_hours;
        return (
          <article key={`${step.stage}-${step.skill}`}>
            <div className="learning-week">
              <b>W{step.start_week ?? step.stage}</b>
              <span>{step.weeks ?? 1} 周 · {step.estimated_hours ?? "未记录"} 小时
                {planned !== step.estimated_hours && <small> · 待重排预计 {planned ?? "未记录"} 小时</small>}</span>
            </div>
            <div className="learning-body">
              <h4>{step.skill} <small>Level {step.current_level ?? 1} → {step.target_level ?? 2}</small></h4>
              <p>{step.goal}</p>
              {!!step.resources?.length && <ul>{step.resources.map((resource) => (
                <li key={resource.course_id}><a href={resource.url} target="_blank" rel="noreferrer">{resource.title}</a>（{resource.estimated_hours}h）</li>
              ))}</ul>}
              <small className="insight-note">验收：{step.verification || step.goal}</small>
              <small>产物：{step.deliverables.join("、") || "待定义"}</small>
              {value?.evidence_ids.map((id) => <EvidenceReference key={id} id={id}
                label={evidenceChoices.find((item) => item.id === id)?.source_name ?? "打开已关联成果"} />)}
              <button type="button" className="secondary" onClick={onAddEvidence}>导入新成果</button>
              {items === null ? <small>正在读取已保存的学习进度。</small> : <ProgressEditor
                key={value?.revision ?? 0} value={value} evidenceChoices={evidenceChoices} stepEstimate={original?.estimated_hours} busy={busy}
                onSave={(changes, revision) => onProgress(step, changes, revision)} />}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function taskSignature(step: LearningPlanStep) {
  const normalize = (value: string) => value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
  return JSON.stringify([
    normalize(step.skill), step.target_level ?? null,
    [...step.deliverables.map(normalize)].sort(), normalize(step.verification ?? ""),
    [...(step.resources ?? []).flatMap((resource) => resource.prerequisites.map(normalize))].sort(),
  ]);
}

export function LearningEvidenceCandidates({ userId, planId, steps, items, evidence, busy, onProgress }: {
  userId: string; planId: string; steps: LearningPlanStep[];
  items: LearningProgressEntry[]; evidence: EvidenceItem[]; busy: boolean;
  onProgress: (step: LearningPlanStep, changes: ProgressChanges, revision: number) => void;
}) {
  const [history, setHistory] = useState<{items: JobHistoryEntry[]; offset: number; more: boolean} | null>(null);
  const [oldPlan, setOldPlan] = useState<LearningPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function load(offset: number) {
    setLoading(true);
    setError("");
    try {
      const page = await listJobAnalyses(userId, "", offset);
      setHistory({ items: page.items.filter((row) => row.id !== planId), offset, more: page.has_more });
    } catch {
      setError("无法读取历史分析，请重试。");
    } finally {
      setLoading(false);
    }
  }
  async function inspect(id: string) {
    setOldPlan(null);
    setError("");
    if (!id) return;
    setLoading(true);
    try {
      const source = await getLearningPlan(id, userId);
      if (!source.original_schedule) throw new Error("历史排期尚不可读取");
      setOldPlan(source);
    } catch {
      setError("无法读取所选计划，可能已失效或不属于当前工作区。");
    } finally {
      setLoading(false);
    }
  }
  const candidates = !oldPlan ? [] : steps.flatMap((step) => {
    const oldStep = oldPlan.original_schedule.stages.find((row) => taskSignature(row) === taskSignature(step));
    if (!oldStep) return [];
    const source = oldPlan.items.find((row) => row.stage === oldStep.stage && row.skill === oldStep.skill);
    const current = items.find((row) => row.stage === step.stage && row.skill === step.skill);
    const choices = evidence.filter((row) => source?.evidence_ids.includes(row.id) && !current?.evidence_ids.includes(row.id));
    return choices.length ? [{ step, current, choices }] : [];
  });
  return <details className="workspace-source-panel" onToggle={(event) => {
    if (event.currentTarget.open && !history && !loading) void load(0);
  }}>
    <summary>从历史计划核对可引用的成果</summary>
    <p>对照目标等级、交付物和先修要求。确认后只关联一条已有证据，当前进度和实际工时保持原样。</p>
    {history && <label>选择历史分析<select key={history.offset} defaultValue="" disabled={loading}
      onChange={(event) => void inspect(event.target.value)}>
      <option value="">选择一份记录</option>
      {history.items.map((row) => <option key={row.id} value={row.id}>{row.title} · {row.created_at.slice(0, 10)}</option>)}
    </select></label>}
    {history && history.offset > 0 && <button type="button" className="secondary" disabled={loading}
      onClick={() => { setOldPlan(null); void load(history.offset - 15); }}>上一页历史</button>}
    {history?.more && <button type="button" className="secondary" disabled={loading}
      onClick={() => { setOldPlan(null); void load(history.offset + 15); }}>下一页历史</button>}
    {history && !history.items.length && <p>当前页没有可比较的历史分析。</p>}
    {loading && <p role="status">正在读取历史资料…</p>}
    {error && <p role="alert">{error} <button type="button" className="secondary" onClick={() => {
      setOldPlan(null); void load(history?.offset ?? 0);
    }}>重试读取历史</button></p>}
    {oldPlan && !candidates.length && <p>没有找到当前仍可读取、且与这份计划任务一致的新成果候选。</p>}
    {candidates.map(({step, current, choices}) => <article key={`${step.stage}:${step.skill}`}>
      <h4>{step.skill}</h4>
      {choices.map((item) => <div key={item.id}>
        <EvidenceReference id={item.id} label={item.source_name} />
        <button type="button" className="secondary" disabled={busy} onClick={() => {
          if (window.confirm(`将「${item.source_name}」关联到当前的 ${step.skill} 任务？`)) {
            onProgress(step, { evidence_ids: [...(current?.evidence_ids ?? []), item.id] }, current?.revision ?? 0);
          }
        }}>确认关联这条成果</button>
      </div>)}
    </article>)}
  </details>;
}
