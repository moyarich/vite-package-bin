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

test("rejects ambiguous names and invalid templates", ({ sources: root }) => {
  writeFileSync(join(root, "src/release.ts"), "export {};");
  assert.throws(() => discoverEntries([
    { root, pattern: "src/*-cli.ts", name: "*-cli" },
    { root, pattern: "src/release.ts" },
  ]), /Duplicate entry "release"/);
  for (const name of ["publish", "*-*", /^(release)-(cli)$/])
    assert.throws(() => discoverEntries({ root, pattern: "src/*.ts", name }), /exactly one capture group/);
});

test("accepts native named regex captures without mutating regex state", ({ sources: root }) => {
  const name = /^(?<name>.+)-cli$/g;
  assert.deepEqual(discoverEntries({ root, pattern: "src/*.ts", name }), {
    release: join(root, "src/release-cli.ts"),
    helper: join(root, "src/helper-cli.ts"),
  });
  assert.equal(name.lastIndex, 0);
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
