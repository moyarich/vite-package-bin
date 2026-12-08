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

import type { EnvironmentOptions, InlineConfig, Plugin, ViteBuilder } from "vite";
import {
  normalizePackageBins,
  type PackageBins,
} from "./discovery.ts";

export interface PackageBinBuildOptions {
  input: string | string[] | Record<string, string>;
  target?: string;
  sourcemap?: boolean;
  minify?: boolean;
  external?: Array<string | RegExp>;
  /** Validate every declared bin entry after building (default: true). */
  validate?: boolean;
}

export interface PackageBinOptions {
  /** Shared output directory; manifest destinations must be within it when set. */
  outDir?: string;
  /** Clean the shared directory once before any build (default: false). */
  emptyOutDir?: boolean;
  builds: PackageBinBuildOptions[];
}

export interface StandaloneCliBuild {
  name: string;
  config: InlineConfig;
}

const managedBinExtensions = new Set([".js", ".mjs", ".cjs", ".sh"]);

export async function readManagedPackageBins(
  root: string,
): Promise<PackageBins> {
  return normalizePackageBins(
    JSON.parse(await readFile(resolve(root, "package.json"), "utf8")) as
      Parameters<typeof normalizePackageBins>[0],
  );
}

function inputMappings(input: PackageBinBuildOptions["input"]) {
  if (input == null)
    throw new Error("packageBin requires an explicit input");
  return typeof input === "string" || Array.isArray(input)
    ? (typeof input === "string" ? [input] : input).map(
        (source) => [basename(source, extname(source)), source] as const,
      )
    : Object.entries(input);
}

/** Preserve valid manifest destinations; suggest defaults for missing or invalid ones. */
function expectedPackageBins(
  options: PackageBinOptions,
  bins: PackageBins,
  root: string,
): PackageBins {
  const expected = new Map<string, string>();
  for (const configuration of options.builds) {
    const outputRoot = resolve(root, options.outDir ?? "bin");
    for (const [name, source] of inputMappings(configuration.input)) {
      if (expected.has(name)) continue;
      const shell = extname(source) === ".sh";
      const declared = Object.hasOwn(bins, name) ? bins[name] : undefined;
      const destination = typeof declared === "string" ? resolve(root, declared) : undefined;
      const scoped = options.outDir;
      const valid = destination && destination !== resolve(root) &&
        withinRoot(root, destination) && destination !== resolve(root, source) &&
        (shell ? extname(destination) === ".sh" : [".js", ".mjs", ".cjs"].includes(extname(destination))) &&
        (!scoped || (destination !== outputRoot && withinRoot(outputRoot, destination)));
      const suggestion = resolve(outputRoot, name + (shell ? ".sh" : ".mjs"));
      expected.set(name, valid ? declared! : "./" + relative(root, suggestion).split(sep).join("/"));
    }
  }
  return Object.fromEntries([...expected].sort(([a], [b]) => a.localeCompare(b)));
}

function printExpectedPackageBins(
  options: PackageBinOptions,
  bins: PackageBins,
  root: string,
): void {
  console.info(
    "[vite-plugin-package-bin] Expected package.json#bin (suggested paths for missing or invalid declarations):\n" +
      JSON.stringify({ bin: expectedPackageBins(options, bins, root) }, null, 2),
  );
}

