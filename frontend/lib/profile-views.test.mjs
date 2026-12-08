import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCapabilityCards, buildCategoryRadar, buildEvidenceTimeline,
  buildScoreBreakdown, buildSkillMatrix,
} from "./profile-views.ts";

const profile = {
  user_id: "u1",
  count: 3,
  items: [
    { id: "p1", category: "skill", name: "Python", level: 4, confidence: 0.9, evidence_ids: ["e1", "e2"], details: {} },
    { id: "p2", category: "skill", name: "FastAPI", level: 2, confidence: 0.6, evidence_ids: ["e1"], details: {} },
    { id: "p3", category: "target_role", name: "Agent 开发", level: 3, confidence: 0.8, evidence_ids: [], details: { source: "confirmed_user_update" } },
  ],
};

const evidence = [
  { id: "e1", source_name: "cv.pdf", source_type: "resume", content: "熟悉 Python", created_at: "2026-11-20T10:00:00Z", source_metadata: { page: 2 } },
  { id: "e2", source_name: "capture.json", source_type: "bilibili_browser", content: "收藏了教程", created_at: "2026-11-21T10:00:00Z", source_metadata: { claim_strength: "preference_signal" } },
];

describe("profile views", () => {
  it("skill matrix keeps only skills and marks weak/supported", () => {
    const rows = buildSkillMatrix(profile);
    assert.deepEqual(rows.map((r) => r.name), ["Python", "FastAPI"]);
    assert.equal(rows[0].status, "supported");
    assert.equal(rows[1].status, "weak");
  });

  it("capability cards carry action, environment, evidence and status", () => {
    const cards = buildCapabilityCards(profile, evidence);
    assert.equal(cards[0].action, "Python");
    assert.equal(cards[0].environment, "未提供（请结合原文核对）");
    assert.equal(cards[2].status, "已确认");
  });

  it("timeline newest first and labels preference signals", () => {
    const rows = buildEvidenceTimeline(evidence);
    assert.equal(rows[0].id, "e2");
    assert.equal(rows[0].claimStrength, "preference_signal");
  });

  it("category radar counts every category", () => {
    assert.deepEqual(buildCategoryRadar(profile), [
      { category: "skill", count: 2 }, { category: "target_role", count: 1 },
    ]);
  });

  it("score breakdown splits required/preferred and statuses", () => {
    const analysis = {
      matches: [
        { name: "Python", priority: "required", status: "strong", evidence_ids: ["e1"] },
        { name: "K8s", priority: "required", status: "gap", evidence_ids: [] },
        { name: "Docker", priority: "preferred", status: "partial", evidence_ids: ["e2"] },
      ],
    };
    const data = buildScoreBreakdown(analysis);
    assert.deepEqual([data.required, data.preferred, data.strong, data.partial, data.gap], [2, 1, 1, 1, 1]);
    assert.match(data.note, /不是录用概率/);
  });

  // Regression: shares must use one denominator. Previously the numerator
  // counted all groups (including unscorable) while the denominator counted
  // only scorable ones, so the four status shares could exceed 100%.
  const sharesNeverExceed = (data) => {
    const sum = data.strongShare + data.partialShare + data.unknownShare + data.gapShare;
    assert.ok(sum <= 100 + 2, `status shares sum to ${sum}% (>102 with rounding)`);
    assert.ok(data.evidencedShare <= 100);
  };

  it("shares ignore unscorable groups (no >100% status total)", () => {
    const analysis = {
      matches: [
        { name: "A", priority: "required", status: "strong" },
        { name: "B", priority: "required", status: "gap" },
        { name: "C", priority: "required", status: "unknown", unresolved_group: true },
      ],
      report: {
        group_results: [
          { id: "a", priority: "required", status: "strong", scorable: true },
          { id: "b", priority: "required", status: "gap", scorable: true },
          { id: "c", priority: "required", status: "unknown", scorable: false },
        ],
      },
    };
    const data = buildScoreBreakdown(analysis);
    assert.equal(data.total, 3);
    assert.equal(data.scorable, 2);
    assert.equal(data.unscorable, 1);
    assert.deepEqual([data.strongShare, data.gapShare, data.unknownShare], [50, 50, 0]);
    sharesNeverExceed(data);
    assert.match(data.note, /另有 1 项不可计分/);
  });

  it("all groups unscorable yields zero shares, not NaN or div-by-zero", () => {
    const analysis = {
      report: {
        group_results: [
          { id: "a", priority: "required", status: "unknown", scorable: false },
          { id: "b", priority: "required", status: "unknown", scorable: false },
        ],
      },
    };
    const data = buildScoreBreakdown(analysis);
    assert.equal(data.scorable, 0);
    assert.equal(data.unscorable, 2);
    assert.equal(data.strongShare, 0);
    assert.equal(data.gapShare, 0);
    assert.ok(Number.isFinite(data.evidencedShare));
    sharesNeverExceed(data);
  });

  it("qualification-only analysis without skill groups stays at zero", () => {
    const analysis = { report: { group_results: [] } };
    const data = buildScoreBreakdown(analysis);
    assert.equal(data.scorable, 0);
    assert.equal(data.total, 0);
    assert.equal(data.unscorable, 0);
    sharesNeverExceed(data);
  });

  it("legacy resumed analysis without report falls back to matches", () => {
    const analysis = {
      matches: [
        { name: "Python", priority: "required", status: "strong" },
        { name: "K8s", priority: "required", status: "gap" },
      ],
    };
    const data = buildScoreBreakdown(analysis);
    assert.equal(data.scorable, 2);
    assert.equal(data.unscorable, 0);
    assert.deepEqual([data.strongShare, data.gapShare], [50, 50]);
    sharesNeverExceed(data);
  });

  it("four states with rounding never produce an impossible total", () => {
    const analysis = {
      report: {
        group_results: Array.from({ length: 3 }, (_, i) => ({
          id: `g${i}`, priority: "required",
          status: ["strong", "partial", "unknown"][i], scorable: true,
        })),
      },
    };
    const data = buildScoreBreakdown(analysis);
    // 1/3 each -> 33% + 33% + 0% = 66%; evidenced = 67%. No state exceeds 100.
    assert.deepEqual([data.strongShare, data.partialShare, data.unknownShare], [33, 33, 33]);
    assert.equal(data.evidencedShare, 67);
    sharesNeverExceed(data);
  });
});
