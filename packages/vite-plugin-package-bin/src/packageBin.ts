import {
  chmod,
  copyFile,
  mkdir,
  readFile,
  rm,
  stat,
} from "node:fs/promises";
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  relative,
  resolve,
  sep,
} from "node:path";

import type { InlineConfig, Plugin, ResolvedConfig } from "vite";
import { build } from "vite";
import {
  discoverCandidates,
  normalizePackageBins,
  type PackageBins,
} from "./discovery.ts";

export interface PackageBinEntry {
  pattern: string;
  bin?: string;
  /** Source basename template, without extension (default: [name]). */
  name?: string;
}

export interface PackageBinOptions {
  entries?: PackageBinEntry | PackageBinEntry[];
  /** Exact source paths indexed by package.json bin command name. */
  sources?: Record<string, string>;
  /** Clean the configured output directory before building (default: false). */
  emptyOutDir?: boolean;
  outDir?: string;
  target?: string;
  sourcemap?: boolean;
  minify?: boolean;
  external?: Array<string | RegExp>;
  /** Validate every declared bin entry after building (default: true). */
  validate?: boolean;
}

export interface StandaloneCliBuild {
  name: string;
  config: InlineConfig;
}

const managedBinExtensions = new Set([".js", ".mjs", ".cjs", ".sh"]);

const defaultEntries: PackageBinEntry[] = [
  { pattern: "src/**/*.ts" },
  { pattern: "src/cli/**/*.sh", bin: "./bin/[name].sh" },
];

export async function readManagedPackageBins(
  root: string,
): Promise<PackageBins> {
  return normalizePackageBins(
    JSON.parse(await readFile(resolve(root, "package.json"), "utf8")) as
      Parameters<typeof normalizePackageBins>[0],
  );
}

export async function discoverCliEntries(
  entryOptions: PackageBinOptions["entries"] = defaultEntries,
  root = process.cwd(),
  bins?: PackageBins,
  defaultBinPattern = "./bin/[name].mjs",
  sources: Record<string, string> = {},
): Promise<Record<string, string>> {
  return resolveCliEntries(entryOptions, root, bins ?? (await readManagedPackageBins(root)), defaultBinPattern, sources, false);
}

async function resolveCliEntries(
  entryOptions: NonNullable<PackageBinOptions["entries"]>,
  root: string,
  managedBins: PackageBins,
  defaultBinPattern: string | null,
  sources: Record<string, string>,
  partial: boolean,
): Promise<Record<string, string>> {
  const entryRules = (
    Array.isArray(entryOptions) ? entryOptions : [entryOptions]
  ).map((entry) => ({ bin: defaultBinPattern, ...entry }));
  const candidates = new Map<string, string[]>();
  for (const [name, source] of Object.entries(sources)) {
    if (!Object.hasOwn(managedBins, name)) {
      throw new Error(
        `Source mapping "${name}" is not declared in package.json#bin`,
      );
    }
    const sourcePath = resolve(root, source);
    if (!withinRoot(root, sourcePath))
      throw new Error(`Source path escapes package root: ${source}`);
    if (!(await stat(sourcePath).catch(() => null))?.isFile()) {
      throw new Error(`CLI source not found: ${source}`);
    }
    candidates.set(name, [sourcePath]);
  }
  for (const entryRule of entryRules) {
    if (entryRule.bin?.includes("{name}")) {
      throw new Error('Bin destination templates use "[name]", not "{name}"');
    }
    for (const [name, source] of discoverCandidates(entryRule, root)) {
      if (!Object.hasOwn(managedBins, name) || Object.hasOwn(sources, name))
        continue;
      const expectedBin = entryRule.bin?.replaceAll("[name]", () => name);
      if (expectedBin && resolve(root, managedBins[name]) !== resolve(root, expectedBin))
        continue;
      if ((extname(source) === ".sh") !== (extname(managedBins[name]) === ".sh"))
        continue;
      const matches = candidates.get(name) ?? [];
      matches.push(source);
      candidates.set(name, matches);
    }
  }
  const entries = new Map<string, string>();
  for (const name of Object.keys(managedBins)) {
    const matches = [...new Set(candidates.get(name) ?? [])];
    if (matches.length === 0) {
      if (partial) continue;
      throw new Error(`No source entry matched package bin "${name}"`);
    }
    if (matches.length > 1) {
      throw new Error(
        [
          `Package bin source collision for "${name}".`,
          ...matches.map((match) => `  - ${match}`),
          "",
          "Each package bin must resolve to exactly one source file.",
          'Narrow packageBin({ entries: { pattern: "..." } }) to the directory containing executable entry points.',
          'For example: entries: { pattern: "src/cli/**/*.ts" }',
        ].join("\n"),
      );
    }
    entries.set(name, matches[0]);
  }
  return Object.fromEntries(entries);
}

