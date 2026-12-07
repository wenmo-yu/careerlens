#!/usr/bin/env node
/**
 * Add the GitHub Pages subpath to hard-coded absolute links in the static
 * export. Next.js basePath already rewrites <Link> and asset URLs, but plain
 * <a href="/workspace"> anchors are emitted verbatim. This script only touches
 * root-relative href attributes inside the exported HTML, and is idempotent.
 *
 * The basePath is fixed to match next.config.ts so local and CI builds behave
 * identically and no shell path-conversion can corrupt the value.
 *
 * Usage: node scripts/patch-static-links.mjs [outDir]
 */
import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const BASE_PATH = "/careerlens/demo-case";
const PREFIX = `${BASE_PATH}/`;
const outDir = process.argv[2] || "out";

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else if (entry.name.endsWith(".html")) files.push(full);
  }
  return files;
}

let patched = 0;
for (const file of await walk(outDir)) {
  const html = await readFile(file, "utf8");
  const next = html.replace(/href="\/([^"]*)"/g, (match, rest) => {
    // Already prefixed, protocol-relative //host, or an external URL.
    if (rest.startsWith("careerlens/demo-case/") || rest === "careerlens/demo-case") return match;
    if (rest.startsWith("/")) return match;
    return `href="${PREFIX}${rest}"`;
  });
  if (next !== html) {
    await writeFile(file, next, "utf8");
    patched += 1;
  }
}
console.log(`patched ${patched} html file(s) with basePath ${BASE_PATH}`);

// React bakes page-route strings into JS bundles (href props and a single
// window.location.assign in demo mode). Patch only the known page routes;
// API paths (/career-goals, /evidence, ...) must stay untouched because the
// browser-side case interceptor matches them by their original path.
const PAGE_ROUTES = ["workspace", "agent", "demo", "settings", "start", "architecture"];
const routePattern = new RegExp(`"/(${PAGE_ROUTES.join("|")})(?=[?"#])`, "g");
// Next's built-in error boundary "Back" button uses window.location.href="/";
// on a Pages project site that would leave the /careerlens/demo-case/ subtree.
const rootHrefPattern = /window\.location\.href="\/"/g;
let jsPatched = 0;
async function walkJs(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await walkJs(full);
    else if (entry.name.endsWith(".js")) {
      const js = await readFile(full, "utf8");
      const nextJs = js
        .replace(routePattern, `"${BASE_PATH}/$1`)
        .replace(rootHrefPattern, `window.location.href="${BASE_PATH}/"`);
      if (nextJs !== js) {
        await writeFile(full, nextJs, "utf8");
        jsPatched += 1;
      }
    }
  }
}
await walkJs(join(outDir, "_next"));
console.log(`patched ${jsPatched} js chunk(s) with page-route basePath`);

// Next 16 emits flat files (demo.html, workspace.html, ...). GitHub Pages
// serves "/demo" only from demo/index.html, so mirror each flat page into a
// directory index. index.html and 404.html stay at the root.
for (const name of await readdir(outDir)) {
  if (!name.endsWith(".html") || name === "index.html" || name === "404.html") continue;
  const dir = join(outDir, name.slice(0, -".html".length));
  await mkdir(dir, { recursive: true });
  await copyFile(join(outDir, name), join(dir, "index.html"));
}
console.log("mirrored flat pages into directory indexes");
