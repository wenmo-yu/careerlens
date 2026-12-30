import { expect, test, type Page } from "@playwright/test";

/**
 * Visual-regression guard for the Warm Obsidian shell.
 *
 * The product rail is a fixed sidebar; only `.product-content` may be offset
 * by `--rail`. A previous regression put the offset on `<body>` as well, which
 * shifted every workbench pane 264px right and overlapped the top bar at
 * 1024px. These assertions pin the geometry at the desktop widths we support.
 */

const VIEWPORTS = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
];

async function attachWorkspaceUser(page: Page) {
  const workspaceUser = `e2e-${crypto.randomUUID()}`;
  await page.addInitScript((id) => {
    const key = "careerlens-local-workspace";
    if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, id);
  }, workspaceUser);
}

test.describe("desktop layout invariants", () => {
  test.beforeEach(async ({ page }) => {
    await attachWorkspaceUser(page);
  });

  for (const viewport of VIEWPORTS) {
    test(`workbench content follows the rail without overflow at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/workspace");
      await expect(page.getByRole("heading", { level: 1, name: "职业工作台" })).toBeVisible();

      const metrics = await page.evaluate(() => {
        const content = document.querySelector(".product-content")!.getBoundingClientRect();
        const sidebar = document.querySelector(".site-sidebar")!.getBoundingClientRect();
        const header = document.querySelector("header")!.getBoundingClientRect();
        const crumb = document.querySelector("header > div")!.getBoundingClientRect();
        const search = document.querySelector("header button")!.getBoundingClientRect();
        const collapseIcon = document.querySelector("#nav-collapse svg")!.getBoundingClientRect();
        return {
          bodyPaddingLeft: getComputedStyle(document.body).paddingLeft,
          contentLeft: content.left,
          sidebarRight: sidebar.right,
          collapseIconWidth: collapseIcon.width,
          viewportWidth: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          headerTop: header.top,
          headerHeight: header.height,
          crumbRight: crumb.right,
          searchLeft: search.left,
          searchRight: search.right,
          searchTop: search.top,
          searchBottom: search.bottom,
        };
      });

      // The body must never carry the rail offset; only `.product-content` does.
      expect(metrics.bodyPaddingLeft).toBe("0px");
      expect(metrics.contentLeft).toBeCloseTo(264, 0);
      expect(metrics.sidebarRight).toBeCloseTo(264, 0);
      // Collapse button icon must not be crushed to 0px by the legacy button padding.
      expect(metrics.collapseIconWidth).toBeGreaterThanOrEqual(12);
      // No horizontal scrollbar and the sticky top bar stays inside the viewport.
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
      expect(metrics.searchRight).toBeLessThanOrEqual(metrics.viewportWidth);
      expect(metrics.searchTop).toBeGreaterThanOrEqual(metrics.headerTop);
      expect(metrics.searchBottom).toBeLessThanOrEqual(metrics.headerTop + metrics.headerHeight);
      // Breadcrumb and search trigger must not overlap.
      expect(metrics.crumbRight).toBeLessThanOrEqual(metrics.searchLeft);
    });
  }

  test("collapsing the rail returns the content to the left edge", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/workspace");
    await page.getByRole("button", { name: "收起导航" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-nav", "collapsed");
    await expect(page.getByRole("button", { name: "展开导航", exact: true })).toBeVisible();

    const collapsed = await page.evaluate(() => ({
      contentLeft: document.querySelector(".product-content")!.getBoundingClientRect().left,
      bodyPaddingLeft: getComputedStyle(document.body).paddingLeft,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      crumbRight: document.querySelector("header > div")!.getBoundingClientRect().right,
      searchLeft: document.querySelector("header button")!.getBoundingClientRect().left,
    }));
    expect(collapsed.bodyPaddingLeft).toBe("0px");
    expect(collapsed.contentLeft).toBe(0);
    expect(collapsed.scrollWidth).toBeLessThanOrEqual(collapsed.clientWidth);
    expect(collapsed.crumbRight).toBeLessThanOrEqual(collapsed.searchLeft);

    await page.getByRole("button", { name: "展开导航", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-nav", "expanded");
    await expect.poll(() => page.evaluate(
      () => document.querySelector(".product-content")!.getBoundingClientRect().left,
    )).toBeCloseTo(264, 0);
  });

  test("marketing pages are not shifted by the product rail", async ({ page }) => {
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toContainText("职业成长");
      const metrics = await page.evaluate(() => ({
        bodyPaddingLeft: getComputedStyle(document.body).paddingLeft,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(metrics.bodyPaddingLeft).toBe("0px");
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
    }
  });

  test("each pane exposes one h1 and updates the document title without reload", async ({ page }) => {
    await page.goto("/workspace");
    await expect(page).toHaveTitle("职业工作台 · CareerLens");
    await expect(page.getByRole("heading", { level: 1, name: "职业工作台" })).toBeVisible();

    await page.getByRole("navigation", { name: "职业工作区" })
      .getByRole("link", { name: "求职与岗位", exact: true }).click();
    await expect(page).toHaveTitle("岗位匹配 · CareerLens");
    await expect(page.getByRole("heading", { level: 1, name: "岗位逐项匹配" })).toBeVisible();

    await page.getByRole("navigation", { name: "求职与岗位", exact: true })
      .getByRole("link", { name: "投递跟进", exact: true }).click();
    await expect(page).toHaveTitle("投递跟进 · CareerLens");
    await expect(page.getByRole("heading", { level: 1, name: "投递跟进" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  });

  test("checkbox labels are single rows and story inputs have accessible names", async ({ page }) => {
    await page.goto("/workspace/materials");
    const label = page.locator('label:has(> input[type="checkbox"])').first();
    await label.waitFor({ state: "visible" });
    const row = await label.evaluate((node) => {
      const style = getComputedStyle(node);
      const input = node.querySelector("input")!.getBoundingClientRect();
      const text = node.getBoundingClientRect();
      return {
        direction: style.flexDirection,
        inputRight: input.right,
        labelRight: text.right,
        labelHeight: text.height,
        inputHeight: input.height,
      };
    });
    expect(row.direction).toBe("row");
    expect(row.inputRight).toBeLessThanOrEqual(row.labelRight);
    expect(row.labelHeight).toBeLessThan(Math.max(row.inputHeight * 2, 48));

    await page.goto("/workspace/profile");
    await page.getByRole("button", { name: "03 展示与故事" }).click();
    await expect(page.getByLabel("故事标题")).toBeVisible();
    await expect(page.getByLabel("我做了什么")).toBeVisible();
    await expect(page.getByLabel("Evidence ID（可选）")).toBeVisible();
  });

  test("reduced motion keeps BlurText headlines visible", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toBeVisible();
    const chunk = heading.locator("span.inline-block").first();
    await expect(chunk).toBeVisible();
    await expect.poll(() => chunk.evaluate((node) => getComputedStyle(node).opacity)).toBe("1");
  });
});
