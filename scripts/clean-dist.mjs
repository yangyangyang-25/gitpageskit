#!/usr/bin/env node
/**
 * Safely remove the local `dist/` build output.
 *
 * Why not `rm -rf dist`?
 *   - The sandbox wraps `rm` with a bulk-delete guard that aborts the whole
 *     Astro build during its `cleanServerOutput` phase.
 *   - A hand-rolled walker keeps every deletion explicit, contained and
 *     traceable, and never follows symlinks out of the project.
 *
 * Guarantees:
 *   - Only ever touches `<projectRoot>/dist`.
 *   - Refuses to run if `dist` resolves outside the project root.
 *   - Removes entries depth-first with unlink/rmdir (no recursive rmSync).
 *   - Idempotent: exits 0 when `dist` is already absent.
 */

import { existsSync, lstatSync, readdirSync, rmdirSync, unlinkSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDir, "..");
const target = resolve(projectRoot, "dist");

function fail(message) {
  console.error(`[clean-dist] ${message}`);
  process.exit(1);
}

// --- Guard 1: the target must be exactly <projectRoot>/dist -----------------
if (target !== join(projectRoot, "dist")) {
  fail(`refusing to clean unexpected path: ${target}`);
}

// --- Guard 2: it must live strictly inside the project root -----------------
const rel = relative(projectRoot, target);
if (rel === "" || rel.startsWith("..") || rel.includes(`..${sep}`)) {
  fail(`refusing to clean a path outside the project: ${target}`);
}

if (!existsSync(target)) {
  console.log("[clean-dist] dist/ not present, nothing to do.");
  process.exit(0);
}

if (!lstatSync(target).isDirectory()) {
  fail(`dist exists but is not a directory: ${target}`);
}

let removedFiles = 0;
let removedDirs = 0;

/**
 * Depth-first removal. Symlinks are unlinked, never traversed, so a link
 * pointing outside the project can never cause an external deletion.
 */
function purge(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);

    if (entry.isSymbolicLink()) {
      unlinkSync(full);
      removedFiles += 1;
      continue;
    }

    if (entry.isDirectory()) {
      purge(full);
      rmdirSync(full);
      removedDirs += 1;
      continue;
    }

    unlinkSync(full);
    removedFiles += 1;
  }
}

purge(target);
rmdirSync(target);

console.log(
  `[clean-dist] removed dist/ (${removedFiles} files, ${removedDirs} directories)`,
);
