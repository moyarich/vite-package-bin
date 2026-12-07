import { globSync, statSync } from "node:fs";
import { basename, extname, resolve } from "node:path";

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

function nameMatcher(template: string): RegExp {
  const parts = template.split(/\[name\]|\{name\}/);
  if (parts.length < 2)
    throw new Error('Source name template must include "[name]" or "{name}"');
  const literal = (value: string) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = parts
    .map(literal)
    .reduce(
      (result, part, index) =>
        index === 0
          ? part
          : result + (index === 1 ? "(.+)" : "(?:\\1)") + part,
      "",
    );
  return new RegExp("^" + pattern + "$", "u");
}

/** Shared file discovery; callers apply their own filtering and validation. */
export function* discoverCandidates(
  rule: { pattern: string; name?: string },
  root: string,
): IterableIterator<[name: string, source: string]> {
  const matcher = nameMatcher(rule.name ?? "[name]");
  for (const file of globSync(rule.pattern, { cwd: root }).sort()) {
    const source = resolve(root, file);
    if (!statSync(source).isFile()) continue;
    const name = matcher.exec(basename(file, extname(file)))?.[1];
    if (name) yield [name, source];
  }
}
