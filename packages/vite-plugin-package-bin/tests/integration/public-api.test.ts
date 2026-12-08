import { execFileSync } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { build } from "vite";
import { expect, type MockInstance } from "vitest";
import { test as baseTest } from "../fixtures/test.ts";
import {
  discoverEntries,
  type PackageBinOptions,
} from "../../src/index.ts";

const bins = {
  release: "./dist/bin/release.mjs",
  inspect: "./dist/tools/inspect.cjs",
};

const test = baseTest.extend("project", async ({ root }) => {
  await mkdir(join(root, "src/cli"), { recursive: true });
  await mkdir(join(root, "src/tools"), { recursive: true });
  await writeFile(join(root, "src/cli/release-cli.ts"), 'console.log("release CLI");\n');
  await writeFile(join(root, "src/tools/inspect-cli.ts"), 'console.log("inspect CLI");\n');
  await writeFile(join(root, "src/tools/helper.ts"), 'export const helper = true;\n');
  return root;
});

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

function printedManifest(spy: MockInstance<typeof console.info>) {
  const messages = spy.mock.calls
    .map(([message]) => String(message))
    .filter((message) => message.includes("Expected package.json#bin"));
  expect(messages).toHaveLength(1);
  return JSON.parse(messages[0].slice(messages[0].indexOf("\n") + 1));
}

test("public APIs build multiple commands and npm exposes both installed executables", async ({ project: root, compile, diagnostics, npm }) => {
  const original = await manifest(root, bins);
  await compile(configurations(root));
  expect(printedManifest(diagnostics)).toEqual({ bin: bins });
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
}, 90_000);

test("public discovery maps can be passed directly to native Vite input", async ({ project: root }) => {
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
}, 30_000);

for (const { label, bin, error } of [
  { label: "missing bin", bin: undefined, error: /must declare at least one executable/ },
  { label: "missing command", bin: { release: bins.release }, error: /not declared/ },
  { label: "obsolete command", bin: { ...bins, obsolete: "./dist/obsolete.mjs" }, error: /No source entry matched package bin "obsolete"/ },
]) {
  test(`prints copyable diagnostics and leaves files unchanged for ${label}`, async ({ project: root, compile, diagnostics }) => {
    const original = await manifest(root, bin);
    await mkdir(join(root, "dist/bin"), { recursive: true });
    const sentinel = join(root, "dist/bin/keep.txt");
    await writeFile(sentinel, "keep");
    await expect(compile(configurations(root))).rejects.toThrow(error);
    expect(printedManifest(diagnostics)).toEqual({ bin: {
      release: bins.release,
      inspect: bin && Object.hasOwn(bin, "inspect") ? bins.inspect : "./dist/tools/inspect.mjs",
    } });
    expect(await readFile(join(root, "package.json"), "utf8")).toBe(original);
    expect(await readFile(sentinel, "utf8")).toBe("keep");
  }, 30_000);
}

test("supports scoped string bin declarations and a single native input path", async ({ project: root, compile, diagnostics }) => {
  const original = await manifest(root, "./dist/bin/public-api-cli.mjs");
  const source = join(root, "src/public-api-cli.ts");
  await writeFile(source, 'console.log("single CLI");\n');
  await compile({ input: source });
  expect(printedManifest(diagnostics)).toEqual({ bin: { "public-api-cli": "./dist/bin/public-api-cli.mjs" } });
  expect(await readFile(join(root, "package.json"), "utf8")).toBe(original);
  expect(execFileSync(process.execPath, [join(root, "dist/bin/public-api-cli.mjs")], { encoding: "utf8" }).trim()).toBe("single CLI");
}, 30_000);
