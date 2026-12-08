#!/usr/bin/env node
import { copyFile, mkdir, readdir } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

// GitHub Pages resolves clean URLs via directory indexes. Keep flat files for
// existing static links. Internal hrefs carry basePath at render time.
const outDir = process.argv[2] || "out";

async function listHtml(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === "_next") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await listHtml(path));
    else if (entry.name.endsWith(".html")) files.push(path);
  }
  return files;
}

for (const file of await listHtml(outDir)) {
  const name = basename(file, ".html");
  if (["index", "404", "_not-found"].includes(name)) continue;
  const dir = join(dirname(file), name);
  await mkdir(dir, { recursive: true });
  await copyFile(file, join(dir, "index.html"));
}
console.log("mirrored flat pages into directory indexes");
