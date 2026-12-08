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

test("accepts native named regex captures without mutating regex state", ({ sources: root }) => {
  const name = /^(?<name>.+)-cli$/g;
  assert.deepEqual(discoverEntries({ root, pattern: "src/*.ts", name }), {
    release: join(root, "src/release-cli.ts"),
    helper: join(root, "src/helper-cli.ts"),
  });
  assert.equal(name.lastIndex, 0);
});
