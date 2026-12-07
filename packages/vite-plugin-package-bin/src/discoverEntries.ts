import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { discoverCandidates, normalizePackageBins } from "./discovery.ts";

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
  ) as Parameters<typeof normalizePackageBins>[0];
  return Object.keys(normalizePackageBins(pkg));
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
    let bins: Set<string> | undefined;
    if (rule.manifest === "bin") {
      bins = required.get(root);
      if (!bins) {
        bins = new Set(readBinNames(root));
        required.set(root, bins);
        matched.set(root, new Set());
      }
    }

    for (const [name, source] of discoverCandidates(rule, root)) {
      if (bins && !bins.has(name)) continue;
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
