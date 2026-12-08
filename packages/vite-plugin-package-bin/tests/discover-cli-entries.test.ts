import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vitest";
import { discoverEntries } from "../src/discoverEntries.ts";
import { resolvePackageBinInput } from "../src/packageBin.ts";

test("explicit discovery selects sources independently of manifest output paths", async () => {
  const root = await mkdtemp(join(tmpdir(), "package-bin-"));
  try {
    await mkdir(join(root, "src/cli"), { recursive: true });
    await writeFile(join(root, "src/release.ts"), "export {};");
    await writeFile(join(root, "src/helper.ts"), "export {};");
    await writeFile(join(root, "src/cli/setup.sh"), "#!/bin/sh\n");
    assert.deepEqual(await resolvePackageBinInput(discoverEntries([
      { root, pattern: "src/release.ts" },
      { root, pattern: "src/cli/*.sh" },
    ]), root, {
      release: "dist/tools/custom.cjs",
      setup: "scripts/setup.sh",
    }), {
      release: join(root, "src/release.ts"),
      setup: join(root, "src/cli/setup.sh"),
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
