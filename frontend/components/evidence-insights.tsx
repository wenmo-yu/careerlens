"use client";

import type { EvidenceItem, JobAnalysis, Profile } from "@/lib/api";

const SOURCE_LABEL: Record<string, string> = {
  self_statement: "个人自述", resume: "简历", document: "文档/工作记录", public_link: "公开链接",
  github: "GitHub", bilibili_export: "B站导出", weibo_export: "微博导出",
  browser_capture: "浏览器采集", assessment: "性格测评", media: "媒体解析",
};
const SOURCE_TONE: Record<string, string> = {
  self_statement: "s1", resume: "s2", document: "s3", public_link: "s4",
  github: "s5", bilibili_export: "s6", weibo_export: "s7", browser_capture: "s8",
  assessment: "s9", media: "s10",
};

/** 从证据与画像里算出“数据到结论”的可视化，不额外调用接口。 */
export function EvidenceInsights({ evidence, profile, analysis }: {
  evidence: EvidenceItem[]; profile: Profile | null; analysis: JobAnalysis | null;
}) {
  if (!evidence.length) return null;

  const bySource = new Map<string, number>();
  for (const item of evidence) bySource.set(item.source_type, (bySource.get(item.source_type) ?? 0) + 1);
  const sources = [...bySource.entries()].sort((a, b) => b[1] - a[1]);
  const maxSource = Math.max(1, ...sources.map(([, count]) => count));

  const claim = new Map<string, number>();
  for (const item of evidence) {
    const strength = String(item.source_metadata?.claim_strength ?? "other");
    claim.set(strength, (claim.get(strength) ?? 0) + 1);
  }
  const claimLabel: Record<string, string> = {
    project_evidence: "项目事实", self_report: "自报内容", confirmed: "用户确认",
    preference_signal: "兴趣线索", other: "其他",
  };

  const strong = analysis?.matches.filter((item) => item.status === "strong").length ?? 0;
  const partial = analysis?.matches.filter((item) => item.status === "partial").length ?? 0;
  const gaps = analysis?.matches.filter((item) => item.status === "gap" || item.status === "unknown").length ?? 0;
  const totalMatch = Math.max(1, strong + partial + gaps);

  return (
    <section className="evidence-insights" aria-label="数据来源与分析洞察">
      <div className="ei-head">
        <span>EVIDENCE → INSIGHT / 数据到结论</span>
        <h3>{evidence.length} 条数据，是怎么变成判断的</h3>
        <p>系统只把可回查的证据写入事实画像；兴趣线索与自报内容会单独标注，不冒充能力事实。</p>
      </div>

      <div className="ei-grid">
        <div className="ei-block">
          <h4>数据来源分布</h4>
          <div className="ei-source-list">
            {sources.map(([type, count], index) => (
              <div key={type} className="ei-source-row" style={{ animationDelay: `${index * 40}ms` }}>
                <span>{SOURCE_LABEL[type] ?? type}</span>
                <div className="ei-source-bar"><i className={SOURCE_TONE[type] ?? "s0"}
                  style={{ width: `${(count / maxSource) * 100}%` }} /></div>
                <b>{count}</b>
              </div>
            ))}
          </div>
        </div>

        <div className="ei-block">
          <h4>证据性质 · 不是所有信息都算事实</h4>
          <div className="ei-claim-row">
            {[...claim.entries()].map(([key, count]) => (
              <div key={key} className="ei-claim-chip">
                <b>{count}</b><span>{claimLabel[key] ?? key}</span>
              </div>
            ))}
          </div>
          <p className="ei-note">发布/贡献按用户自报处理；点赞、收藏与关注只作兴趣线索，不写入技能事实。</p>
        </div>

        <div className="ei-block ei-chain">
          <h4>画像 → 岗位 → 结论</h4>
          <div className="ei-chain-flow">
            <div><b>{profile?.count ?? 0}</b><span>画像条目</span></div>
            <i>→</i>
            <div><b>{analysis?.matches.length ?? 0}</b><span>岗位要求</span></div>
            <i>→</i>
            <div><b>{analysis?.skill_match_score ?? "—"}{analysis ? "%" : ""}</b><span>匹配分</span></div>
          </div>
          <div className="ei-match-segments" role="img" aria-label={`强证据 ${strong}，部分支持 ${partial}，缺口或待核实 ${gaps}`}>
            <span className="seg-strong" style={{ width: `${(strong / totalMatch) * 100}%` }} />
            <span className="seg-partial" style={{ width: `${(partial / totalMatch) * 100}%` }} />
            <span className="seg-gap" style={{ width: `${(gaps / totalMatch) * 100}%` }} />
          </div>
          <div className="ei-match-legend">
            <span><i className="seg-strong" />强证据 {strong}</span>
            <span><i className="seg-partial" />部分支持 {partial}</span>
            <span><i className="seg-gap" />缺口/待核实 {gaps}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
