import { resolve } from "node:path";
import { discoverCandidates } from "./discovery.ts";

export interface EntryOptions {
  pattern: string;
  /** Glob or regex with one capture group, applied to the basename without its extension. */
  name?: string | RegExp;
  root?: string;
}

/** Discover named source entries without reading a package manifest. */
export function discoverEntries(
  options: EntryOptions | EntryOptions[],
): Record<string, string> {
  const entries = new Map<string, string>();
  for (const rule of Array.isArray(options) ? options : [options]) {
    const root = resolve(rule.root ?? ".");
    for (const [name, source] of discoverCandidates(rule, root)) {
      const previous = entries.get(name);
      if (previous && previous !== source)
        throw new Error(`Duplicate entry "${name}": ${previous}, ${source}`);
      entries.set(name, source);
    }
  }
  return Object.fromEntries(entries);
}
