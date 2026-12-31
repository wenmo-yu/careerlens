import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

/**
 * The one path every other feature depends on:
 * evidence in -> profile -> JD match -> versioned report.
 *
 * Assertions are about observable product behaviour (a profile row appears, a
 * score is a percentage, the report has a version), not internal class names,
 * so a visual refactor does not break the suite.
 *
 * Job analysis and report generation are background runs by design, so the test
 * drives the real confirmation flow instead of pretending it is synchronous.
 */

const STATEMENT =
  "我希望寻找 AI Agent 或 LLM 应用开发岗位。使用 Python、FastAPI 和 LangGraph 构建过多轮 Agent；" +
  "使用 Qdrant 实现 RAG 检索，并通过 Docker 完成服务部署。熟悉 PostgreSQL、React 和 TypeScript。";

const JD =
  "AI Agent 开发实习生：要求熟悉 Python、FastAPI、LangGraph、RAG、PostgreSQL；了解 Docker。" +
  "具备 Kubernetes 或 MCP 项目经验者优先。";

/** Approve the pending run, wait for the worker, then open its result. */
async function completeRun(page: Page, label: string) {
  await openPane(page, "后台任务");
  const runs = page.locator("#runs");
  // Most operations queue straight away; some wait for an explicit approval.
  // Handle both instead of hard-coding one policy.
  const approve = runs.getByRole("button", { name: "确认执行" });
  await approve.waitFor({ state: "visible", timeout: 4_000 }).catch(() => undefined);
  if (await approve.isVisible()) await approve.click();
  await expect(runs.getByRole("heading", { name: new RegExp(label) })).toContainText(
    "已完成",
    { timeout: 90_000 },
  );
  await runs.getByRole("button", { name: "打开结果" }).click();
}

async function openPane(page: Page, name: string) {
  const match = {
    "导入与画像": ["个人档案"],
    "岗位匹配": ["求职与岗位"],
    "档案与产出": ["简历与面试"],
    "职业报告": ["简历与面试", "职业报告"],
    "自我探索": ["个人档案", "自我探索"],
    "后台任务": ["设置与管理"],
  } as Record<string, [string, string?]>;
  const [area, tab] = match[name];
  if (name === "后台任务" && await page.getByRole("button", { name: "查看后台任务", exact: true }).isVisible()) {
    await page.getByRole("button", { name: "查看后台任务", exact: true }).click();
    return;
  }
  await page.getByRole("navigation", { name: "职业工作区" }).getByRole("link", { name: area, exact: true }).click();
  if (tab) await page.getByRole("navigation", { name: area, exact: true }).getByRole("link", { name: tab, exact: true }).click();
}

