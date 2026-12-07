#!/usr/bin/env node
/** Cross-platform static demo build: DEMO_STATIC=1 next build + link patch. */
import { spawnSync } from "node:child_process";

function run(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, ...env },
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// next build handles its own out/ cleanup; run patch + dir mirroring after.
run("pnpm", ["exec", "next", "build"], { DEMO_STATIC: "1" });
run(process.execPath, ["scripts/patch-static-links.mjs", "out"]);
console.log("static demo build complete");
