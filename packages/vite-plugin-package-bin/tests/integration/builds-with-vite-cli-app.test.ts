import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "../fixtures/test.ts";

const require = createRequire(import.meta.url);

test("builds with vite build --app", async ({ project: root, manifest, expect }) => {
  await manifest({ release: "./dist/bin/release.mjs", inspect: "./dist/bin/inspect.mjs" });
  const plugin = pathToFileURL(join(import.meta.dirname, "../../dist/index.mjs")).href;
  await writeFile(join(root, "vite.config.mjs"), `
    import { packageBin } from ${JSON.stringify(plugin)};
    export default {
      plugins: [packageBin({
        outDir: "dist/bin",
        emptyOutDir: true,
        builds: [
          { input: { release: "src/cli/release-cli.ts" } },
          { input: { inspect: "src/tools/inspect-cli.ts" } },
        ],
      })],
    };
  `);
  const vite = join(dirname(require.resolve("vite/package.json")), "bin/vite.js");
  execFileSync(process.execPath, [vite, "build", "--app"], { cwd: root, encoding: "utf8", timeout: 30_000 });
  expect(await readFile(join(root, "dist/bin/release.mjs"), "utf8")).toMatch(/^#!/);
  expect(await readFile(join(root, "dist/bin/inspect.mjs"), "utf8")).toMatch(/^#!/);
}, 45_000);
