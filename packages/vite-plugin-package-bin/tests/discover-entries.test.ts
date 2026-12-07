import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vitest";
import { discoverEntries } from "../src/index.ts";

function fixture(run: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), "discover-entries-"));
  try {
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
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("discovers mixed object rules without a manifest", () => {
  fixture((root) => {
    assert.deepEqual(discoverEntries([
      { root, pattern: "src/*-cli.ts", name: "[name]-cli" },
      { root, pattern: "src/publish.ts" },
      { root, pattern: "src/cli-*.ts", name: "cli-[name]-command" },
      { root, pattern: "src/repeat*.ts", name: "[name]-[name]" },
    ]), {
      release: join(root, "src/release-cli.ts"),
      helper: join(root, "src/helper-cli.ts"),
      publish: join(root, "src/publish.ts"),
      doctor: join(root, "src/cli-doctor-command.ts"),
      repeat: join(root, "src/repeat-repeat.ts"),
    });
  });
});

test("does not filter or validate manifest commands", () => {
  fixture((root) => {
    writeFileSync(join(root, "package.json"), JSON.stringify({
      bin: { missing: "dist/missing.mjs" },
    }));
    assert.deepEqual(discoverEntries({ root, pattern: "src/*-cli.ts", name: "[name]-cli" }), {
      release: join(root, "src/release-cli.ts"),
      helper: join(root, "src/helper-cli.ts"),
    });
    assert.deepEqual(discoverEntries({ root, pattern: "nothing/*.ts" }), {});
  });
});

test("rejects ambiguous names and invalid templates", () => {
  fixture((root) => {
    writeFileSync(join(root, "src/release.ts"), "export {};");
    assert.throws(() => discoverEntries([
      { root, pattern: "src/*-cli.ts", name: "[name]-cli" },
      { root, pattern: "src/release.ts" },
    ]), /Duplicate entry "release"/);
    for (const name of ["fixed", "{name}"])
      assert.throws(() => discoverEntries({ root, pattern: "src/*.ts", name }), /Source name template/);
  });
});
