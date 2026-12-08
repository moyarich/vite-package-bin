import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, type MockInstance } from "vitest";
import { test } from "../fixtures/test.ts";

function printedManifest(spy: MockInstance<typeof console.info>) {
  const messages = spy.mock.calls
    .map(([message]) => String(message))
    .filter((message) => message.includes("Expected package.json#bin"));
  expect(messages).toHaveLength(1);
  return JSON.parse(messages[0].slice(messages[0].indexOf("\n") + 1));
}

test("rejects missing bin declaration", async ({ project: root, manifest, compile, diagnostics }) => {
  const original = await manifest(undefined);
  await mkdir(join(root, "dist/bin"), { recursive: true });
  const sentinel = join(root, "dist/bin/keep.txt");
  await writeFile(sentinel, "keep");
  await expect(compile([
    { input: { release: "src/cli/release-cli.ts" }, outDir: "dist/bin", emptyOutDir: true },
    { input: { inspect: "src/tools/inspect-cli.ts" }, outDir: "dist/tools", emptyOutDir: true },
  ])).rejects.toThrow(/must declare at least one executable/);
  expect(printedManifest(diagnostics)).toEqual({ bin: {
    release: "./dist/bin/release.mjs",
    inspect: "./dist/tools/inspect.mjs",
  } });
  expect(await readFile(join(root, "package.json"), "utf8")).toBe(original);
  expect(await readFile(sentinel, "utf8")).toBe("keep");
}, 30_000);
