import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test as baseTest } from "../fixtures/test.ts";
import { discoverEntries } from "../../src/index.ts";

const test = baseTest.extend("sources", ({ root }) => {
  mkdirSync(join(root, "src"));
  for (const file of [
    "release-cli.ts",
    "publish.ts",
    "helper-cli.ts",
    "cli-doctor-command.ts",
    "repeat-repeat.ts",
  ]) {
    writeFileSync(join(root, "src", file), "export {};");
  }
  return root;
});

test("does not filter or validate manifest commands", ({ sources: root }) => {
  writeFileSync(join(root, "package.json"), JSON.stringify({
    bin: { missing: "dist/missing.mjs" },
  }));
  assert.deepEqual(discoverEntries({ root, pattern: "src/*-cli.ts", name: "*-cli" }), {
    release: join(root, "src/release-cli.ts"),
    helper: join(root, "src/helper-cli.ts"),
  });
  assert.deepEqual(discoverEntries({ root, pattern: "nothing/*.ts" }), {});
});
