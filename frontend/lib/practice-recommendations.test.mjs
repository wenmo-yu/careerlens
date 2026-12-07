import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { groupByRequirement, selectRecommendations } from "./practice-recommendations.ts";

describe("practice recommendations", () => {
  it("does not recommend a satisfied alternative group", () => {
    // Python 或 LangGraph: Python already strong, LangGraph still gap.
    // The group is satisfied, so no LangGraph/A5 course should be pushed.
    const matches = [
      { name: "Python", status: "strong", alternative_group: "py-or-lg" },
      { name: "LangGraph", status: "gap", alternative_group: "py-or-lg" },
    ];
    const groups = groupByRequirement(matches);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].status, "strong");
    assert.deepEqual(selectRecommendations(matches), []);
  });

  it("recommends a course only for a confirmed gap, with a specific link", () => {
    const recs = selectRecommendations([{ name: "RAG 检索", status: "gap" }]);
    assert.equal(recs.length, 1);
    assert.equal(recs[0].taskId, "A4");
    assert.equal(recs[0].kind, "learn");
    assert.match(recs[0].courseUrl, /tutorials\/10-/);
    assert.match(recs[0].taskUrl, /%E6%94%B9%E9%80%A0%E4%BB%BB%E5%8A%A1%E5%BA%93/);
  });

  it("treats unknown as evidence-first, not a learning task", () => {
    const recs = selectRecommendations([{ name: "RAG 检索", status: "unknown" }]);
    assert.equal(recs.length, 1);
    assert.equal(recs[0].kind, "evidence");
    assert.match(recs[0].reason, /先提供可引用的证据/);
    assert.equal(recs[0].taskId, "evidence");
  });

  it("partial still maps to a practice task", () => {
    const recs = selectRecommendations([{ name: "MCP", status: "partial" }]);
    assert.equal(recs.length, 1);
    assert.equal(recs[0].taskId, "A8");
  });

  it("deduplicates by task and ignores unmapped skills", () => {
    const recs = selectRecommendations([
      { name: "RAG 检索", status: "gap" },
      { name: "Qdrant", status: "gap" }, // same A4 task
      { name: "完全未知技能", status: "gap" },
    ]);
    assert.equal(recs.length, 1); // A4 once, unknown skill ignored
    assert.equal(recs[0].taskId, "A4");
  });

  it("empty matches yields no recommendations", () => {
    assert.deepEqual(selectRecommendations([]), []);
  });
});
