import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "../fixtures/test.ts";

test("builds two explicitly named executables", async ({ project: root, manifest, compile, expect }) => {
  const original = await manifest({
    toolkit: "./dist/bin/toolkit.mjs",
    "check-dist": "./dist/bin/check-dist.mjs",
  });
  await compile({
    outDir: "dist/bin",
    emptyOutDir: true,
    builds: [{ input: {
      toolkit: "src/cli/release-cli.ts",
      "check-dist": "src/tools/inspect-cli.ts",
    } }],
  });
  expect(await readFile(join(root, "package.json"), "utf8")).toBe(original);
  expect(execFileSync(process.execPath, [join(root, "dist/bin/toolkit.mjs")], { encoding: "utf8" }).trim()).toBe("release CLI");
  expect(execFileSync(process.execPath, [join(root, "dist/bin/check-dist.mjs")], { encoding: "utf8" }).trim()).toBe("inspect CLI");
}, 30_000);
