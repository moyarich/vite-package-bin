import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "../fixtures/test.ts";

test("builds one explicitly named executable", async ({ project: root, manifest, compile, expect }) => {
  const original = await manifest({ "hello-cli": "./dist/bin/hello-cli.mjs" });
  await compile({
    outDir: "dist/bin",
    emptyOutDir: true,
    builds: [{ input: { "hello-cli": "src/cli/release-cli.ts" } }],
  });
  expect(await readFile(join(root, "package.json"), "utf8")).toBe(original);
  expect(execFileSync(process.execPath, [join(root, "dist/bin/hello-cli.mjs")], { encoding: "utf8" }).trim()).toBe("release CLI");
}, 30_000);
