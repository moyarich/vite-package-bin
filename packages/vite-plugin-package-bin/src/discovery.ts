import { globSync, statSync } from "node:fs";
import { parse, resolve } from "node:path";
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

/** Shared file discovery; callers apply their own filtering and validation. */
export function* discoverCandidates(
  rule: { pattern: string; name?: string | RegExp },
  root: string,
): IterableIterator<[name: string, source: string]> {
  const matcher = typeof rule.name === "string"
    ? picomatch.makeRe(rule.name, { capture: true, dot: true })
    : rule.name && new RegExp(rule.name.source, rule.name.flags.replace(/[gy]/g, ""));
  for (const file of globSync(rule.pattern, { cwd: root }).sort()) {
    const source = resolve(root, file);
    if (!statSync(source).isFile()) continue;
    const { name: stem } = parse(file);
    const match = matcher
      ? picomatch.test(stem, matcher, { capture: true }).match
      : [stem, stem];
    if (!match) continue;
    if (!Array.isArray(match) || match.length !== 2)
      throw new Error("Entry name pattern must produce exactly one capture group");
    if (match[1]) yield [match[1], source];
  }
}