function withinRoot(root: string, path: string): boolean {
  const rel = relative(resolve(root), resolve(path));
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function destinationFor(root: string, destination: string): string {
  const path = resolve(root, destination);
  if (!withinRoot(root, path) || resolve(root) === path) {
    throw new Error(`Invalid package bin destination: ${destination}`);
  }
  return path;
}

export async function validatePackageBins(
  bins: PackageBins,
  root = process.cwd(),
): Promise<void> {
  for (const [name, destination] of Object.entries(bins)) {
    const path = destinationFor(root, destination);
    const info = await stat(path).catch(() => null);
    if (!info?.isFile())
      throw new Error(`Package bin "${name}" missing: ${destination}`);
    if (!(info.mode & 0o111))
      throw new Error(
        `Package bin "${name}" is not executable: ${destination}`,
      );
    const source = await readFile(path, "utf8");
    if (!source.startsWith("#!"))
      throw new Error(`Package bin "${name}" has no shebang: ${destination}`);
  }
}

export function standaloneCliBuilds(
  entries: Record<string, string>,
  options: Omit<PackageBinOptions, "entries" | "emptyOutDir"> = {},
  root = process.cwd(),
  bins?: PackageBins,
): StandaloneCliBuild[] {
  const {
    outDir = "bin",
    target = "node24",
    sourcemap = false,
    minify = false,
    external = [],
  } = options;
  return Object.entries(entries).map(([name, entry]) => {
    const destination = bins?.[name] ?? `./${outDir}/${name}.mjs`;
    const output = destinationFor(root, destination);
    if (
      !managedBinExtensions.has(extname(output)) ||
      extname(output) === ".sh"
    ) {
      throw new Error(
        `Node CLI "${name}" needs a .js, .mjs or .cjs bin destination`,
      );
    }
    return {
      name,
      config: {
        root,
        configFile: false,
        build: {
          target,
          outDir: dirname(output),
          emptyOutDir: false,
          sourcemap,
          minify,
          lib: {
            entry,
            formats: [extname(output) === ".cjs" ? "cjs" : "es"],
            fileName: () => basename(output),
          },
          rollupOptions: {
            external: [/^node:/, ...external],
            output: {
              async banner() {
                const source = await readFile(entry, "utf8");
                return source.startsWith("#!") ? "" : "#!/usr/bin/env node";
              },
              entryFileNames: basename(output),
              codeSplitting: false,
            },
          },
        },
      },
    };
  });
}

/**
 * Copies shell CLI sources to their package bin destinations and makes them
 * executable without passing them through Vite.
 */
export async function copyShellCliEntries(
  entries: Record<string, string>,
  bins: PackageBins,
  root = process.cwd(),
): Promise<void> {
  for (const [name, entry] of Object.entries(entries)) {
    const destination = bins[name];
    if (!destination) continue;
    const outputPath = destinationFor(root, destination);
    await mkdir(dirname(outputPath), { recursive: true });
    await copyFile(entry, outputPath);
    await chmod(outputPath, 0o755);
  }
}

/**
 * Vite plugin that builds Node.js package bins as independent executables and
 * copies shell package bins as executable scripts.
 */
export function packageBin(
  options: PackageBinOptions | PackageBinOptions[] = {},
): Plugin {
  const configurations = Array.isArray(options) ? options : [options];
  if (!configurations.length) throw new Error("Provide at least one packageBin configuration");
  const virtualEntry = "\0vite-plugin-package-bin";
  let resolvedConfig: ResolvedConfig;
  return {
    name: "vite-plugin-package-bin",
    enforce: "pre",
    config() {
      return {
        build: {
          write: false,
          emptyOutDir: false,
          rollupOptions: {
            input: virtualEntry,
            onwarn(warning, warn) {
              if (
                warning.code === "EMPTY_BUNDLE" &&
                warning.message.includes("vite-plugin-package-bin")
              )
                return;
              warn(warning);
            },
          },
        },
      };
    },
    resolveId(id) {
      if (id === virtualEntry) return virtualEntry;
    },
    load(id) {
      if (id === virtualEntry) return "export {}";
    },
    configResolved(config) {
      resolvedConfig = config;
    },
    async buildStart() {
      const root = resolvedConfig.root;
      const bins = await readManagedPackageBins(root);
      if (!Object.keys(bins).length)
        throw new Error("No managed package bins were found");

      const owners = new Map<string, number>();
      const destinations = new Map<string, { source: string; group: number }>();
      const explicitOwners = new Map<string, number>();
      const cleanup = new Set<string>();
      const plans: Array<{
        options: PackageBinOptions;
        bins: PackageBins;
        shellEntries: Record<string, string>;
        builds: StandaloneCliBuild[];
      }> = [];
      for (const [index, options] of configurations.entries()) {
        for (const name of Object.keys(options.sources ?? {})) {
          if (explicitOwners.has(name))
            throw new Error(`Package bin "${name}" has multiple explicit configurations`);
          explicitOwners.set(name, index);
        }
      }
      for (const [index, options] of configurations.entries()) {
        const outputRoot = options.outDir
          ? destinationFor(root, options.outDir)
          : undefined;
        if (options.emptyOutDir && !outputRoot)
          throw new Error("emptyOutDir requires an explicit outDir");
        const scopedBins = Object.fromEntries(
          Object.entries(bins).filter(([name, destination]) => {
            if (explicitOwners.has(name) && explicitOwners.get(name) !== index)
              return false;
            if (!outputRoot || configurations.length === 1) return true;
            const path = destinationFor(root, destination);
            return path !== outputRoot && withinRoot(outputRoot, path);
          }),
        );
        const entryOptions = options.entries ?? [
          { pattern: "src/**/*.ts" },
          { pattern: "src/cli/**/*.sh" },
        ];
        const entries = await resolveCliEntries(
          entryOptions,
          root,
          scopedBins,
          null,
          options.sources ?? {},
          true,
        );
        const groupBins = Object.fromEntries(
          Object.keys(entries).map((name) => [name, bins[name]]),
        );
        for (const [name, source] of Object.entries(entries)) {
          if (owners.has(name))
            throw new Error(`Package bin "${name}" matches multiple configurations`);
          owners.set(name, index);
          const destination = destinationFor(root, bins[name]);
          if (options.emptyOutDir && outputRoot &&
              (destination === outputRoot || !withinRoot(outputRoot, destination)))
            throw new Error(`Bin "${name}" is outside emptyOutDir target: ${bins[name]}`);
          if (resolve(source) === destination)
            throw new Error(`Package bin source and destination are identical: ${source}`);
          const previous = destinations.get(destination);
          if (previous && (previous.source !== source || previous.group !== index))
            throw new Error(`Conflicting package bins targeting ${bins[name]}`);
          destinations.set(destination, { source, group: index });
        }
        if (options.emptyOutDir && outputRoot && Object.keys(entries).length)
          cleanup.add(outputRoot);
        const shellEntries = Object.fromEntries(
          Object.entries(entries).filter(([, entry]) => extname(entry) === ".sh"),
        );
        const nodeEntries = Object.fromEntries(
          Object.entries(entries).filter(([, entry]) => extname(entry) !== ".sh"),
        );
        for (const name of Object.keys(shellEntries)) {
          if (extname(groupBins[name]) !== ".sh")
            throw new Error(`Shell CLI "${name}" needs a .sh bin destination`);
        }
        plans.push({
          options,
          bins: groupBins,
          shellEntries,
          builds: standaloneCliBuilds(nodeEntries, options, root, groupBins),
        });
      }
      for (const name of Object.keys(bins)) {
        if (!owners.has(name))
          throw new Error(`No source entry matched package bin "${name}"`);
      }
      // Validate all plans before deleting anything. Clean ancestors only once.
      const cleanRoots = [...cleanup].filter(
        (path) => ![...cleanup].some((other) => other !== path && withinRoot(other, path)),
      );
      for (const directory of cleanRoots) {
        for (const [destination, { source, group }] of destinations) {
          if (withinRoot(directory, source))
            throw new Error(`Cleanup would remove CLI source: ${source}`);
          if (withinRoot(directory, destination) && !configurations[group].emptyOutDir)
            throw new Error(`Cleanup overlaps a configuration with emptyOutDir disabled: ${destination}`);
        }
      }
      for (const directory of cleanRoots)
        await rm(directory, { recursive: true, force: true });

      const completed = new Set<string>();
      for (const plan of plans) {
        for (const { name, config } of plan.builds) {
          const destination = destinationFor(root, plan.bins[name]);
          if (completed.has(destination)) continue;
          await build({ ...config, logLevel: resolvedConfig.logLevel });
          await chmod(destination, 0o755);
          completed.add(destination);
        }
        await copyShellCliEntries(plan.shellEntries, plan.bins, root);
        if (plan.options.validate !== false)
          await validatePackageBins(plan.bins, root);
      }
    },
    generateBundle(_outputOptions, bundle) {
      for (const fileName of Object.keys(bundle)) delete bundle[fileName];
    },
  };
}
