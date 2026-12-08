import assert from "node:assert/strict";
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "../fixtures/test.ts";
import {
  standaloneCliBuilds,
  validatePackageBins,
} from "../../src/packageBin.ts";

test("validation detects missing shebangs and permits valid executable bins", async ({ root }) => {
  await mkdir(join(root, "dist/bin"), { recursive: true });
  const binary = join(root, "dist/bin/tool.mjs");
  await writeFile(binary, "console.log('tool');");
  await chmod(binary, 0o755);
  await assert.rejects(
    () => validatePackageBins({ tool: "./dist/bin/tool.mjs" }, root),
    /no shebang/,
  );
  await writeFile(binary, "#!/usr/bin/env node\nconsole.log('tool');");
  await validatePackageBins({ tool: "./dist/bin/tool.mjs" }, root);
});
