import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createBuilder } from "vite";
import { packageBin } from "../../src/index.ts";
import { test } from "../fixtures/test.ts";

test("preserves user-defined native build environments", async ({ project: root, manifest, expect }) => {
  await manifest({ release: "./dist/bin/release.mjs" });
  await writeFile(join(root, "native.ts"), "export const value = 42;");
  const builder = await createBuilder({
    root,
    configFile: false,
    logLevel: "silent",
    environments: {
      client: {
        consumer: "server",
        build: {
          outDir: "dist",
          emptyOutDir: false,
          rolldownOptions: {
            input: join(root, "native.ts"),
            preserveEntrySignatures: "strict",
            output: { entryFileNames: "native.mjs" },
          },
        },
      },
    },
    plugins: [packageBin({
      outDir: "dist",
      emptyOutDir: true,
      builds: [{ input: { release: "src/cli/release-cli.ts" } }],
    })],
  });
  await builder.buildApp();
  expect(await readFile(join(root, "dist/native.mjs"), "utf8")).toContain("42");
  expect(await readFile(join(root, "dist/bin/release.mjs"), "utf8")).toMatch(/^#!/);
}, 30_000);
