import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const BASE = process.env.STATIC_DEMO_BASE ?? "/careerlens/demo-case";

function htmlTitle(html: string) {
  return /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "";
}

function watchCase(page: Page) {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin !== "http://127.0.0.1:4178" || url.pathname.includes("/api/v1/")) problems.push(request.url());
  });
  return problems;
}

test("marketing routes link to the public guide and preserve the hosting subpath", async ({ page }) => {
  const problems = watchCase(page);
  await page.goto(`${BASE}/`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("职业成长");
  await expect(page.getByRole("complementary", { name: "站点导航" })).toHaveCount(0);
  await page.getByRole("link", { name: "体验林澈案例", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("完整案例");
  await page.getByRole("link", { name: "用虚构资料走一遍", exact: true }).click();
  await expect(page).toHaveURL(/\/demo\/guide\/?$/);
  await page.getByRole("link", { name: "开始案例引导" }).click();
  await expect(page.getByRole("region", { name: "案例进度" })).toContainText("案例引导 1 / 6");
  await expect(page.locator("#profile")).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await expect(page.getByLabel("访问令牌")).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("old links, native history and nested direct reload resolve the correct domain", async ({ page }) => {
  const problems = watchCase(page);
  await page.goto(`${BASE}/workspace?demo=1#profile`);
  await expect(page.locator("#profile")).toBeVisible();
  const nav = page.getByRole("navigation", { name: "职业工作区" });
  await nav.getByRole("link", { name: "求职与岗位", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/jobs\/?\?demo=1$/);
  await expect(page.locator("#matching")).toBeVisible();
  await expect(page.locator("#profile")).toHaveCount(0);
  await page.goBack();
  await expect(page.locator("#profile")).toBeVisible();
  await page.goForward();
  await expect(page.locator("#matching")).toBeVisible();
  await page.reload();
  await expect(page.locator("#matching")).toBeVisible();
  await page.goto(`${BASE}/workspace#privacy`);
  await expect(page.locator("#privacy")).toContainText("案例能力说明");
  expect(problems).toEqual([]);
});

test("the case landing, score, tasks and report export agree", async ({ page }) => {
  const problems = watchCase(page);
  await page.goto(`${BASE}/demo`);
  await expect(page.locator(".hero-example-score")).toContainText("78.8%");
  await page.getByRole("link", { name: "查看案例岗位" }).click();
  await expect(page.locator(".score-card strong")).toHaveText("78.8%");
  await expect(page.locator(".match-table")).toContainText("MCP");
  await expect(page.locator(".match-table")).toContainText("Kubernetes");
  await page.goto(`${BASE}/workspace#report`);
  await expect(page.locator(".report-preview article")).toHaveCount(8);
  const [download] = await Promise.all([page.waitForEvent("download"),
    page.getByRole("button", { name: "下载 Markdown", exact: true }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.md$/);
  const content = await readFile((await download.path())!, "utf8");
  expect(content).toContain("78.8%");
  expect(content).toContain("MCP · 待核实");
  expect(content).toContain("Kubernetes · 缺口");
  expect(problems).toEqual([]);
});

test("weekly schedule preview can be cancelled, saved and reloaded", async ({ page }) => {
  const problems = watchCase(page);
  await page.goto(`${BASE}/workspace/growth`);
  const saved = page.getByRole("region", { name: "已保存的学习计划" });
  await expect(saved).toContainText("每周 4 小时");
  const hours = page.getByLabel("每周学习小时", { exact: true });
  await hours.fill("12");
  await page.getByRole("button", { name: "预览新排期" }).click();
  await expect(page.getByLabel("排期预览")).toContainText("约 3 周");
  await page.getByRole("button", { name: "取消预览" }).click();
  await expect(hours).toHaveValue("4");
  await expect(saved).toContainText("每周 4 小时");
  await hours.fill("12");
  await page.getByRole("button", { name: "预览新排期" }).click();
  await page.getByRole("button", { name: "保存新排期" }).click();
  await expect(saved).toContainText("每周 12 小时");
  await page.reload();
  await expect(saved).toContainText("每周 12 小时");
  await expect(saved).toContainText("W3");
  expect(problems).toEqual([]);
});

test("case goals and applications use saved data across refresh", async ({ page }) => {
  const problems = watchCase(page);
  await page.goto(`${BASE}/workspace/growth`);
  await page.getByRole("button", { name: "编辑目标", exact: true }).click();
  await page.getByLabel("目标名称").fill("完成可演示的职业项目");
  await page.getByRole("button", { name: "保存目标", exact: true }).click();
  await expect(page.getByRole("region", { name: "长期职业目标" })).toContainText("完成可演示的职业项目");
  await page.getByRole("navigation", { name: "职业工作区" }).getByRole("link", { name: "求职与岗位" }).click();
  await page.getByRole("navigation", { name: "求职与岗位" }).getByRole("link", { name: "投递跟进" }).click();
  await page.getByRole("button", { name: "新建投递记录" }).click();
  await page.getByLabel("公司", { exact: true }).fill("虚构实验室");
  await page.getByLabel("投递岗位", { exact: true }).fill("后端工程实习");
  await page.getByLabel("下次跟进日期").fill("2027-01-12");
  await expect(page.locator('select[name="resume"] option').nth(1)).toContainText("简历");
  await page.getByLabel("使用的简历版本").selectOption({ index: 1 });
  await page.getByRole("button", { name: "保存投递", exact: true }).click();
  const card = page.locator(".application-card").filter({ hasText: "虚构实验室" });
  await expect(card).toContainText("2027-01-12");
  await card.getByRole("combobox", { name: "阶段", exact: true }).selectOption("已投递");
  await expect(card.getByText("阶段记录（2）")).toBeVisible();
  await page.reload();
  await expect(card.getByRole("combobox", { name: "阶段", exact: true })).toHaveValue("已投递");
  await card.getByText("阶段记录（2）").click();
  await expect(card.getByRole("list")).toContainText("已投递");
  await expect(card).toContainText("使用的简历");
  expect(problems).toEqual([]);
});

test("reset clears practiced changes and returns to the introduction", async ({ page }) => {
  const problems = watchCase(page);
  await page.goto(`${BASE}/workspace/growth`);
  await page.getByRole("button", { name: "编辑目标", exact: true }).click();
  await page.getByLabel("目标名称").fill("临时目标");
  await page.getByRole("button", { name: "保存目标", exact: true }).click();
  await expect(page.getByText("临时目标", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "重置案例", exact: true }).click();
  await expect(page).toHaveURL(/\/demo\/?$/);
  await page.getByRole("link", { name: "自由探索", exact: true }).click();
  await page.getByLabel("当前关注目标").selectOption({ label: "准备 AI 应用开发实习" });
  await expect(page.locator(".dashboard-card").getByText("准备 AI 应用开发实习", { exact: true })).toBeVisible();
  await expect(page.getByText("临时目标", { exact: true })).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("public mode survives lost storage and guards management and Agent attachments", async ({ page }) => {
  const problems = watchCase(page);
  await page.goto(`${BASE}/workspace`);
  await page.evaluate(() => window.sessionStorage.clear());
  await page.reload();
  await expect(page.locator(".public-demo-notice")).toContainText("不连接任何后端");
  await page.goto(`${BASE}/workspace/manage?tab=settings`);
  await expect(page.getByRole("heading", { name: "案例中的设置" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "模型来源" })).toHaveCount(0);
  await page.goto(`${BASE}/workspace/assistant?mode=task`);
  await page.getByRole("button", { name: "准备 AI Agent 岗位" }).click();
  await expect(page.getByText(/可写进简历的证据有两条/)).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("guide receipts require operations, and direct completion starts empty", async ({ page }) => {
  const problems = watchCase(page);
  await page.goto(`${BASE}/demo/guide?complete=1`);
  await expect(page.getByRole("status")).toContainText("已体验 0 / 6 · 已跳过 0 · 未体验 6");
  await page.goto(`${BASE}/demo/guide`);
  await page.getByRole("link", { name: "开始案例引导" }).focus();
  await page.keyboard.press("Enter");
  const guide = page.getByRole("region", { name: "案例进度" });
  const evidence = page.getByRole("region", { name: "林澈的经历" });
  await evidence.getByText("个人自述 · 林澈", { exact: true }).click();
  await expect(evidence.getByText(/使用 Python、FastAPI 和 LangGraph/)).toBeVisible();
  await expect(guide.getByRole("status")).toHaveText("已体验");
  await evidence.getByRole("button", { name: "添加林澈的成果" }).click();
  await expect(evidence.getByText("林澈的成果 · PostgreSQL 执行计划", { exact: true })).toBeVisible();
  await expect(page.getByLabel("个人经历与自述")).toHaveCount(0);
  await page.reload();
  await expect(guide.getByRole("status")).toHaveText("已体验");
  await expect(evidence.getByText("林澈的成果 · PostgreSQL 执行计划", { exact: true })).toBeVisible();
  await guide.getByRole("button", { name: /^下一步/ }).click();
  await page.getByText("查看 MCP 的判断依据", { exact: true }).click();
  await expect(guide.getByRole("status")).toHaveText("已体验");
  await guide.getByRole("button", { name: /^下一步/ }).click();
  await page.getByLabel("每周学习小时").fill("12");
  await page.getByRole("button", { name: "预览新排期" }).click();
  await page.getByRole("button", { name: "保存新排期" }).click();
  await expect(guide.getByRole("status")).toHaveText("已体验");
  await guide.getByRole("button", { name: /^下一步/ }).click();
  const report = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载 Markdown", exact: true }).click();
  expect(await readFile((await (await report).path())!, "utf8")).toContain("78.8%");
  await expect(guide.getByRole("status")).toHaveText("已体验");
  await guide.getByRole("button", { name: /^下一步/ }).click();
  await page.getByRole("region", { name: "简历与自我介绍" }).getByRole("button", { name: /个人简历/ }).click();
  await expect(guide.getByRole("status")).toHaveText("已体验");
  await guide.getByRole("button", { name: /^下一步/ }).click();
  await page.getByRole("button", { name: "新建投递记录" }).click();
  await page.getByLabel("公司", { exact: true }).fill("案例实验室");
  await page.getByLabel("投递岗位", { exact: true }).fill("后端实习");
  await page.getByRole("button", { name: "保存投递" }).click();
  await expect(guide.getByRole("status")).toHaveText("已体验");
  await guide.getByRole("link", { name: "查看案例小结" }).click();
  await expect(page.getByRole("status")).toContainText("已体验 6 / 6 · 已跳过 0 · 未体验 0");
  await page.getByRole("link", { name: "进入开发学习中心", exact: true }).click();
  await expect(page.getByRole("link", { name: "查看 A1–A8 任务" })).toHaveAttribute("href", /个人作品\/改造任务库\.md$/);
  expect(problems).toEqual([]);
});

test("skips do not count as completed receipts, and reset discards both", async ({ page }) => {
  await page.goto(`${BASE}/workspace/profile?demo=1&guide=1`);
  const progress = page.getByRole("region", { name: "案例进度" });
  for (let step = 1; step <= 5; step++) {
    await expect(progress).toContainText(`案例引导 ${step} / 6`);
    await progress.getByRole("button", { name: /^跳过并继续/ }).click();
  }
  await progress.getByRole("link", { name: "查看案例小结" }).click();
  await expect(page.getByRole("status")).toHaveText("已体验 0 / 6 · 已跳过 6 · 未体验 0");
  await page.getByRole("link", { name: "继续探索案例" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "重置案例" }).click();
  await expect(page).toHaveURL(/\/demo\/?$/);
  await page.goto(`${BASE}/demo/guide?complete=1`);
  await expect(page.getByRole("status")).toHaveText("已体验 0 / 6 · 已跳过 0 · 未体验 6");
});

test("two case analyses, report and browser history keep their own records", async ({ page }) => {
  const problems = watchCase(page);
  await page.goto(`${BASE}/workspace/jobs?analysis=demo-analysis-01`);
  await expect(page.locator(".score-card strong")).toHaveText("78.8%");
  await page.getByText("岗位分析历史", { exact: true }).click();
  await page.getByRole("button", { name: "LLM 应用开发实习", exact: true }).click();
  await expect(page.getByLabel("岗位名称")).toHaveValue("LLM 应用开发实习");
  await expect(page.locator(".score-card strong")).not.toHaveText("78.8%");
  await page.goBack();
  await expect(page.locator(".score-card strong")).toHaveText("78.8%");
  await page.goForward();
  await expect(page.getByLabel("岗位名称")).toHaveValue("LLM 应用开发实习");
  await page.goto(`${BASE}/workspace?analysis=demo-analysis-02&report=demo-report-01`);
  await expect(page.locator(".report-preview")).toContainText("78.8%");
  await page.goto(`${BASE}/workspace/jobs?analysis=missing`);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("无法读取所选结果");
  await expect(page.locator(".match-table")).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("legacy case storage resets and only case presets are offered", async ({ page }) => {
  const problems = watchCase(page);
  await page.goto(`${BASE}/demo/`);
  await page.evaluate(() => {
    sessionStorage.setItem("careerlens-case-v2:public-case", JSON.stringify({ userId: "public-case", analysis: { score: 1 } }));
    sessionStorage.setItem("unrelated-preference", "kept");
  });
  await page.goto(`${BASE}/workspace/assistant`);
  await expect(page.getByPlaceholder("询问你的职业画像…")).toHaveCount(0);
  await page.getByRole("button", { name: "MCP 待核实和 Kubernetes 缺口有什么区别？", exact: true }).click();
  await expect(page.getByText(/Kubernetes 是林澈本人确认的缺口/)).toBeVisible();
  await page.getByRole("button", { name: "为什么认为我适合 Agent 开发？", exact: true }).click();
  await expect(page.getByText(/现有证据支持你适合 Agent 应用开发/)).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("careerlens-case-v2:public-case"))).toBeNull();
  expect(await page.evaluate(() => sessionStorage.getItem("unrelated-preference"))).toBe("kept");
  expect(problems).toEqual([]);
});

test("static export serves the root and domain directory indexes", async ({ request }) => {
  for (const path of ["/index.html", "/workspace/growth/", "/demo/guide/", "/workspace/materials/"]) {
    const result = await request.get(BASE + path);
    expect(result.ok()).toBeTruthy();
    expect(await result.text()).toContain("CareerLens");
  }
});

test("exported pages expose social preview metadata", async ({ request }) => {
  for (const path of ["/", "/demo/", "/workspace/"]) {
    const result = await request.get(BASE + path);
    expect(result.ok()).toBeTruthy();
    const html = await result.text();
    expect(html).toContain('property="og:image"');
    expect(html).toContain("/careerlens/docs/assets/social-preview.png");
    expect(html).toContain('property="og:title"');
    expect(html).toContain('name="twitter:card"');
  }
});

test("exported pages carry unique titles and the rail offsets only the product content", async ({ page, request }) => {
  const pages: [string, string][] = [
    ["/", "CareerLens · 从证据到职业决策"],
    ["/workspace/", "职业工作台 · CareerLens"],
    ["/workspace/profile/", "经历与画像 · CareerLens"],
    ["/workspace/jobs/", "岗位匹配 · CareerLens"],
    ["/agent/", "职业 Agent · CareerLens"],
    ["/demo/guide/", "案例闯关 · CareerLens"],
  ];
  for (const [path, title] of pages) {
    const result = await request.get(BASE + path);
    expect(result.ok()).toBeTruthy();
    expect(htmlTitle(await result.text())).toBe(title);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE}/workspace`);
  await expect(page.locator(".product-content")).toBeVisible();
  const metrics = await page.evaluate(() => {
    const content = document.querySelector(".product-content")!.getBoundingClientRect();
    const sidebar = document.querySelector(".site-sidebar")!.getBoundingClientRect();
    return {
      bodyPaddingLeft: getComputedStyle(document.body).paddingLeft,
      contentLeft: content.left,
      sidebarRight: sidebar.right,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
  });
  expect(metrics.bodyPaddingLeft).toBe("0px");
  expect(metrics.contentLeft).toBeCloseTo(metrics.sidebarRight, 0);
  expect(metrics.contentLeft).toBeCloseTo(264, 0);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
});
