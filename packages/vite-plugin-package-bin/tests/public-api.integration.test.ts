import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "vite";
import { expect, test, vi } from "vitest";
import {
  discoverEntries,
  packageBin,
  type PackageBinOptions,
} from "../src/index.ts";

const bins = {
  release: "./dist/bin/release.mjs",
  inspect: "./dist/tools/inspect.cjs",
};

async function fixture(run: (root: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), "package-bin-public-"));
  try {
    await mkdir(join(root, "src/cli"), { recursive: true });
    await mkdir(join(root, "src/tools"), { recursive: true });
    await writeFile(join(root, "src/cli/release-cli.ts"), 'console.log("release CLI");\n');
    await writeFile(join(root, "src/tools/inspect-cli.ts"), 'console.log("inspect CLI");\n');
    await writeFile(join(root, "src/tools/helper.ts"), 'export const helper = true;\n');
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function manifest(root: string, bin?: Record<string, string> | string) {
  const text = JSON.stringify({
    name: "@example/public-api-cli",
    version: "1.0.0",
    type: "module",
    files: ["dist"],
    bin,
  }, null, 2);
  await writeFile(join(root, "package.json"), text);
  return text;
}

function configurations(root: string): PackageBinOptions[] {
  return [
    {
      input: discoverEntries({ root, pattern: "src/cli/**/*-cli.ts", name: "*-cli" }),
      outDir: "dist/bin",
      emptyOutDir: true,
      target: "node22",
    },
    {
      input: discoverEntries({ root, pattern: "src/tools/**/*-cli.ts", name: /^(?<name>.+)-cli$/ }),
      outDir: "dist/tools",
      emptyOutDir: true,
      minify: true,
    },
  ];
}

function compile(root: string, options: PackageBinOptions | PackageBinOptions[]) {
  return build({ root, configFile: false, logLevel: "silent", plugins: [packageBin(options)] });
}

function printedManifest(spy: ReturnType<typeof vi.spyOn>) {
  const messages = spy.mock.calls
    .map(([message]) => String(message))
    .filter((message) => message.includes("Expected package.json#bin"));
  expect(messages).toHaveLength(1);
  return JSON.parse(messages[0].slice(messages[0].indexOf("\n") + 1));
}

function npm(cwd: string, args: string[]) {
  const cli = process.env.npm_execpath;
  const env = { ...process.env, npm_config_offline: "true", npm_config_audit: "false", npm_config_fund: "false", npm_config_update_notifier: "false" };
  // npm run test supplies the npm CLI path, avoiding Windows .cmd execution.
  if (!cli) throw new Error("Run this integration test through npm test");
  return execFileSync(process.execPath, [cli, ...args], { cwd, env, encoding: "utf8", timeout: 30_000 });
}

test("public APIs build multiple commands and npm exposes both installed executables", async () => {
  await fixture(async (root) => {
    const original = await manifest(root, bins);
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      await compile(root, configurations(root));
      expect(printedManifest(spy)).toEqual({ bin: bins });
      expect(await readFile(join(root, "package.json"), "utf8")).toBe(original);
      for (const destination of Object.values(bins)) {
        expect(await readFile(join(root, destination), "utf8")).toMatch(/^#!/);
        if (process.platform !== "win32")
          expect((await stat(join(root, destination))).mode & 0o111).not.toBe(0);
      }
      const packed = JSON.parse(npm(root, ["pack", "--json", "--ignore-scripts"])) as Array<{ filename: string }>;
      const consumer = join(root, "consumer");
      await mkdir(consumer);
      await writeFile(join(consumer, "package.json"), JSON.stringify({ name: "local-consumer", version: "1.0.0", private: true }));
      npm(consumer, ["install", "--ignore-scripts", "--no-package-lock", resolve(root, packed[0].filename)]);
      expect(npm(consumer, ["exec", "--offline", "--", "release"]).trim()).toBe("release CLI");
      expect(npm(consumer, ["exec", "--offline", "--", "inspect"]).trim()).toBe("inspect CLI");
    } finally {
      spy.mockRestore();
    }
  });
}, 90_000);

test("public discovery maps can be passed directly to native Vite input", async () => {
  await fixture(async (root) => {
    const input = discoverEntries([
      { root, pattern: "src/cli/**/*-cli.ts", name: "*-cli" },
      { root, pattern: "src/tools/**/*-cli.ts", name: /^(?<name>.+)-cli$/ },
    ]);
    expect(input).toEqual({
      release: join(root, "src/cli/release-cli.ts"),
      inspect: join(root, "src/tools/inspect-cli.ts"),
    });
    await build({
      root,
      configFile: false,
      logLevel: "silent",
      build: {
        ssr: true,
        outDir: "native",
        rolldownOptions: { input, output: { entryFileNames: "[name].mjs" } },
      },
    });
    for (const name of ["release", "inspect"]) {
      expect(execFileSync(process.execPath, [join(root, "native", name + ".mjs")], { encoding: "utf8" }).trim()).toBe(name + " CLI");
    }
  });
}, 30_000);

test.each([
  { label: "missing bin", bin: undefined, error: /must declare at least one executable/ },
  { label: "missing command", bin: { release: bins.release }, error: /not declared/ },
  { label: "obsolete command", bin: { ...bins, obsolete: "./dist/obsolete.mjs" }, error: /No source entry matched package bin "obsolete"/ },
])("prints copyable diagnostics and leaves files unchanged for $label", async ({ bin, error }) => {
  await fixture(async (root) => {
    const original = await manifest(root, bin);
    await mkdir(join(root, "dist/bin"), { recursive: true });
    const sentinel = join(root, "dist/bin/keep.txt");
    await writeFile(sentinel, "keep");
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      await expect(compile(root, configurations(root))).rejects.toThrow(error);
      expect(printedManifest(spy)).toEqual({ bin: {
        release: bins.release,
        inspect: bin && Object.hasOwn(bin, "inspect") ? bins.inspect : "./dist/tools/inspect.mjs",
      } });
      expect(await readFile(join(root, "package.json"), "utf8")).toBe(original);
      expect(await readFile(sentinel, "utf8")).toBe("keep");
    } finally {
      spy.mockRestore();
    }
  });
}, 30_000);

test("supports scoped string bin declarations and a single native input path", async () => {
  await fixture(async (root) => {
    const original = await manifest(root, "./dist/bin/public-api-cli.mjs");
    const source = join(root, "src/public-api-cli.ts");
    await writeFile(source, 'console.log("single CLI");\n');
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      await compile(root, { input: source });
      expect(printedManifest(spy)).toEqual({ bin: { "public-api-cli": "./dist/bin/public-api-cli.mjs" } });
      expect(await readFile(join(root, "package.json"), "utf8")).toBe(original);
      expect(execFileSync(process.execPath, [join(root, "dist/bin/public-api-cli.mjs")], { encoding: "utf8" }).trim()).toBe("single CLI");
    } finally {
      spy.mockRestore();
    }
  });
}, 30_000);
