import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "../fixtures/test.ts";
import { resolvePackageBinInput } from "../../src/packageBin.ts";

test("reports source collisions with troubleshooting guidance", async ({ root }) => {
  await mkdir(join(root, "src/cli"), { recursive: true });
  await writeFile(join(root, "src/release.ts"), "export {};");
  await writeFile(join(root, "src/cli/release.ts"), "export {};");
  await assert.rejects(
    () =>
      resolvePackageBinInput(["src/release.ts", "src/cli/release.ts"], root, {
        release: "./bin/release.mjs",
      }),
    (error: Error) => {
      assert.match(
        error.message,
        /Package bin source collision for "release"/,
      );
      assert.match(error.message, /src\/release\.ts/);
      assert.match(error.message, /src\/cli\/release\.ts/);
      assert.match(error.message, /src\/cli\/\*\*\/\*\.ts/);
      return true;
    },
  );
});
