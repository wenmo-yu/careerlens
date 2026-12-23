/**
 * Regenerate the public screenshots in docs/assets from the static case demo.
 *
 * The public case is the same export published to GitHub Pages, so these
 * screenshots stay deterministic and need no backend, account or API key.
 *
 * Usage:
 *   pnpm build:static
 *   node scripts/prepare-static-e2e.mjs .static-e2e
 *   python -m http.server 4178 --directory .static-e2e --bind 127.0.0.1
 *   node scripts/capture-docs.mjs
 *
 * Override the demo root with DOCS_BASE when serving elsewhere.
 */
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BASE = process.env.DOCS_BASE ?? "http://127.0.0.1:4178/careerlens/demo-case";
const OUT = fileURLToPath(new URL("../../docs/assets", import.meta.url));

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();
page.on("pageerror", (error) => console.error("[pageerror]", error.message));
await page.emulateMedia({ reducedMotion: "reduce" });

async function go(path) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" }).catch(() => undefined);
  await page.waitForTimeout(700);
}

async function shot(name, path, prepare) {
  await go(path);
  if (prepare) await prepare();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: "jpeg", quality: 88 });
  console.log("saved", name);
}

// ---- public pages ----
await shot("overview", "/");
await shot("demo", "/demo");
await shot("demo-guide", "/demo/guide");
await shot("experiments", "/demo/experiments");
await shot("learn", "/learn");
await shot("architecture", "/architecture");

// ---- case workbench ----
await shot("workbench-overview-ui", "/workspace");
await shot("workspace", "/workspace/profile");
await shot("job-match", "/workspace/jobs?analysis=demo-analysis-01");
await shot("growth", "/workspace/growth");
await shot("materials", "/workspace/materials");
await shot("report", "/workspace?report=demo-report-01");
await shot("copilot", "/workspace/assistant", async () => {
  const seed = page.getByRole("button", { name: "为什么认为我适合 Agent 开发？", exact: true });
  if (await seed.count()) {
    await seed.first().click();
    await page.waitForTimeout(900);
  }
});
await shot("agent-workbench", "/workspace/assistant?mode=task", async () => {
  const seed = page.getByRole("button", { name: "准备 AI Agent 岗位" });
  if (await seed.count()) {
    await seed.first().click();
    await page.waitForTimeout(900);
  }
});

// Detail crop of the profile insights; keep the rail, hide the sticky context bar.
await go("/workspace/profile");
await page.addStyleTag({ content: "header { display: none !important; }" });
const insight = page.locator(".insight-grid").first();
if (await insight.count()) {
  await insight.scrollIntoViewIfNeeded();
  await insight.evaluate((node) => window.scrollTo(
    0,
    Math.max(0, node.getBoundingClientRect().top + window.scrollY - 72),
  ));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/profile.jpg`, type: "jpeg", quality: 90 });
  console.log("saved profile");
}

// ---- desktop-shaped viewport (shared Web/Tauri interface) ----
await page.setViewportSize({ width: 1440, height: 1000 });
await shot("desktop-home", "/");
await shot("desktop-workspace", "/workspace");
await shot("desktop-agent", "/workspace/assistant?mode=task", async () => {
  const seed = page.getByRole("button", { name: "准备 AI Agent 岗位" });
  if (await seed.count()) {
    await seed.first().click();
    await page.waitForTimeout(900);
  }
});

await browser.close();
console.log("done");
