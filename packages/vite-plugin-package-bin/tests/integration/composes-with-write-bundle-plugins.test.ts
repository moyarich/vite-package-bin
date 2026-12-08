import { copyFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { createBuilder } from "vite";
import { packageBin } from "../../src/index.ts";
import { test } from "../fixtures/test.ts";

test("runs companion writeBundle hooks after executable builds", async ({ project: root, manifest, expect }) => {
  await manifest({
    release: "./dist/bin/release.mjs",
    inspect: "./dist/bin/inspect.mjs",
  });
  const transformed = new Set<string>();
  const generated = new Set<string>();
  let calls = 0;
  const builder = await createBuilder({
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
        transform(code, id) {
          if (id.endsWith("-cli.ts")) {
            transformed.add(id);
            return code.replace(" CLI", " transformed CLI");
          }
        },
        generateBundle(_output, bundle) {
          for (const name of Object.keys(bundle)) generated.add(name);
        },
        async writeBundle(output) {
          calls++;
          expect(output.dir).toBe(join(root, "dist"));
          await copyFile(join(root, "package.json"), join(root, "dist/manifest.json"));
        },
      },
    ],
  });
  await builder.buildApp();
  expect(calls).toBe(2);
  expect(transformed.size).toBe(2);
  expect(generated).toEqual(new Set(["bin/release.mjs", "bin/inspect.mjs"]));
  expect(await readFile(join(root, "dist/bin/release.mjs"), "utf8")).toContain("release transformed CLI");
  expect(await readFile(join(root, "dist/bin/inspect.mjs"), "utf8")).toContain("inspect transformed CLI");
  expect(await readFile(join(root, "dist/manifest.json"), "utf8")).toBe(await readFile(join(root, "package.json"), "utf8"));
}, 30_000);
