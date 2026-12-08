import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "../fixtures/test.ts";

test("builds with vite build --app", async ({
  project: root,
  manifest,
  viteConfig,
  viteCli,
  expect,
}) => {
  await manifest({
    release: "./dist/bin/release.mjs",
    inspect: "./dist/bin/inspect.mjs",
  });
  await viteConfig({
    outDir: "dist/bin",
    emptyOutDir: true,
    builds: [
      { input: { release: "src/cli/release-cli.ts" } },
      { input: { inspect: "src/tools/inspect-cli.ts" } },
    ],
  });

  viteCli(["build", "--app"]);

  expect(await readFile(join(root, "dist/bin/release.mjs"), "utf8")).toMatch(/^#!/);
  expect(await readFile(join(root, "dist/bin/inspect.mjs"), "utf8")).toMatch(/^#!/);
}, 45_000);
