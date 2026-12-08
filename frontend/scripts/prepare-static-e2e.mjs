#!/usr/bin/env node
/**
 * Mirror the static export into a directory layout that matches GitHub Pages:
 *   <root>/careerlens/demo-case/<exported files>
 * so a plain static server reproduces the real subpath URLs used by e2e-static.
 *
 * Usage: node scripts/prepare-static-e2e.mjs <root-dir>
 */
import { cp, mkdir } from "node:fs/promises";
import { join } from "node:path";

const root = process.argv[2] || ".static-e2e";
const target = join(root, "careerlens", "demo-case");
// Overlay-copy instead of rm -rf: works under sandboxes that block bulk delete,
// and the export layout is stable so stale files do not affect acceptance.
await mkdir(target, { recursive: true });
await cp("out", target, { recursive: true, force: true });
console.log(`prepared ${target}`);
