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

test("discovers mixed object rules without a manifest", ({ sources: root }) => {
  assert.deepEqual(discoverEntries([
    { root, pattern: "src/*-cli.ts", name: "*-cli" },
    { root, pattern: "src/publish.ts" },
    { root, pattern: "src/cli-*.ts", name: "cli-*-command" },
    { root, pattern: "src/repeat*.ts", name: /^(\w+)-\1$/ },
  ]), {
    release: join(root, "src/release-cli.ts"),
    helper: join(root, "src/helper-cli.ts"),
    publish: join(root, "src/publish.ts"),
    doctor: join(root, "src/cli-doctor-command.ts"),
    repeat: join(root, "src/repeat-repeat.ts"),
  });
});
