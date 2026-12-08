import { defineConfig, devices } from "@playwright/test";

/**
 * Static public-demo acceptance. Runs against `out/` exported with
 * DEMO_STATIC=1 and served at the real Pages subpath /careerlens/demo-case/.
 * No backend is started on purpose: any /api/v1 or localhost:8000 request is a
 * test failure (see e2e-static/public-demo.spec.ts).
 *
 * Run: pnpm test:static  (builds, patches, prepares, then plays)
 */
export default defineConfig({
  testDir: "./e2e-static",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4178",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    channel: process.env.PW_CHANNEL || undefined,
  },
  webServer: {
    // .static-e2e/careerlens/demo-case is prepared by scripts/test-static.sh
    command: "python -m http.server 4178 --directory .static-e2e --bind 127.0.0.1",
    url: "http://127.0.0.1:4178/careerlens/demo-case/",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
