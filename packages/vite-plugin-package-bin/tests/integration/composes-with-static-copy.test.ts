import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createBuilder } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";
import { packageBin } from "../../src/index.ts";
import { test } from "../fixtures/test.ts";

test("composes with static copy across executable environments", async ({
  project: root,
  manifest,
  expect,
}) => {
  await manifest({
    release: "./dist/bin/release.mjs",
    inspect: "./dist/bin/inspect.mjs",
  });
  await mkdir(join(root, "schemas"));
  await writeFile(join(root, "schemas/config.json"), '{"type":"object"}\n');

  let copies = 0;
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
      viteStaticCopy({
        targets: [{
          src: "schemas/*.json",
          dest: "schemas",
          rename: { stripBase: true, name: "runtime.json" },
          transform(content) {
            copies++;
            return content;
          },
        }],
      }),
    ],
  });
  await builder.buildApp();

  expect(await readFile(join(root, "dist/bin/release.mjs"), "utf8")).toMatch(/^#!/);
  expect(await readFile(join(root, "dist/bin/inspect.mjs"), "utf8")).toMatch(/^#!/);
  expect(copies).toBe(1);
  expect(await readFile(join(root, "dist/schemas/runtime.json"), "utf8")).toBe('{"type":"object"}\n');
}, 30_000);
