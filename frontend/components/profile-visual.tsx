"use client";

import { useState } from "react";
import { EvidenceReference } from "@/components/score-breakdown";
import type { Profile } from "@/lib/api";
import type { ProfileOverview } from "@/lib/profile-views";

const coverageParts = [
  { key: "supported", label: "证据支持" },
  { key: "weak", label: "引用较少或偏弱" },
  { key: "missing", label: "待补原文" },
] as const;

export function ProfileVisuals({ profile, overview }: {
  profile: Profile; overview: ProfileOverview | null;
}) {
  const [skillId, setSkillId] = useState("");
  const skills = profile.items.filter((item) => item.category === "skill");
  const selected = skills.find((item) => item.id === skillId) ?? skills[0];
  const coverage = overview?.coverage;
  const total = coverage ? coverage.supported + coverage.weak + coverage.missing : 0;

  return (
    <section className="viz-panel" aria-label="职业画像可视化">
      <div className="viz-head">
        <h3>哪些能力有证据</h3>
        <p>先看有多少画像条目能回到资料，再挑一项技能核对原文。</p>
      </div>
      <div className="viz-columns">
        <div className="viz-block">
          <h4>画像条目的证据覆盖</h4>
          {coverage && total > 0 ? <>
            <strong className="viz-coverage-number">{coverage.supported + coverage.weak} <small>/ {total} 项有引用</small></strong>
            <div className="viz-coverage-track" aria-hidden="true">
              {coverageParts.map(({ key }) => <span key={key} data-coverage={key}
                style={{ width: `${coverage[key] / total * 100}%` }} />)}
            </div>
            <ul className="viz-coverage-legend">
              {coverageParts.map(({ key, label }) => <li key={key}><i aria-hidden="true" data-coverage={key} />
                <span>{label}</span><b>{coverage[key]} 项</b></li>)}
            </ul>
          </> : <p className="insight-note">{overview ? "生成画像后，这里会显示覆盖度。" : "尚未读取证据覆盖数据。"}</p>}
        </div>
        <div className="viz-block">
          <h4>点开技能，回查来源</h4>
          {selected ? <>
            <label className="viz-skill-select">选择技能
              <select value={selected.id} onChange={(event) => setSkillId(event.target.value)}>
                {skills.map((item) => <option key={item.id} value={item.id}>
                  {item.name} · {item.evidence_ids.length} 条引用
                </option>)}
              </select>
            </label>
            <div className="viz-skill-detail" key={selected.id}>
              <p><strong>{selected.name}</strong> · 等级 {selected.level}/5 · {selected.evidence_ids.length} 条引用</p>
              {selected.evidence_ids.length ? [...new Set(selected.evidence_ids)].map((id, index) =>
                <EvidenceReference key={id} id={id} label={`查看原文 ${index + 1}`} />)
                : <p className="insight-note">可补充一条能说明使用过程的项目经历或文档。</p>}
            </div>
          </> : <p className="insight-note">目前还没有技能条目。</p>}
        </div>
      </div>
    </section>
  );
}
