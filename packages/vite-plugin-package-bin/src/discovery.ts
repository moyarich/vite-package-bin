import { globSync, statSync } from "node:fs";
import { basename, extname, resolve } from "node:path";
import picomatch from "picomatch";

export type PackageBins = Record<string, string>;

export function normalizePackageBins(pkg: {
  name?: string;
  bin?: string | PackageBins;
}): PackageBins {
  if (typeof pkg.bin === "string") {
    const name = pkg.name?.split("/").at(-1);
    if (!name)
      throw new Error("package.json#name is required for a string bin");
    return { [name]: pkg.bin };
  }
  return Object.fromEntries(
    Object.entries(pkg.bin ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  );
}

function nameMatcher(pattern: string | RegExp): RegExp {
  return typeof pattern === "string"
    ? picomatch.makeRe(pattern, { capture: true, dot: true })
    : new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ""));
}

/** Shared file discovery; callers apply their own filtering and validation. */
export function* discoverCandidates(
  rule: { pattern: string; name?: string | RegExp },
  root: string,
): IterableIterator<[name: string, source: string]> {
  const matcher = rule.name === undefined ? undefined : nameMatcher(rule.name);
  for (const file of globSync(rule.pattern, { cwd: root }).sort()) {
    const source = resolve(root, file);
    if (!statSync(source).isFile()) continue;
    const stem = basename(file, extname(file));
    if (!matcher) {
      yield [stem, source];
      continue;
    }
    const match = matcher.exec(stem);
    if (!match) continue;
    if (match.length !== 2)
      throw new Error("Entry name pattern must produce exactly one capture group");
    if (match[1]) yield [match[1], source];
  }
}
