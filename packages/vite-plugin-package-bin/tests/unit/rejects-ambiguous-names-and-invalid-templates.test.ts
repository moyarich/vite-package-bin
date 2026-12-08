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

test("rejects ambiguous names and invalid templates", ({ sources: root }) => {
  writeFileSync(join(root, "src/release.ts"), "export {};");
  assert.throws(() => discoverEntries([
    { root, pattern: "src/*-cli.ts", name: "*-cli" },
    { root, pattern: "src/release.ts" },
  ]), /Duplicate entry "release"/);
  for (const name of ["publish", "*-*", /^(release)-(cli)$/])
    assert.throws(() => discoverEntries({ root, pattern: "src/*.ts", name }), /exactly one capture group/);
});
