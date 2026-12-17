"use client";

import {
  describeApiError, getEvidence, listReviewDecisions, recordReviewDecision,
  withdrawReviewDecision, type CareerReport,
  type EvidenceItem, type JobAnalysis, type Match, type RequirementReview,
  type ReviewDecision,
} from "@/lib/api";
import { buildScoreBreakdown } from "@/lib/profile-views";
import { useEffect, useState } from "react";

export function matchStatus(match: Match) {
  if (match.unresolved_group) return "条件尚未完整解析";
  if (match.status === "strong") return "有证据支持";
  if (match.status === "partial") return "部分支持";
  if (match.assessment_source === "user_confirmed") return "确认缺口";
  return "待核实";
}

export function EvidenceReference({ id, label, onOpened }: { id: string; label: string; onOpened?: (id: string) => void }) {
  const [source, setSource] = useState<EvidenceItem | null>(null);
  const [error, setError] = useState(false);
  return <details onToggle={(event) => {
    if (!event.currentTarget.open || source) return;
    setError(false);
    const details = event.currentTarget;
    void getEvidence(id).then((item) => {
      setSource(item);
      if (details.isConnected && details.open) onOpened?.(item.id);
    }, () => setError(true));
  }}>
    <summary>{label}</summary>
    {error ? <p role="alert">证据已删除或当前工作区无法读取。</p>
      : source ? <blockquote><strong>{source.source_name}</strong><p>{source.content}</p></blockquote>
      : <small>正在读取证据…</small>}
  </details>;
}

const baselineLabel: Record<Match["status"], string> = {
  strong: "有证据支持",
  partial: "部分支持",
  unknown: "待核实",
  gap: "确认缺口",
};

const reviewStatusLabel: Record<RequirementReview["review_status"], string> = {
  not_checked: "未检查",
  candidates_found: "有原文线索",
  no_candidate: "未找到线索",
  degraded: "检索未完成",
  conflicting: "存在反证待确认",
};

