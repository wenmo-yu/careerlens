"use client";

import { useState } from "react";
import { decideProfileUpdate, proposeProfileUpdate, type AssessmentResult, type ProfileProposal } from "@/lib/api";

/**
 * 测评结果 → 画像的闭环：先生成草案，用户确认后才写入画像。
 * 兴趣/性格信息只作为画像的 interest 维度，不参与技能匹配分。
 */
export function AssessmentToProfile({ userId, results, onApplied, onNotice }: {
  userId: string;
  results: AssessmentResult[];
  onApplied?: () => void;
  onNotice: (text: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [proposal, setProposal] = useState<ProfileProposal | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");
  const choices = results.filter((row) => row.result.scoring_type === "interest" && typeof row.result.code_label === "string");
  const selected = choices.find((row) => row.id === selectedId);
  const allowed = !!proposal?.changes.length && proposal.changes.every(
    (change) => change.action === "upsert" && ["interest", "preference"].includes(change.category),
  );

  async function propose() {
    if (!selected || busy) return;
    const message = `根据我在 ${selected.taken_at.slice(0, 10)} 完成的兴趣测评（${selected.result.code_label}），记录一条自陈兴趣偏好。`;
    setBusy(true);
    setError("");
    try {
      const result = await proposeProfileUpdate(userId, message);
      setProposal(result);
      onNotice("已生成画像更新草案，确认前不会写入画像。");
    } catch (error) {
      setError(error instanceof Error ? error.message : "生成草案失败");
    } finally {
      setBusy(false);
    }
  }

  async function decide(approve: boolean) {
    if (!proposal || busy || (approve && !allowed)) return;
    setBusy(true);
    setError("");
    try {
      const result = await decideProfileUpdate(proposal.id, approve);
      setProposal(result);
      if (approve) {
        onNotice("已记录你确认的兴趣或偏好，可回到画像查看。");
        onApplied?.();
      } else {
        onNotice("已拒绝：画像保持不变。");
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "处理失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="assess-to-profile" aria-label="测评结论并入画像">
      <div className="atp-head">
        <h3>从兴趣测评补充画像</h3>
        <p>选择一份已完成的兴趣测评。确认草案后，结果会保存为自陈兴趣或偏好，用于回看职业方向。</p>
      </div>
      {choices.length === 0 ? <p className="insight-note">完成兴趣测评后，可在这里选择记录。</p> : <>
        <label className="atp-input">测评记录
          <select value={selectedId} disabled={busy} onChange={(event) => {
            setSelectedId(event.target.value);
            setProposal(null);
            setError("");
          }}>
            <option value="">选择一份已完成的记录</option>
            {choices.map((row) => <option key={row.id} value={row.id}>
              {row.taken_at.slice(0, 10)} · {String(row.result.code_label)}
            </option>)}
          </select>
        </label>
        <div className="atp-actions">
        <button type="button" disabled={busy || !selected || proposal?.status === "pending"} onClick={() => void propose()}>
          {busy && !proposal ? "生成中…" : "生成画像更新草案"}
        </button>
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
      {selected && proposal && <div className={`atp-proposal ${proposal.status}`}>
        <b>{proposal.status === "pending" ? "等待你确认" : proposal.status === "approved" ? "已写入画像" : "已拒绝"}</b>
        <p>{proposal.message}</p>
        <ul>{proposal.changes.map((change, index) => (
          <li key={index}>{change.category === "interest" ? "兴趣" : change.category === "preference" ? "偏好" : change.category} · {change.name}</li>
        ))}</ul>
        {proposal.status === "pending" && <div className="atp-actions">
          {!allowed && <p role="status">这份草案含有其他画像变更，请拒绝后重试。</p>}
          <button type="button" disabled={busy || !allowed} onClick={() => void decide(true)}>确认写入画像</button>
          <button type="button" className="secondary" disabled={busy} onClick={() => void decide(false)}>拒绝</button>
        </div>}
        {proposal.status === "approved" && <div className="atp-result">
          <span>WRITTEN TO PROFILE / 本次写入</span>
          <h4>画像里多了这些自陈维度</h4>
          <div className="atp-result-grid">
            {proposal.changes.map((change, index) => <article key={index}>
              <b>{change.name}</b>
              <small>{change.category === "interest" ? "兴趣维度" : change.category === "preference" ? "偏好维度" : change.category}</small>
              <p>来源：{String(selected?.result.code_label ?? "兴趣测评")} · {selected?.taken_at.slice(0, 10) ?? ""}</p>
              <span>只作方向与回看，不参与技能匹配分</span>
            </article>)}
          </div>
        </div>}
      </div>}
    </section>
  );
}