test.describe("workbench happy path", () => {
  test.beforeEach(async ({ page }) => {
    const workspaceUser = `e2e-${crypto.randomUUID()}`;
    await page.addInitScript((id) => {
      const key = "careerlens-local-workspace";
      if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, id);
    }, workspaceUser);
    page.on("pageerror", (error) => {
      throw new Error(`uncaught page error: ${error.message}`);
    });
  });

  test("evidence becomes a profile, a match score and a report", async ({ page }) => {
    await page.goto("/workspace");
    await expect(page.getByRole("heading", { name: "职业工作台" })).toBeVisible();
    await openPane(page, "导入与画像");

    await expect(page.getByLabel("个人经历与自述")).toHaveValue("");
    await page.getByLabel("个人经历与自述").fill(STATEMENT);
    await page.getByRole("button", { name: /导入并生成画像/ }).click();

    // A skill row appears, with a level scale rather than a bare percentage.
    const firstSkill = page.locator(".skill-list article").first();
    await expect(firstSkill).toBeVisible();
    await expect(firstSkill.locator(".level-scale i.on")).not.toHaveCount(0);
    await expect(page.locator(".profile-panel")).toContainText("条证据");

    // Profile insights replace the empty placeholder; advanced views are folds.
    await expect(page.getByText("导入第一段经历后，这里会生成画像洞察")).toHaveCount(0);
    await page.getByText("画像分布与技能矩阵").click();
    await expect(page.locator(".insight-grid").first()).toBeVisible();

    // Job match runs in the background: approve it, then open the result.
    await openPane(page, "岗位匹配");
    await expect(page.getByLabel("岗位描述")).toHaveValue("");
    await page.getByLabel("岗位名称").fill("AI Agent 开发实习生");
    await page.getByLabel("岗位描述").fill(JD);
    await page.getByRole("button", { name: "分析匹配度" }).click();
    await completeRun(page, "岗位分析");

    await expect(page.locator(".score-card strong")).toContainText("%");
    await expect(page.locator(".score-disclaimer")).toContainText("不是录用概率");
    await expect(page.locator(".match-table .match-row").nth(1)).toBeVisible();
    await page.getByRole("button", { name: "保存 JD", exact: true }).click();
    await expect(page.getByText("岗位收藏与对比", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "编辑收藏", exact: true }).click();
    await page.getByLabel("收藏标题", { exact: true }).fill("收藏用的岗位名称");
    await page.getByRole("button", { name: "保存收藏修改", exact: true }).click();
    await expect(page.getByText("收藏用的岗位名称", { exact: true })).toBeVisible();
    await page.getByText("岗位分析历史", { exact: true }).click();
    await expect(page.locator("#matching").getByRole("button", { name: "AI Agent 开发实习生", exact: true })).toBeVisible();
    await page.getByLabel("每周学习小时").fill("5");
    await expect(page.locator(".score-card")).toContainText("岗位输入已变化");
    await openPane(page, "职业报告");
    await expect(page.getByRole("button", { name: "生成职业报告" })).toBeDisabled();
    await openPane(page, "后台任务");
    await page.locator("#runs").getByRole("button", { name: "打开结果" }).click();
    await expect(page.getByLabel("岗位描述")).toHaveValue(JD);
    await expect(page.getByLabel("每周学习小时")).toHaveValue("8");

    // Report, same async flow.
    await openPane(page, "职业报告");
    await page.getByRole("button", { name: /生成职业报告|生成新版本/ }).click();
    await completeRun(page, "职业报告");
    await expect(page.locator(".report-meta")).toContainText("VERSION");
    await expect(page.locator(".report-preview article")).toHaveCount(8);
    await expect(page.locator(".report-preview")).toContainText("个人职业画像");
    const oldReport = page.url();
    await openPane(page, "岗位匹配");
    await page.getByRole("button", { name: "查看学习与成长" }).click();
    const plan = page.getByRole("region", { name: "已保存的学习计划" });
    const before = new URL(page.url()).searchParams.get("analysis");
    expect(before).toBeTruthy();
    await page.getByLabel("每周学习小时").fill("12");
    await page.getByRole("button", { name: "预览新排期" }).click();
    await page.getByRole("button", { name: "保存新排期" }).click();
    await expect(plan).toContainText("每周 12 小时 · 排期 v1");
    expect(new URL(page.url()).searchParams.get("analysis")).toBe(before);
    await page.reload();
    await expect(plan).toContainText("每周 12 小时 · 排期 v1");
    await page.goto(oldReport);
    await expect(page.locator(".report-preview article")).toHaveCount(8);
  });

  test("opens the result of a completed document upload", async ({ page }) => {
    await page.goto("/workspace#profile");
    await expect(page.locator("#profile")).toBeVisible();
    await page.getByText("上传文件或补充其他来源", { exact: true }).click();
    await page.locator('input[accept=".html,.htm,.zip"]').setInputFiles({
      name: "hy4-upload.html",
      mimeType: "text/html",
      buffer: Buffer.from("<p>林澈用 Python 完成课程接口。</p><script>const marker = 'Kubernetes';</script>"),
    });

    await completeRun(page, "文档导入");

    const result = page.locator("#profile .import-result");
    await expect(result.getByRole("heading", { name: "文档导入 · 已读出文字" })).toBeVisible();
    await expect(result).toContainText("可读证据");
    await result.getByText("展开证据定位（1 条）").click();
    await result.getByRole("button", { name: "hy4-upload.html" }).click();
    await expect(result.getByText("林澈用 Python 完成课程接口。", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "根据已导入的资料更新画像" }).click();
    await expect(page.locator(".skill-list")).toContainText("Python");
    await openPane(page, "档案与产出");
    const dossier = page.locator("#dossier");
    await dossier.getByRole("button", { name: "添加经历" }).click();
    await dossier.getByLabel("名称", { exact: true }).fill("自己的项目名称");
    const bullets = dossier.getByLabel("职责与成果（每行一项）");
    await bullets.fill("原有的人工记录。");
    await dossier.getByLabel("从已有资料起草").selectOption({ index: 1 });
    await dossier.getByRole("button", { name: "预览可导入内容" }).click();
    await dossier.getByLabel("合并到").selectOption({ label: "自己的项目名称" });
    await dossier.getByRole("checkbox", { name: "林澈用 Python 完成课程接口。" }).check();
    await dossier.getByRole("button", { name: "加入选中的内容" }).click();
    await expect(dossier.getByLabel("名称", { exact: true })).toHaveValue("自己的项目名称");
    await expect(bullets).toHaveValue("原有的人工记录。\n林澈用 Python 完成课程接口。");
    await dossier.getByRole("button", { name: "确认并保存档案" }).click();
    await expect(dossier).toContainText("档案已保存");
    await page.evaluate(() => sessionStorage.setItem("careerlens-local-workspace", `e2e-${crypto.randomUUID()}`));
    await page.goto("/workspace#profile");
    await expect(result).toHaveCount(0);
    await expect(page.locator(".skill-list")).toHaveCount(0);
  });

  test("saves a dossier and opens a downloadable resume after refresh", async ({ page }) => {
    await page.goto("/workspace#dossier");
    const dossier = page.locator("#dossier");
    await dossier.getByLabel("姓名", { exact: true }).fill("林澈");
    await dossier.getByRole("button", { name: "添加经历" }).click();
    await dossier.getByLabel("名称", { exact: true }).fill("教学数据核对工具");
    await dossier.getByLabel("职责与成果（每行一项）").fill("使用 Python 整理并核对样例。");
    await dossier.getByRole("button", { name: "确认并保存档案" }).click();
    await expect(dossier).toContainText("档案已保存");
    const outputs = page.locator("#outputs");
    await outputs.getByRole("button", { name: "生成草稿" }).click();
    await expect(outputs.getByLabel("文档标题")).toHaveValue("林澈 · 简历");
    await outputs.getByRole("button", { name: "保存版本" }).click();
    await expect(outputs.getByRole("heading", { name: "林澈 · 简历 · 版本 1" })).toBeVisible();
    await page.reload();
    await expect(outputs.getByRole("heading", { name: "林澈 · 简历 · 版本 1" })).toBeVisible();
    const saved = page.waitForEvent("download");
    await outputs.getByRole("button", { name: "下载 DOCX" }).click();
    const file = await saved;
    expect(file.suggestedFilename()).toMatch(/\.docx$/);
    expect((await readFile((await file.path())!)).subarray(0, 2).toString()).toBe("PK");
    await outputs.getByText("面试故事（STAR）", { exact: true }).click();
    await outputs.getByLabel("已确认的经历").selectOption({ label: "教学数据核对工具" });
    await outputs.getByRole("button", { name: "起草面试故事" }).click();
    await outputs.getByLabel("行动（Action）").fill("我实现了样例核对步骤。");
    await outputs.getByRole("button", { name: "保存面试故事" }).click();
    await expect(outputs.getByText("我实现了样例核对步骤。", { exact: false })).toBeVisible();
    await outputs.getByText("依据 1", { exact: true }).click();
    await expect(outputs.getByText("使用 Python 整理并核对样例。", { exact: false })).toBeVisible();
  });

  test("empty states tell the user what to do next", async ({ page }) => {
    await page.goto("/workspace#copilot");
    const copilotEmpty = page.locator("#copilot .empty").first();
    const seed = copilotEmpty.getByRole("button", { name: /用这个问题开始/ });
    await expect(seed).toBeVisible();
    await seed.click();
    await expect(page.getByPlaceholder("询问你的职业画像…")).toHaveValue(/Agent/);
  });

  test("real goal and application changes persist, and a stale edit keeps its draft", async ({ page }) => {
    await page.goto("/workspace/growth");
    await page.getByRole("button", { name: "新建目标", exact: true }).click();
    await page.getByLabel("目标名称").fill("整理一份项目作品");
    await page.getByRole("button", { name: "保存目标", exact: true }).click();
    await expect(page.getByText("整理一份项目作品", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "编辑目标", exact: true }).click();
    await page.getByLabel("目标名称").fill("并发中的本地草稿");
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.getByRole("navigation", { name: "职业工作区" }).getByRole("link", { name: "个人档案" }).click();
    await expect(page.getByLabel("目标名称")).toHaveValue("并发中的本地草稿");
    const owner = await page.evaluate(() => sessionStorage.getItem("careerlens-local-workspace"));
    const other = await page.context().newPage();
    try {
      await other.addInitScript((id) => sessionStorage.setItem("careerlens-local-workspace", id!), owner);
      await other.goto("/workspace/growth");
      await other.getByRole("button", { name: "编辑目标", exact: true }).click();
      await other.getByLabel("目标名称").fill("另一窗口已保存");
      await other.getByLabel("下一步或备注").fill("另一窗口的备注");
      await other.getByRole("button", { name: "保存目标", exact: true }).click();
      await expect(other.getByText("另一窗口已保存", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "保存目标", exact: true }).click();
      await expect(page.getByRole("region", { name: "长期职业目标" }).getByRole("alert")).toContainText("其他窗口已修改这条目标");
      await expect(page.getByLabel("目标名称")).toHaveValue("并发中的本地草稿");
      await page.getByRole("button", { name: "读取最新目标", exact: true }).click();
      await expect(page.getByText("另一窗口已保存", { exact: true })).toBeVisible();
      const merge = page.getByRole("region", { name: "合并编辑冲突" });
      await expect(merge.getByRole("button", { name: "保存合并结果" })).toBeDisabled();
      await merge.getByLabel("目标名称").selectOption("mine");
      await merge.getByRole("button", { name: "保存合并结果" }).click();
      await expect(page.getByText("并发中的本地草稿", { exact: true })).toBeVisible();
      await expect(page.getByText("另一窗口的备注", { exact: true })).toBeVisible();
    } finally { await other.close(); }
    await page.goto("/workspace/jobs?tab=applications");
    await page.getByRole("button", { name: "新建投递记录", exact: true }).click();
    await page.getByLabel("公司", { exact: true }).fill("合成项目团队");
    await page.getByLabel("投递岗位", { exact: true }).fill("研发实习");
    await page.getByRole("button", { name: "保存投递", exact: true }).click();
    const card = page.locator(".application-card").filter({ hasText: "合成项目团队" });
    await card.getByRole("combobox", { name: "阶段", exact: true }).selectOption("已投递");
    await expect(card.getByText("阶段记录（2）")).toBeVisible();
    await card.getByRole("button", { name: "编辑投递", exact: true }).click();
    await page.getByLabel("下次跟进日期").fill("2027-01-12");
    await page.getByLabel("备注", { exact: true }).fill("准备携带作品演示");
    await page.getByRole("button", { name: "保存投递", exact: true }).click();
    await page.reload();
    await expect(card).toContainText("2027-01-12");
    await expect(card).toContainText("准备携带作品演示");
    await expect(card.getByRole("combobox", { name: "阶段", exact: true })).toHaveValue("已投递");
  });

  test("case exports stay in the case and exiting restores the original workspace", async ({ page }) => {
    const writes: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/v1/") && !["GET", "HEAD", "OPTIONS"].includes(request.method())) {
        writes.push(new URL(request.url()).pathname);
      }
    });
    await page.goto("/workspace");
    const sidebar = page.getByRole("complementary", { name: "站点导航" });
    const identity = sidebar.locator(".sidebar-identity b");
    await expect(identity).toHaveText(/^e2e-/);
    const original = await identity.innerText();
    await page.getByRole("button", { name: "体验虚拟案例" }).click();
    await page.getByRole("button", { name: "进入林澈案例" }).click();
    await expect(identity).toHaveText("林澈 · 虚构案例");
    await openPane(page, "档案与产出");
    const downloadWord = page.getByRole("button", { name: "下载 Word（.doc）", exact: true });
    await expect(downloadWord).toBeVisible();
    const word = page.waitForEvent("download", { timeout: 10_000 });
    await downloadWord.click();
    const file = await word;
    expect(file.suggestedFilename()).toMatch(/\.doc$/);
    const body = await readFile((await file.path())!, "utf8");
    expect(body).toContain('<meta charset="utf-8">');
    expect(body).toMatch(/<h1>.*林澈.*<\/h1>/);
    expect(body).toContain("<h2>");

    await openPane(page, "岗位匹配");
    await page.getByRole("button", { name: "查看学习与成长", exact: true }).click();
    await page.getByLabel("每周学习小时").fill("12");
    await page.getByRole("button", { name: "预览新排期" }).click();
    await page.getByRole("button", { name: "保存新排期" }).click();
    await expect(page.getByRole("region", { name: "已保存的学习计划" })).toContainText("排期 v1");
    await openPane(page, "职业报告");
    await page.getByRole("button", { name: /生成职业报告|生成新版本/ }).click();
    await completeRun(page, "职业报告");
    await expect(page.locator(".report-meta")).toContainText("VERSION 3");
    await expect(page.locator(".report-preview article")).toHaveCount(8);
    await expect(page.locator(".report-preview")).toContainText("约 3 周");
    const markdown = page.waitForEvent("download", { timeout: 10_000 });
    await page.getByRole("button", { name: "下载 Markdown", exact: true }).click();
    const report = await markdown;
    expect(await readFile((await report.path())!, "utf8")).toContain("第 2 周起，预计 1 周");
    await page.reload();
    await expect(page.locator(".report-meta")).toContainText("VERSION 3");

    await openPane(page, "自我探索");
    const reflection = page.getByRole("region", { name: "测评结论并入画像" });
    await reflection.getByLabel("测评记录").selectOption({ index: 1 });
    await reflection.getByRole("button", { name: "生成画像更新草案" }).click();
    await reflection.getByRole("button", { name: "确认写入画像" }).click();
    await expect(reflection.getByRole("heading", { name: "画像里多了这些自陈维度" })).toBeVisible();
    await expect(reflection.getByText("只作方向与回看，不参与技能匹配分")).toBeVisible();

    await sidebar.getByRole("link", { name: "职业助手", exact: true }).click();
    await page.getByRole("navigation", { name: "职业助手", exact: true })
      .getByRole("link", { name: "任务与审批", exact: true }).click();
    await expect(page.getByRole("heading", { name: "职业 Agent" })).toBeVisible();
    await page.getByRole("button", { name: "准备 AI Agent 岗位" }).click();
    await expect(page.getByText(/可写进简历的证据有两条/)).toBeVisible();
    // 退出案例会先弹确认（清空案例数据前保护现场），接受后继续。
    page.once("dialog", (dialog) => void dialog.accept());
    await sidebar.getByRole("button", { name: "退出案例实操" }).click();
    await expect(page).toHaveURL(/\/workspace\/?#profile$/);
    await expect(identity).toHaveText(original);
    await page.reload();
    await openPane(page, "岗位匹配");
    await expect(page.locator(".score-card")).toContainText("待分析");
    expect(await page.evaluate(() => Object.keys(sessionStorage)
      .filter((key) => key.startsWith("careerlens-case-") || key.startsWith("careerlens-demo-")))).toEqual([]);
    expect(writes).toEqual([]);
  });
});

