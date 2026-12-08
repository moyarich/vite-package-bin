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

test("uses glob capture semantics for literal and nonmatching filenames", ({ sources: root }) => {
  assert.deepEqual(
    discoverEntries({ root, pattern: "src/*.ts", name: "*.command" }),
    {},
  );
  assert.throws(
    () => discoverEntries({ root, pattern: "src/publish.ts", name: "publish" }),
    /exactly one capture group/,
  );
});
