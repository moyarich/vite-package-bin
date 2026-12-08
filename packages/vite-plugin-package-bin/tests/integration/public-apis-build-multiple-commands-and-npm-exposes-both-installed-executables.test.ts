import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { expect, type MockInstance } from "vitest";
import { test } from "../fixtures/test.ts";
import {
  discoverEntries,
  type PackageBinOptions,
} from "../../src/index.ts";

const bins = {
  release: "./dist/bin/release.mjs",
  inspect: "./dist/tools/inspect.cjs",
};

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

test("public APIs build multiple commands and npm exposes both installed executables", async ({ project: root, manifest, compile, diagnostics, npm }) => {
  const original = await manifest(bins);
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