/** Resolve explicit native Vite inputs against the package manifest. */
export async function resolvePackageBinInput(
  input: PackageBinBuildOptions["input"],
  root: string,
  bins: PackageBins,
): Promise<Record<string, string>> {
  const entries = new Map<string, string>();
  function add(name: string, source: string) {
    const previous = entries.get(name);
    if (previous && previous !== source)
      throw new Error(`Package bin source collision for "${name}": ${previous}, ${source}. Narrow discovery with discoverEntries({ pattern: "src/cli/**/*.ts" }).`);
    entries.set(name, source);
  }
  const mappings = inputMappings(input);
  for (const [name, source] of mappings) {
    if (!Object.hasOwn(bins, name))
      throw new Error(`Input "${name}" is not declared in package.json#bin`);
    const path = resolve(root, source);
    if (!withinRoot(root, path))
      throw new Error(`Source path escapes package root: ${source}`);
    if (!(await stat(path).catch(() => null))?.isFile())
      throw new Error(`CLI source not found: ${source}`);
    add(name, path);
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
  options: Omit<PackageBinBuildOptions, "input"> & { outDir?: string } = {},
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
          rolldownOptions: {
            external: [/^node:/, ...external],
            output: {
              async postBanner() {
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
export function packageBin(options: PackageBinOptions): Plugin {
  const configurations = options?.builds;
  if (!Array.isArray(configurations) || !configurations.length)
    throw new Error("packageBin requires at least one build in builds");
  if (configurations.some((configuration) => configuration?.input == null))
    throw new Error("packageBin requires an explicit input in every configuration");

  const virtualEntry = "\0vite-plugin-package-bin";
  return {
    name: "vite-plugin-package-bin",
    enforce: "pre",
    apply: "build",
    async config(config) {
      const root = resolve(config.root ?? process.cwd());
      let bins: PackageBins;
      try {
        bins = await readManagedPackageBins(root);
      } catch (error) {
        printExpectedPackageBins(options, {}, root);
        throw error;
      }
      printExpectedPackageBins(options, bins, root);
      if (!Object.keys(bins).length)
        throw new Error("package.json#bin must declare at least one executable");

      const owners = new Map<string, number>();
      const destinations = new Map<string, { source: string; group: number }>();
      const outputRoot = options.outDir
        ? destinationFor(root, options.outDir)
        : undefined;
      if (options.emptyOutDir && !outputRoot)
        throw new Error("emptyOutDir requires an explicit outDir");
      const plans: Array<{
        options: PackageBinBuildOptions;
        bins: PackageBins;
        shellEntries: Record<string, string>;
        builds: StandaloneCliBuild[];
      }> = [];
      for (const [index, configuration] of configurations.entries()) {
        const entries = await resolvePackageBinInput(configuration.input, root, bins);
        const groupBins = Object.fromEntries(
          Object.keys(entries).map((name) => [name, bins[name]]),
        );
        for (const [name, source] of Object.entries(entries)) {
          if (owners.has(name))
            throw new Error(`Package bin "${name}" matches multiple configurations`);
          owners.set(name, index);
          const destination = destinationFor(root, bins[name]);
          if (outputRoot &&
              (destination === outputRoot || !withinRoot(outputRoot, destination)))
            throw new Error(`Bin "${name}" is outside outDir target: ${bins[name]}`);
          if (resolve(source) === destination)
            throw new Error(`Package bin source and destination are identical: ${source}`);
          const previous = destinations.get(destination);
          if (previous && (previous.source !== source || previous.group !== index))
            throw new Error(`Conflicting package bins targeting ${bins[name]}`);
          destinations.set(destination, { source, group: index });
        }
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
          options: configuration,
          bins: groupBins,
          shellEntries,
          builds: standaloneCliBuilds(nodeEntries, configuration, root, groupBins),
        });
      }
      for (const name of Object.keys(bins)) {
        if (!owners.has(name))
          throw new Error(`No source entry matched package bin "${name}"`);
      }

      if (options.emptyOutDir && outputRoot) {
        for (const { source } of destinations.values()) {
          if (withinRoot(outputRoot, source))
            throw new Error(`Cleanup would remove CLI source: ${source}`);
        }
      }

      // Use a common output directory so every environment has the same
      // package-level asset boundary. Manifest paths remain authoritative.
      let sharedOutDir = outputRoot ?? dirname(destinations.keys().next().value!);
      for (const destination of destinations.keys()) {
        while (!withinRoot(sharedOutDir, destination))
          sharedOutDir = dirname(sharedOutDir);
      }

      const environments: Record<string, EnvironmentOptions> = {};
      const configuredEnvironments = Object.keys(config.environments ?? {});
      const occupied = new Set(configuredEnvironments);
      function nextEnvironment() {
        if (!occupied.has("client")) {
          occupied.add("client");
          return "client";
        }
        let index = 1;
        while (occupied.has(`packageBin${index}`)) index++;
        const name = `packageBin${index}`;
        occupied.add(name);
        return name;
      }
      const jobs: Array<{ environment: string; destination: string }> = [];
      const seen = new Set<string>();
      for (const plan of plans) {
        for (const { name, config: cli } of plan.builds) {
          const destination = destinationFor(root, plan.bins[name]);
          if (seen.has(destination)) continue;
          seen.add(destination);
          const environment = nextEnvironment();
          const build = cli.build!;
          const output = build.rolldownOptions!.output;
          if (!output || Array.isArray(output))
            throw new Error("Expected one executable output");
          const filename = relative(sharedOutDir, destination).split(sep).join("/");
          environments[environment] = {
            consumer: "server",
            resolve: { noExternal: true },
            build: {
              ...build,
              outDir: sharedOutDir,
              emptyOutDir: false,
              emitAssets: true,
              rolldownOptions: {
                ...build.rolldownOptions,
                output: { ...output, entryFileNames: filename },
              },
            },
          };
          jobs.push({ environment, destination });
        }
      }
      const shellOnly = jobs.length === 0;
      if (shellOnly && !configuredEnvironments.length) {
        environments.client = {
          consumer: "server",
          build: {
            outDir: sharedOutDir,
            emptyOutDir: false,
            rolldownOptions: { input: virtualEntry },
          },
        };
      }

      return {
        build: { outDir: sharedOutDir, emptyOutDir: false },
        environments,
        builder: {
          sharedConfigBuild: true,
          async buildApp(builder: ViteBuilder) {
            if (options.emptyOutDir && outputRoot)
              await rm(outputRoot, { recursive: true, force: true });
            for (const plan of plans)
              await copyShellCliEntries(plan.shellEntries, plan.bins, root);
            for (const name of configuredEnvironments)
              await builder.build(builder.environments[name]);
            for (const { environment, destination } of jobs) {
              await builder.build(builder.environments[environment]);
              await chmod(destination, 0o755);
            }
            if (shellOnly && !configuredEnvironments.length)
              await builder.build(builder.environments.client);
            for (const plan of plans) {
              if (plan.options.validate !== false)
                await validatePackageBins(plan.bins, root);
            }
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
    generateBundle(_outputOptions, bundle) {
      for (const [name, item] of Object.entries(bundle)) {
        if (item.type === "chunk" && item.facadeModuleId === virtualEntry)
          delete bundle[name];
      }
    },
  };
}
