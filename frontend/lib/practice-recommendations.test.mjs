import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { githubAnchor, groupByRequirement, selectRecommendations } from "./practice-recommendations.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const tutorialsDir = join(repoRoot, "tutorials");
const taskListPath = join(tutorialsDir, "个人作品", "改造任务库.md");

// Every skill in SKILL_MAP can be reached by one of these gap names; together
// they must cover every course link and every A1–A8 task anchor we generate.
// Use the exact SKILL_MAP keys: each one must produce a reachable link.
const ALL_GAPS = [
  "rag", "retrieval", "qdrant", "mcp", "agent", "langgraph",
  "task runtime", "background task", "resume", "job tracking",
];

const decodeHash = (url) => {
  const hash = url.split("#/")[1] ?? "";
  return decodeURIComponent(hash);
};

describe("practice recommendations", () => {
  // Verified against GitHub's markdown renderer (POST /markdown/raw).
  // Punctuation removal leaves two spaces in "A4 · RAG", producing two dashes.
  it("githubAnchor matches GitHub's real heading slugs", () => {
    assert.equal(githubAnchor("A4 · RAG 检索质量优化"), "a4--rag-检索质量优化");
    assert.equal(githubAnchor("A8 · 桌面与 MCP 扩展"), "a8--桌面与-mcp-扩展");
    assert.equal(githubAnchor("A1 · 证据导入增强"), "a1--证据导入增强");
  });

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

  it("asks to read the JD for an unresolved group without recommending a course", () => {
    const [action] = selectRecommendations([
      { id: "g1", name: "MCP", status: "gap", unresolved_group: true },
    ]);
    assert.equal(action.kind, "review");
    assert.equal(action.courseUrl, "");
    assert.match(action.reason, /岗位原文/);
  });

  it("recommends a course only for a confirmed gap, with a specific link", () => {
    const recs = selectRecommendations([{ name: "RAG 检索", status: "gap" }]);
    assert.equal(recs.length, 1);
    assert.equal(recs[0].taskId, "A4");
    assert.equal(recs[0].kind, "learn");
    assert.equal(decodeHash(recs[0].courseUrl), "tutorials/10-相似不等于支持.md");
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
    assert.match(recs[0].taskUrl, /#a8-/);
  });

  it("uses the authoritative groups, offers evidence and learning together, and prefers required skills", () => {
    const matches = [
      { id: "a", name: "MCP", status: "gap" },
      { id: "b", name: "检索增强生成", status: "partial" },
      { id: "c", name: "Docker", status: "gap" },
      { id: "d", name: "FastAPI", status: "unknown" },
    ];
    const chosen = selectRecommendations(matches, [
      { id: "a", status: "gap", scorable: true, priority: "preferred" },
      { id: "b", status: "partial", scorable: true, priority: "required" },
      { id: "c", status: "gap", scorable: false, priority: "required" },
      { id: "d", status: "unknown", scorable: true, priority: "required" },
    ]);
    assert.deepEqual(chosen.map((item) => item.taskId), ["A4", "A8", "evidence", "review"]);
    assert.match(chosen[2].reason, /FastAPI尚待核实/);
    assert.match(chosen[3].reason, /Docker.*核对/);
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

  it("every course link resolves to a real tutorial file", () => {
    for (const gap of ALL_GAPS) {
      // Ask one gap at a time so no task-level dedup hides a course link.
      const [rec] = selectRecommendations([{ name: gap, status: "gap" }]);
      assert.ok(rec, `no recommendation for ${gap}`);
      const path = decodeHash(rec.courseUrl);
      assert.match(path, /^tutorials\/[^/]+\.md$/, `${gap}: ${rec.courseUrl}`);
      assert.ok(existsSync(join(tutorialsDir, path.slice("tutorials/".length))),
        `${gap}: missing course file ${path}`);
    }
  });

  it("every task link points at a real A1–A8 heading in the task library", () => {
    const body = readFileSync(taskListPath, "utf8");
    const headings = [...body.matchAll(/^## (A\d · .+)$/gm)].map((m) => m[1]);
    assert.equal(headings.length, 8, "task library should have A1–A8 headings");
    const anchors = new Set(headings.map(githubAnchor));

    for (const gap of ALL_GAPS) {
      const [rec] = selectRecommendations([{ name: gap, status: "gap" }]);
      assert.ok(rec, `no recommendation for ${gap}`);
      const [file, anchor] = rec.taskUrl.split("#");
      assert.ok(file.endsWith("%E6%94%B9%E9%80%A0%E4%BB%BB%E5%8A%A1%E5%BA%93.md"),
        `${gap}: unexpected task file ${file}`);
      assert.ok(anchor && anchors.has(anchor),
        `${gap}: anchor ${anchor} does not match any A1-A8 heading (${[...anchors].join(", ")})`);
    }
  });

  it("the evidence fallback links to a real task file without an A-task anchor", () => {
    const [rec] = selectRecommendations([{ name: "RAG 检索", status: "unknown" }]);
    assert.ok(existsSync(taskListPath));
    const file = decodeURIComponent(rec.taskUrl.split("/blob/main/")[1] ?? "");
    assert.ok(existsSync(join(repoRoot, file)), `missing ${file}`);
    assert.equal(rec.taskUrl.includes("#"), false);
  });

  it("docsify sidebar lists every course file the recommender links to", () => {
    const sidebar = readFileSync(join(repoRoot, "docs-site", "_sidebar.md"), "utf8");
    const listed = new Set([...sidebar.matchAll(/\((tutorials\/[^)]+\.md)\)/g)].map((m) => m[1]));
    for (const gap of ALL_GAPS) {
      const [rec] = selectRecommendations([{ name: gap, status: "gap" }]);
      assert.ok(listed.has(decodeHash(rec.courseUrl)),
        `${gap}: course ${decodeHash(rec.courseUrl)} missing from docsify sidebar`);
    }
  });

  it("no tutorial filename is referenced as a bare prefix", () => {
    const files = readdirSync(tutorialsDir).filter((f) => f.endsWith(".md"));
    for (const gap of ALL_GAPS) {
      const [rec] = selectRecommendations([{ name: gap, status: "gap" }]);
      const path = decodeHash(rec.courseUrl);
      assert.ok(files.includes(path.slice("tutorials/".length)), `not a full filename: ${path}`);
    }
  });
});
