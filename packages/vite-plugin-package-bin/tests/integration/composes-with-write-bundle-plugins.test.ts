import { copyFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "vite";
import { packageBin } from "../../src/index.ts";
import { test } from "../fixtures/test.ts";

test("runs companion writeBundle hooks after executable builds", async ({ project: root, manifest, expect }) => {
  await manifest({
    release: "./dist/bin/release.mjs",
    inspect: "./dist/bin/inspect.mjs",
  });
  let calls = 0;
  await build({
    root,
    configFile: false,
    logLevel: "silent",
    plugins: [
      packageBin({
        outDir: "dist",
        emptyOutDir: true,
        builds: [
          { input: { release: "src/cli/release-cli.ts" } },
          { input: { inspect: "src/tools/inspect-cli.ts" } },
        ],
      }),
      {
        name: "copy-runtime-asset",
        async writeBundle(output) {
          calls++;
          expect(output.dir).toBe(join(root, "dist"));
          expect(await readFile(join(root, "dist/bin/release.mjs"), "utf8")).toMatch(/^#!/);
          expect(await readFile(join(root, "dist/bin/inspect.mjs"), "utf8")).toMatch(/^#!/);
          await copyFile(join(root, "package.json"), join(root, "dist/manifest.json"));
        },
      },
    ],
  });
  expect(calls).toBe(1);
  expect(await readFile(join(root, "dist/manifest.json"), "utf8")).toBe(await readFile(join(root, "package.json"), "utf8"));
}, 30_000);
