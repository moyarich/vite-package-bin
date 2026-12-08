import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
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

test("supports scoped string bin declarations and a single native input path", async ({ project: root, manifest, compile, diagnostics }) => {
  const original = await manifest("./dist/bin/public-api-cli.mjs");
  const source = join(root, "src/public-api-cli.ts");
  await writeFile(source, 'console.log("single CLI");\n');
  await compile({ builds: [{ input: source }] });
  expect(printedManifest(diagnostics)).toEqual({ bin: { "public-api-cli": "./dist/bin/public-api-cli.mjs" } });
  expect(await readFile(join(root, "package.json"), "utf8")).toBe(original);
  expect(execFileSync(process.execPath, [join(root, "dist/bin/public-api-cli.mjs")], { encoding: "utf8" }).trim()).toBe("single CLI");
}, 30_000);