test("marketing pages reach the workbench", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("职业成长");
  await page.getByRole("link", { name: /进入工作台/ }).click();
  await expect(page).toHaveURL(/\/workspace$/);
});

test("unknown routes render the 404 page instead of a blank screen", async ({ page }) => {
  const response = await page.goto("/this-route-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "没有这个页面" })).toBeVisible();
});

test("appearance preferences survive a reload without breaking settings", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/settings");
  await page.getByRole("button", { name: "外观与导航", exact: true }).click();
  await page.getByRole("button", { name: "减弱动效", exact: true }).click();
  await page.getByRole("button", { name: "收起侧栏", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
  await expect(page.getByRole("button", { name: "展开导航", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
  await page.getByRole("button", { name: "外观与导航", exact: true }).click();
  await expect(page.getByText("已减弱", { exact: true })).toBeVisible();
  await expect(page.getByText("已收起", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "展开导航", exact: true }).click();
  await expect(page.getByRole("complementary", { name: "站点导航" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("Agent blocks offline submission and resumes a Run after a partial event stream", async ({ page }) => {
  let schedulerReady = false;
  const cursors: string[] = [];
  const submissions: string[] = [];
  let submitted = false;
  const runId = "agent-e2e-run";
  const sessionId = "agent-e2e-session";
  await page.context().route(/\/api\/v1\/(agent|runtime|runs|auth)(\/|\?)/, async (route) => {
    const { pathname } = new URL(route.request().url());
    const path = pathname.replace("/api/v1", "");
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "content-type,idempotency-key,last-event-id",
      "access-control-allow-methods": "GET,POST,OPTIONS",
    };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const send = (json: unknown, status = 200) => route.fulfill({ json, headers, status });
    if (path === "/auth/me") return send({ user_id: "demo-user", auth_mode: "disabled" });
    if (path === "/agent/sessions") return send([{
      id: sessionId, title: "合成 Agent 会话", status: "active", head_revision: 1, runtime_generation: 1,
    }]);
    if (path === "/runtime/capabilities") return send({
      agent_runtime_enabled: true, model_provider: "demo", read_only_tools: [], write_tools: [],
    });
    if (path === "/runtime/status") return send({
      runs: {}, pending_approvals: 0,
      heartbeats: { scheduler: { healthy: schedulerReady, state: schedulerReady ? "ok" : "not_started" } },
    });
    if (path === `/agent/sessions/${sessionId}/runs`) {
      submitted = true;
      submissions.push(route.request().headers()["idempotency-key"]);
      if (submissions.length === 1) return route.abort("failed");
      return send({ id: runId, status: "queued" }, 202);
    }
    if (path === `/runs/${runId}`) {
      return send({ id: runId, event_seq: 2, status: cursors.length ? "succeeded" : "running" });
    }
    if (path === `/runs/${runId}/stream`) {
      cursors.push(route.request().headers()["last-event-id"]);
      const event = cursors.length === 1
        ? { seq: 1, event_type: "run.started", data: { attempt: 1 } }
        : { seq: 2, event_type: "run.committed", data: { stop_reason: "completed" } };
      return route.fulfill({
        headers, contentType: "text/event-stream",
        body: `id: ${event.seq}\nevent: run\ndata: ${JSON.stringify({ run_id: runId, ...event })}\n\n`,
      });
    }
    return send([]);
  });

  await page.goto("/agent");
  await page.getByRole("button", { name: "合成 Agent 会话" }).click();
  const message = page.getByRole("textbox", { name: "消息" });
  await message.fill("请核对一条证据。");
  const submit = page.getByRole("button", { name: "提交一轮" });
  await expect(submit).toBeDisabled();
  await message.press("Control+Enter");
  expect(submitted).toBe(false);
  schedulerReady = true;
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.locator(".agent-feedback[role='alert']")).toBeVisible();
  await expect(message).toHaveValue("请核对一条证据。");
  await submit.click();
  await page.getByRole("button", { name: /任务与审批/ }).click();
  await expect(page.getByText("已完成", { exact: true })).toBeVisible();
  await expect(page.getByText("已完成并保存回答", { exact: true })).toBeVisible();
  expect(submissions).toHaveLength(2);
  expect(submissions[0]).toBeTruthy();
  expect(submissions[0]).toBe(submissions[1]);
  expect(cursors).toEqual(["0", "1"]);
});
