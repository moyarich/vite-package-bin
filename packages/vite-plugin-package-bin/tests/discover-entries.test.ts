import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vitest";
import { discoverEntries, discoverCliEntries } from "../src/index.ts";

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

test("discovers named entries with mixed patterns and optional defaults", () => {
  fixture((root) => {
    assert.deepEqual(
      discoverEntries(
        [
          { pattern: "src/*-cli.ts", name: "[name]-cli" },
          "src/publish.ts",
          { pattern: "src/cli-*.ts", name: "cli-[name]-command" },
          { pattern: "src/repeat*.ts", name: "[name]-[name]" },
        ],
        { root },
      ),
      {
        release: join(root, "src/release-cli.ts"),
        helper: join(root, "src/helper-cli.ts"),
        publish: join(root, "src/publish.ts"),
        doctor: join(root, "src/cli-doctor-command.ts"),
        repeat: join(root, "src/repeat-repeat.ts"),
      },
    );
  });
});

test("filters package bins and validates all declared commands across rules", () => {
  fixture((root) => {
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ bin: { release: "dist/release.mjs", publish: "dist/publish.mjs" } }),
    );
    assert.deepEqual(
      discoverEntries(
        [
          { pattern: "src/*-cli.ts", name: "[name]-cli" },
          "src/publish.ts",
        ],
        { root, manifest: "bin" },
      ),
      {
        release: join(root, "src/release-cli.ts"),
        publish: join(root, "src/publish.ts"),
      },
    );
    assert.throws(
      () => discoverEntries("src/*-cli.ts", { root, name: "[name]-cli", manifest: "bin" }),
      /No source entry matched package bin "publish"/,
    );
  });
});

test("supports scoped string bins and detects collisions", () => {
  fixture((root) => {
    writeFileSync(join(root, "package.json"), JSON.stringify({
      name: "@example/release",
      bin: "dist/release.mjs",
    }));
    assert.deepEqual(
      discoverEntries("src/*-cli.ts", { root, name: "[name]-cli", manifest: "bin" }),
      { release: join(root, "src/release-cli.ts") },
    );
    writeFileSync(join(root, "src/release.ts"), "export {};");
    assert.throws(
      () => discoverEntries([
        { pattern: "src/*-cli.ts", name: "[name]-cli" },
        "src/release.ts",
      ], { root }),
      /Duplicate entry "release"/,
    );
    assert.throws(
      () => discoverEntries("src/*.ts", { root, name: "fixed" }),
      /Source name template/,
    );
    assert.throws(
      () => discoverEntries("src/*.ts", { root, name: "{name}" }),
      /Source name template/,
    );
  });
});

test("standalone and package bin discovery resolve the same sources", async () => {
  const root = mkdtempSync(join(tmpdir(), "discover-parity-"));
  try {
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "src/release-cli.ts"), "export {};");
    writeFileSync(join(root, "src/publish.ts"), "export {};");
    writeFileSync(join(root, "src/helper-cli.ts"), "export {};");
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ bin: { release: "bin/release.mjs", publish: "bin/publish.mjs" } }),
    );
    const rules = [
      { pattern: "src/*-cli.ts", name: "[name]-cli" },
      { pattern: "src/publish.ts" },
    ];
    assert.deepEqual(
      await discoverCliEntries(rules, root),
      discoverEntries(rules, { root, manifest: "bin" }),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
