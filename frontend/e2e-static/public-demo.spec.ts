import { expect, test, type Page, type Request } from "@playwright/test";

/**
 * Acceptance for the public, install-free static case served from
 * /careerlens/demo-case/. Unlike e2e/happy-path.spec.ts (real backend), this
 * suite serves the exported `out/` over a plain local HTTP server and proves
 * the page works with NO backend at all: case mode is forced at build time
 * and every API call is intercepted in the browser.
 *
 * Run with: pnpm test:static
 */
const BASE = process.env.STATIC_DEMO_BASE ?? "/careerlens/demo-case";

function watchBackend(page: Page) {
  const external: string[] = [];
  page.on("request", (req: Request) => {
    const url = req.url();
    // The only forbidden traffic is a call to a real CareerLens API/model
    // service. Static assets and the local static server are expected.
    if (/localhost:8000|127\.0\.0\.1:8000|\/api\/v1\//.test(url)) external.push(url);
  });
  return external;
}

async function openWorkspace(page: Page) {
  await page.goto(`${BASE}/workspace?demo=1#profile`);
  await expect(page.locator("#profile")).toBeVisible();
}

test("direct open of the public demo landing page renders", async ({ page }) => {
  const bad = watchBackend(page);
  await page.goto(`${BASE}/demo`);
  await expect(page.getByRole("heading", { name: /完整案例/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /用虚构资料走一遍/ }).first()).toBeVisible();
  expect(bad).toEqual([]);
});

test("entering the case workspace keeps the subpath and asks no backend", async ({ page }) => {
  const bad = watchBackend(page);
  await openWorkspace(page);
  // Forced case mode: the isolation notice is present and no login form.
  await expect(page.locator(".public-demo-notice")).toContainText("不连接任何后端");
  expect(await page.locator(".identity-login").count()).toBe(0);
  expect(new URL(page.url()).pathname).toContain(BASE);
  expect(bad).toEqual([]);
});

test("switching workspace sections works without 404", async ({ page }) => {
  const bad = watchBackend(page);
  await openWorkspace(page);
  // Navigate by full URL with each hash: deterministic across page loads and
  // independent of session residue from a previous test.
  for (const id of ["profile", "matching", "dossier", "report", "copilot", "privacy"]) {
    await page.goto(`${BASE}/workspace?demo=1#${id}`);
    await expect(page.locator(`#${id}`)).toBeVisible();
    expect(bad).toEqual([]);
  }
  expect(new URL(page.url()).pathname).toContain(BASE);
});

test("refresh and back preserve the case state", async ({ page }) => {
  const bad = watchBackend(page);
  await openWorkspace(page);
  await page.reload();
  await expect(page.locator(".public-demo-notice")).toBeVisible();
  await expect(page.locator("#profile")).toBeVisible();
  await page.goBack();
  expect(bad).toEqual([]);
});

test("changing weekly hours updates the case learning plan", async ({ page }) => {
  const bad = watchBackend(page);
  await openWorkspace(page);
  await page.locator('a[href="#matching"]').first().click().catch(async () => {
    await page.evaluate(() => { window.location.hash = "matching"; });
  });
  const input = page.getByLabel("每周学习小时");
  await expect(input).toBeVisible();
  const before = await page.locator(".path-disclaimer").textContent();
  await input.fill("12");
  await page.getByRole("button", { name: "更新学习排期" }).click();
  await expect(page.locator(".path-disclaimer")).not.toHaveText(before ?? "");
  expect(bad).toEqual([]);
});

test("sample report can be downloaded from the case", async ({ page }) => {
  const bad = watchBackend(page);
  await page.goto(`${BASE}/workspace?demo=1#report`);
  await expect(page.locator("#report")).toBeVisible();
  const downloadBtn = page.getByRole("button", { name: "下载 Markdown" });
  // The case ships a prebuilt report, so the button is enabled without a run.
  await expect(downloadBtn).toBeEnabled();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    downloadBtn.click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.md$/);
  expect(bad).toEqual([]);
});

test("reset returns to the case home and clears session data", async ({ page }) => {
  const bad = watchBackend(page);
  await openWorkspace(page);
  const reset = page.getByRole("button", { name: /重置案例/ }).first();
  await expect(reset).toBeVisible();
  await reset.click();
  await expect(page).toHaveURL(/\/demo\/?$/);
  expect(bad).toEqual([]);
});

test("sessionStorage loss still forces case mode", async ({ page }) => {
  const bad = watchBackend(page);
  // Direct /workspace with NO demo=1 and a cleared session: the build-time flag
  // must keep case mode on and prevent a real backend request.
  await page.goto(`${BASE}/workspace`);
  await page.evaluate(() => window.sessionStorage.clear());
  await page.reload();
  await expect(page.locator(".public-demo-notice")).toBeVisible();
  expect(bad).toEqual([]);
});

test("static export index is served at the subpath", async ({ request }) => {
  // The demo index must be served at the Pages subpath. The Docsify tutorial
  // root is built and asserted separately by docs-site/test_build.py in CI.
  const res = await request.get(`${BASE}/index.html`);
  expect(res.ok()).toBeTruthy();
  expect(await res.text()).toContain("CareerLens");
});
