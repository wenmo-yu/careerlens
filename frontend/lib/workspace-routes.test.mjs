import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { workspacePane, workspaceRecord } from "./workspace-routes.ts";

describe("workspace route contract", () => {
  it("parses all deep-link identities", () => {
    const url = new URL("https://example.test/careerlens/demo-case/workspace/?savedJob=s1&requirement=r1&analysis=a1&application=ap1&goal=g1&action=Docker");
    const record = workspaceRecord(url);
    assert.equal(record.savedJob, "s1");
    assert.equal(record.requirement, "r1");
    assert.equal(record.application, "ap1");
    assert.equal(record.goal, "g1");
    assert.equal(record.action, "Docker");
    assert.equal(record.analysisId, "a1");
  });

  it("routes specific objects to their real panes and keeps legacy URLs", () => {
    assert.equal(workspacePane(new URL("https://x.test/workspace/?savedJob=s1")), "matching");
    assert.equal(workspacePane(new URL("https://x.test/workspace/?application=ap1")), "applications");
    assert.equal(workspacePane(new URL("https://x.test/workspace/?goal=g1&action=Docker")), "growth");
    assert.equal(workspacePane(new URL("https://x.test/workspace/?analysis=a1")), "matching");
    assert.equal(workspacePane(new URL("https://x.test/workspace/?report=r1")), "report");
  });

  it("F1: matches the path pane before deep-link params", () => {
    // /workspace/growth?savedJob=… 属于目标与学习计划，不能因参数判成岗位匹配页。
    assert.equal(workspacePane(new URL("https://x.test/workspace/growth?savedJob=s1")), "growth");
    assert.equal(workspacePane(new URL("https://x.test/workspace/growth?goal=g1&savedJob=s1")), "growth");
    assert.equal(workspacePane(new URL("https://x.test/workspace/jobs?savedJob=s1")), "matching");
    assert.equal(workspacePane(new URL("https://x.test/workspace/jobs?tab=applications")), "applications");
    assert.equal(workspacePane(new URL("https://x.test/workspace/materials?tab=report&report=r1")), "report");
    assert.equal(workspacePane(new URL("https://x.test/workspace/profile?proposal=p1")), "profile");
    // 总览页上的深链参数仍然指向具体分区。
    assert.equal(workspacePane(new URL("https://x.test/workspace?savedJob=s1")), "matching");
    assert.equal(workspacePane(new URL("https://x.test/workspace#tracking")), "applications");
  });

  it("F1: keeps deep-link params as a fallback for unknown workspace paths", () => {
    assert.equal(workspacePane(new URL("https://x.test/workspace/archive?analysis=a1")), "matching");
    assert.equal(workspacePane(new URL("https://x.test/workspace/unknown")), "home");
  });
});
