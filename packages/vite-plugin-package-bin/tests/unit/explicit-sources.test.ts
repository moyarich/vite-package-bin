import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "../fixtures/test.ts";
import {
  resolvePackageBinInput,
  standaloneCliBuilds,
} from "../../src/packageBin.ts";

test("explicit mappings use command names rather than source basenames", async ({ root }) => {
  await mkdir(join(root, "src/commands"), { recursive: true });
  await writeFile(join(root, "src/commands/main.ts"), "export {};");
  const entries = await resolvePackageBinInput(
    { "workflows-cli": "src/commands/main.ts" },
    root,
    { "workflows-cli": "./dist/bin/workflows-cli.mjs" },
  );
  assert.equal(entries["workflows-cli"], join(root, "src/commands/main.ts"));
  const builds = standaloneCliBuilds(entries, {}, root, {
    "workflows-cli": "./dist/bin/workflows-cli.mjs",
  });
  assert.equal(builds[0].config.build?.outDir, join(root, "dist/bin"));
  const output = builds[0].config.build?.rolldownOptions?.output;
  assert.ok(output && !Array.isArray(output));
  assert.equal(output.entryFileNames, "workflows-cli.mjs");
  await assert.rejects(
    () =>
      resolvePackageBinInput({ bar: "src/commands/main.ts" }, root, { foo: "./bin/foo.mjs" }),
    /not declared/,
  );
});
