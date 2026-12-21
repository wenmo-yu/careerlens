import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { caseMatches, caseScore, scoreCaseRequirements } from "./demo-story.ts";

describe("demo score experiment contract", () => {
  it("keeps the documented baseline score for the fictional case", () => {
    assert.equal(caseScore, scoreCaseRequirements(caseMatches));
  });

  it("recomputes from evidence, not from a hardcoded number", () => {
    const upgraded = caseMatches.map((row) =>
      row.name === "Docker" ? { ...row, status: "strong" } : row);
    const withDocker = scoreCaseRequirements(upgraded);
    assert.ok(withDocker > caseScore, "upgrading Docker evidence must raise the score");
    // denominator = 7 required*1 + 2 preferred*0.5 = 8; Docker partial->strong adds 0.35
    // 6.65/8 = 83.1% — matches the documented figure, computed not hardcoded.
    assert.equal(withDocker, 83.1);
  });

  it("treats unknown and gap as zero support, matching the four-state rule", () => {
    const noContribution = [
      { name: "MCP", priority: "preferred", status: "unknown", evidence_ids: [] },
      { name: "K8s", priority: "preferred", status: "gap", evidence_ids: [] },
    ];
    assert.equal(scoreCaseRequirements(noContribution), 0);
  });
});
