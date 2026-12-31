import { expect, test } from "@playwright/test";

const BASE = process.env.STATIC_DEMO_BASE ?? "/careerlens/demo-case";

test("theme preference switches, persists, and offers system sync", async ({ page }) => {
  await page.goto(`${BASE}/demo/`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.getByRole("button", { name: "切换浅色外观" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("careerlens:theme"))).toBe("light");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  await page.goto(`${BASE}/settings/`);
  await expect(page.getByRole("button", { name: "浅色 · 暖纸白" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "跟随系统" }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("careerlens:theme"))).toBe("system");

  await page.getByRole("button", { name: "深色 · 暖墨黑" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.getByRole("button", { name: "切换浅色外观" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "切换深色外观" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("workspace keeps the deliberately dark matching section in light theme", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("careerlens:theme", "light"));
  await page.goto(`${BASE}/workspace/jobs?demo=1`);
  await page.waitForTimeout(2000);
  const darkSectionBg = await page.evaluate(() => {
    const section = document.querySelector(".workspace.dark-section");
    if (!section) return null;
    // 局部深色作用域内 --bg 仍应为暖墨黑，而不是浅纸色
    return getComputedStyle(section).backgroundColor;
  });
  expect(darkSectionBg).toBe("rgb(11, 10, 8)");
});
