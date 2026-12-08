import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "../fixtures/test.ts";

test("adds shebang to minified executable", async ({ project: root, manifest, compile, expect }) => {
  await manifest({ inspect: "./dist/bin/inspect.mjs" });
  await compile({
    outDir: "dist/bin",
    emptyOutDir: true,
    builds: [{ input: { inspect: "src/tools/inspect-cli.ts" }, minify: true }],
  });

  const output = join(root, "dist/bin/inspect.mjs");
  const code = await readFile(output, "utf8");
  expect(code).toMatch(/^#!\/usr\/bin\/env node\r?\n/);
  expect(code.match(/^#!/gm)).toHaveLength(1);
  expect(execFileSync(process.execPath, [output], { encoding: "utf8" }).trim()).toBe("inspect CLI");
}, 30_000);