function RequirementReviews({ reviews, diagnostics, analysisId, userId, focusedRequirementId, onNavigate }: {
  reviews: RequirementReview[];
  diagnostics?: JobAnalysis["report"]["review_diagnostics"];
  analysisId?: string;
  userId?: string;
  focusedRequirementId?: string | null;
  onNavigate?: (pane: "profile") => void;
}) {
  const [decisions, setDecisions] = useState<ReviewDecision[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!focusedRequirementId) return;
    document.getElementById(`requirement-${focusedRequirementId}`)?.scrollIntoView({ block: "center" });
  }, [focusedRequirementId]);
  useEffect(() => {
    if (!analysisId || !userId) return;
    let active = true;
    const controller = new AbortController();
    void listReviewDecisions(analysisId, userId, controller.signal).then(
      (data) => { if (active) setDecisions(data.items); },
      () => { if (active) setDecisions([]); },
    );
    return () => { active = false; controller.abort(); };
  }, [analysisId, userId]);

  async function decide(requirementId: string, evidenceId: string,
    decision: ReviewDecision["decision"]) {
    if (!analysisId || !userId || busy) return;
    setBusy(true); setMessage("");
    try {
      const current = decisions.find((row) => row.requirement_id === requirementId
        && row.evidence_id === evidenceId);
      const saved = await recordReviewDecision(analysisId, {
        user_id: userId, requirement_id: requirementId, evidence_id: evidenceId,
        decision, expected_revision: current?.revision ?? 0,
      });
      setDecisions((rows) => [saved, ...rows.filter((row) => row.id !== saved.id)]);
      setMessage("已记录为待核对草稿，画像未改变。");
    } catch (error) {
      setMessage(describeApiError(error, "记录失败，请重试。"));
    } finally {
      setBusy(false);
    }
  }

  async function withdraw(row: ReviewDecision) {
    if (!userId || busy) return;
    setBusy(true); setMessage("");
    try {
      const saved = await withdrawReviewDecision(row.id, {
        user_id: userId, expected_revision: row.revision,
      });
      setDecisions((rows) => rows.map((item) => item.id === saved.id ? saved : item));
      setMessage("已撤回该核实决定，画像未改变。");
    } catch (error) {
      setMessage(describeApiError(error, "撤回失败，请重试。"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="insight-note">
      <p>原文里可能提到、但画像尚未支持的要求</p>
      {!reviews.length && <small>本轮没有待展示的候选；诊断状态见下方。</small>}
      <ul>{reviews.map((review, index) => <li
        id={`requirement-${review.requirement_id ?? index}`}
        data-focused={review.requirement_id === focusedRequirementId ? "true" : undefined}
        key={`${review.requirement_id ?? review.requirement_name}-${index}`}>
        <strong>{review.requirement_name ?? "未命名要求"}</strong>
        {" · "}{review.priority === "preferred" ? "加分" : "必需"}
        {" · "}{reviewStatusLabel[review.review_status]}
        {" · "}仍按「{baselineLabel[review.baseline_status] ?? "待核实"}」计分
        {review.candidates.length > 0 && <ul>{review.candidates.map((candidate) => <li key={candidate.evidence_id}>
          <EvidenceReference
            key={`${candidate.evidence_id}-${review.requirement_id ?? review.requirement_name ?? "candidate"}`}
            id={candidate.evidence_id}
            label={`${candidate.source_name || candidate.evidence_id}：${
              candidate.quote ? candidate.quote
                : candidate.reference_check === "normalized_match"
                  ? "空白归一化匹配，非逐字引文" : "未截取到直接引文"
            }`}
          />
          {analysisId && userId && <>
            <button type="button" disabled={busy} onClick={() => void decide(
              String(review.requirement_id ?? review.requirement_name),
              candidate.evidence_id, "maybe_support",
            )}>可能支持</button>
            <button type="button" disabled={busy} onClick={() => void decide(
              String(review.requirement_id ?? review.requirement_name),
              candidate.evidence_id, "irrelevant",
            )}>无关</button>
            <button type="button" disabled={busy} onClick={() => void decide(
              String(review.requirement_id ?? review.requirement_name),
              candidate.evidence_id, "contradiction",
            )}>反证</button>
            <button type="button" disabled={busy} onClick={() => void decide(
              String(review.requirement_id ?? review.requirement_name),
              candidate.evidence_id, "uncertain",
            )}>暂不确定</button>
            {decisions.filter((row) => row.requirement_id === String(review.requirement_id ?? review.requirement_name)
              && row.evidence_id === candidate.evidence_id).map((row) => <small key={row.id}>
              · {row.status === "withdrawn" ? "已撤回" : "待核对"}：
              {row.decision === "maybe_support" ? "可能支持" : row.decision === "irrelevant" ? "无关"
                : row.decision === "contradiction" ? "反证" : "暂不确定"} · v{row.revision}
              {row.status === "draft" && <button type="button" disabled={busy}
                onClick={() => void withdraw(row)}>撤回</button>}
              {row.status === "draft" && row.decision === "maybe_support" && onNavigate
                && <button type="button" onClick={() => onNavigate("profile")}>去核对画像</button>}
            </small>)}
          </>}
        </li>)}</ul>}
      </li>)}</ul>
      <small>线索只说明原文提到过，不等于能力已证实，也不参与评分与学习计划；删除对应资料后这些线索会一并清除。</small>
      {diagnostics && <small>
        本轮检查 {diagnostics.requirements_checked ?? 0}/{diagnostics.requirements_pending ?? 0} 项
        {diagnostics.partial_coverage ? " · 局部覆盖，未检查项仍可补充" : ""}。
      </small>}
      {diagnostics?.status === "not_checked" && <small>检索未启用或预算耗尽，未凭空生成候选。</small>}
      {diagnostics?.unchecked && diagnostics.unchecked.length > 0 && <small>
        本轮未检查 {diagnostics.requirements_unchecked ?? diagnostics.unchecked.length} 项：
        {diagnostics.unchecked.slice(0, 3).map((row) => row.requirement_name ?? row.requirement_id).join("、")}。
      </small>}
      {message && <small role="status">{message}</small>}
    </div>
  );
}

export function ScoreBreakdown({ analysis, focusedRequirementId, onNavigate }: {
  analysis: JobAnalysis | null; focusedRequirementId?: string | null;
  onNavigate?: (pane: "profile") => void;
}) {
  const data = buildScoreBreakdown(analysis);
  if (!analysis) return <p className="insight-empty">{data.note}</p>;
  const coverage = analysis.report.match_coverage;
  return (
    <div className="score-breakdown">
      <div className="score-breakdown-head">
        <span>岗位要求组与证据覆盖</span>
      </div>
      <div className="score-breakdown-grid">
        <div><span>必需 / 加分</span><b>{data.required} / {data.preferred}</b></div>
        <div><span>可计分技能组</span><b>{data.scorable} / {data.total}</b></div>
        <div><span>有证据的要求组</span><b>{coverage
          ? `${coverage.assessed_groups} / ${coverage.total_skill_groups}` : `${data.strong + data.partial} / ${data.scorable}`}</b></div>
      </div>
      <div className="score-status-bars" aria-label="技能组状态分布">
        <div className="score-status-row"><span>充分支持</span>
          <i className="bar"><i style={{ width: `${data.strongShare}%` }} /></i><b>{data.strong} 组 · {data.strongShare}%</b></div>
        <div className="score-status-row"><span>部分支持</span>
          <i className="bar"><i style={{ width: `${data.partialShare}%` }} /></i><b>{data.partial} 组 · {data.partialShare}%</b></div>
        <div className="score-status-row"><span>待核实</span>
          <i className="bar"><i style={{ width: `${data.unknownShare}%` }} /></i><b>{data.unknown} 组 · {data.unknownShare}%</b></div>
        <div className="score-status-row"><span>确认缺口</span>
          <i className="bar"><i style={{ width: `${data.gapShare}%` }} /></i><b>{data.gap} 组 · {data.gapShare}%</b></div>
        <p className="score-evidenced-note">至少部分有证据：{data.evidencedShare}%（{data.strong + data.partial} / {data.scorable} 组）{data.unscorable > 0 && ` · 另有 ${data.unscorable} 项不可计分要求未纳入占比`}</p>
      </div>
      {!!coverage?.qualification_checks.length && <div className="insight-note">
        <p>招聘资格</p>
        <ul>{coverage.qualification_checks.map((item) => <li key={item.requirement_id}>
          {item.name} · {item.priority === "preferred" ? "加分" : "必需"} · {
            item.status === "met" ? "自陈符合" : item.status === "not_met" ? "自陈暂不符合" : "待核对"
          }
        </li>)}</ul>
      </div>}
      <RequirementReviews
        reviews={analysis.report.requirement_reviews ?? []}
        diagnostics={analysis.report.review_diagnostics}
        analysisId={analysis.id} userId={analysis.user_id}
        focusedRequirementId={focusedRequirementId} onNavigate={onNavigate}
      />
      {analysis.report.unresolved_required && <p className="insight-note">有必需条件需对照原文核实。</p>}
      <p className="insight-note">{data.note}</p>
    </div>
  );
}

export function ReportOverview({ content, busy, onSave }: {
  content: CareerReport["content"]; busy: boolean; onSave: (actions: string[], note: string) => void;
}) {
  const [source, setSource] = useState<EvidenceItem | null>(null);
  const [sourceError, setSourceError] = useState("");
  const [actions, setActions] = useState(content.action_plan.join("\n"));
  const [note, setNote] = useState(content.user_note ?? "");
  async function openSource(id: string) {
    setSourceError("");
    setSource(null);
    try {
      setSource(await getEvidence(id));
    } catch {
      setSourceError("无法打开证据。请检查访问权限或该资料是否已删除。");
    }
  }
  return (
    <div className="report-overview">
      <details open><summary>下一步行动</summary><div className="report-overview-body">
        <p>{content.career_direction.recommendation}</p>
        <ol>{content.action_plan.map((item, index) => <li key={index}>{item}</li>)}</ol>
        {content.user_note && <p>{content.user_note}</p>}
      </div></details>
      <details><summary>编辑行动建议与备注</summary><form className="report-overview-body input-panel"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(actions.split("\n").map((item) => item.trim()).filter(Boolean), note);
        }}>
        <label>行动建议（每行一项，最多 12 项）<textarea value={actions} rows={4}
          onChange={(event) => setActions(event.target.value)} /></label>
        <label>本人备注<textarea value={note} rows={2} maxLength={2000}
          onChange={(event) => setNote(event.target.value)} /></label>
        <button disabled={busy}>保存为报告新版本</button>
      </form></details>
      {!!content.self_exploration?.length && <details><summary>本人选择的自我探索记录</summary>
        <ul className="report-overview-body">{content.self_exploration.map((item, index) =>
          <li key={index}>{item.instrument} · {item.version} · {JSON.stringify(item.scores)}</li>)}</ul>
      </details>}
      <details><summary>核心能力</summary><ul className="report-overview-body">
        {content.core_capabilities.map((item) => <li key={item.category + item.name}>
          <strong>{item.name}</strong> · L{item.level} · {item.evidence_ids.length} 条证据
        </li>)}
      </ul></details>
      <details><summary>岗位要求与能力核实</summary><ul className="report-overview-body">
        {content.job_matching.map((item, index) => <li key={item.id ?? index}>
          <strong>{item.name}</strong> · {matchStatus(item)} · {item.evidence_ids.length} 条证据
          {item.raw_quote && <div><q>{item.raw_quote}</q></div>}
        </li>)}
      </ul></details>
      <details><summary>学习与练习</summary><ol className="report-overview-body">
        {content.learning_path.map((step) => <li key={step.stage}>
          <strong>{step.skill} · {step.weeks} 周</strong><p>{step.goal}</p>
          <small>{step.deliverables.join("，")}</small>
        </li>)}
      </ol></details>
      <details><summary>证据原文</summary><div className="report-overview-body">
        <ul>{content.evidence_catalog.map((item) => <li key={item.id}>
          <button type="button" className="linklike" onClick={() => void openSource(item.id)}>
            {item.source_name || "打开证据"}
          </button>
        </li>)}</ul>
        {sourceError && <p role="alert">{sourceError}</p>}
        {source && <blockquote><strong>{source.source_name}</strong><p>{source.content}</p></blockquote>}
      </div></details>
    </div>
  );
}
