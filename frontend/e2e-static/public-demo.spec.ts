import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const BASE = process.env.STATIC_DEMO_BASE ?? "/careerlens/demo-case";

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
  await page.getByRole("button", { name: "保存案例排期" }).click();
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
  await expect(page.getByRole("main").getByText("准备 AI 应用开发实习", { exact: true })).toBeVisible();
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

test("all six guided steps remain navigable at phone size", async ({ page }) => {
  const problems = watchCase(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/demo/guide`);
  await page.getByRole("link", { name: "开始案例引导" }).focus();
  await page.keyboard.press("Enter");
  const guide = page.getByRole("region", { name: "案例进度" });
  for (let i = 1; i <= 6; i++) {
    await expect(guide).toContainText(`案例引导 ${i} / 6`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    if (i === 3) {
      const actions = page.getByRole("region", { name: "长期职业目标" }).getByRole("button", { name: /编辑目标|删除目标/ });
      for (const button of await actions.all()) expect((await button.boundingBox())?.width).toBeGreaterThanOrEqual(70);
    }
    if (i < 6) await guide.getByRole("button", { name: /^下一步/ }).click();
  }
  await guide.getByRole("link", { name: "完成案例", exact: true }).click();
  await page.getByRole("link", { name: "进入开发学习中心", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("自己的作品");
  await expect(page.getByRole("link", { name: "查看 A1–A8 任务" })).toHaveAttribute("href", /个人作品\/改造任务库$/);
  expect(problems).toEqual([]);
});

test("static export serves the root and domain directory indexes", async ({ request }) => {
  for (const path of ["/index.html", "/workspace/growth/", "/demo/guide/", "/workspace/materials/"]) {
    const result = await request.get(BASE + path);
    expect(result.ok()).toBeTruthy();
    expect(await result.text()).toContain("CareerLens");
  }
});
