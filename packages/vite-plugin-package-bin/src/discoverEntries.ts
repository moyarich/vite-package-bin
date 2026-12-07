import { globSync, readFileSync, statSync } from "node:fs";
import { basename, extname, resolve } from "node:path";

export interface EntryOptions {
  pattern: string;
  /** Source basename template, without extension (default: [name]). */
  name?: string;
  /** Restrict discovery to commands declared in package.json#bin. */
  manifest?: "bin";
  root?: string;
}

type EntryRule = string | EntryOptions;

function readBinNames(root: string): string[] {
  const pkg = JSON.parse(
    readFileSync(resolve(root, "package.json"), "utf8"),
  ) as { name?: string; bin?: string | Record<string, string> };
  if (typeof pkg.bin === "string") {
    const name = pkg.name?.split("/").at(-1);
    if (!name)
      throw new Error("package.json#name is required for a string bin");
    return [name];
  }
  return Object.keys(pkg.bin ?? {}).sort();
}

function nameMatcher(template: string): RegExp {
  // Accept the existing packageBin spelling as well as Vite-style [name].
  const parts = template.split(/\[name\]|\{name\}/);
  if (parts.length < 2)
    throw new Error('Source name template must include "[name]"');
  const literal = (value: string) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    "^" +
      parts.map(literal).reduce((pattern, part, index) =>
        index === 0 ? part : pattern + (index === 1 ? "(.+)" : "(?:\\1)") + part,
      "") +
      "$",
    "u",
  );
}

/**
 * Discover named source entries for Vite's native bundler input.
 * Manifest constraints are checked across all rules for the same root.
 */
export function discoverEntries(
  options: EntryRule | EntryRule[],
  defaults: Partial<Omit<EntryOptions, "pattern">> = {},
): Record<string, string> {
  const rules = (Array.isArray(options) ? options : [options]).map((rule) => ({
    ...defaults,
    ...(typeof rule === "string" ? { pattern: rule } : rule),
  }));
  const entries = new Map<string, string>();
  const required = new Map<string, Set<string>>();
  const matched = new Map<string, Set<string>>();

  for (const rule of rules) {
    const root = resolve(rule.root ?? ".");
    const matcher = nameMatcher(rule.name ?? "[name]");
    let bins: Set<string> | undefined;
    if (rule.manifest === "bin") {
      bins = required.get(root);
      if (!bins) {
        bins = new Set(readBinNames(root));
        required.set(root, bins);
        matched.set(root, new Set());
      }
    }

    for (const file of globSync(rule.pattern, { cwd: root }).sort()) {
      const source = resolve(root, file);
      if (!statSync(source).isFile()) continue;
      const stem = basename(file, extname(file));
      const name = matcher.exec(stem)?.[1];
      if (!name || (bins && !bins.has(name))) continue;
      const previous = entries.get(name);
      if (previous && previous !== source)
        throw new Error(
          `Duplicate entry "${name}": ${previous}, ${source}`,
        );
      entries.set(name, source);
      if (bins) matched.get(root)?.add(name);
    }
  }

  for (const [root, names] of required) {
    for (const name of names) {
      if (!matched.get(root)?.has(name))
        throw new Error(`No source entry matched package bin "${name}" in ${root}`);
    }
  }

  return Object.fromEntries(entries);
}
