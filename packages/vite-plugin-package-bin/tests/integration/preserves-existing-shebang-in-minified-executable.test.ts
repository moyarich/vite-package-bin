import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "../fixtures/test.ts";

test("preserves existing shebang in minified executable", async ({ project: root, manifest, compile, expect }) => {
  await manifest({ release: "./dist/bin/release.mjs" });
  await compile({
    outDir: "dist/bin",
    emptyOutDir: true,
    builds: [{ input: { release: "src/cli/release-cli.ts" }, minify: true }],
  });

  const output = join(root, "dist/bin/release.mjs");
  const code = await readFile(output, "utf8");
  expect(code).toMatch(/^#!\/usr\/bin\/env node\r?\n/);
  expect(code.match(/^#!/gm)).toHaveLength(1);
  expect(execFileSync(process.execPath, [output], { encoding: "utf8" }).trim()).toBe("release CLI");
}, 30_000);
