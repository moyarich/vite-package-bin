import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vitest";
import { discoverCliEntries } from "../src/packageBin.ts";

test("finds managed bins across multiple source locations", async () => {
  const root = await mkdtemp(join(tmpdir(), "package-bin-"));
  try {
    await mkdir(join(root, "src/release"), { recursive: true });
    await mkdir(join(root, "scripts/diagnostics"), { recursive: true });
    await writeFile(join(root, "src/release/release.ts"), "export {};");
    await writeFile(join(root, "scripts/diagnostics/doctor.ts"), "export {};");
    const entries = await discoverCliEntries(
      [{ pattern: "src/**/*.ts" }, { pattern: "scripts/**/*.ts" }],
      root,
      { release: "./bin/release.mjs", doctor: "./bin/doctor.mjs" },
    );
    assert.deepEqual(
      new Set(Object.keys(entries)),
      new Set(["doctor", "release"]),
    );
    assert.equal(entries.release, join(root, "src/release/release.ts"));
    assert.equal(entries.doctor, join(root, "scripts/diagnostics/doctor.ts"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("ignores source files that are not managed package bins", async () => {
  const root = await mkdtemp(join(tmpdir(), "package-bin-"));
  try {
    await mkdir(join(root, "src"), { recursive: true });
    await writeFile(join(root, "src/release.ts"), "export {};");
    await writeFile(join(root, "src/helper.ts"), "export {};");
    const entries = await discoverCliEntries({ pattern: "src/**/*.ts" }, root, {
      release: "./bin/release.mjs",
    });
    assert.deepEqual(Object.keys(entries), ["release"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("discovers CLI sources using a name template and normalized bin paths", async () => {
  const root = await mkdtemp(join(tmpdir(), "package-bin-"));
  try {
    await mkdir(join(root, "src"), { recursive: true });
    await writeFile(join(root, "src/release-cli.ts"), "export {};");
    await writeFile(join(root, "src/release.ts"), "export {};");
    const entries = await discoverCliEntries(
      { pattern: "src/**/*-cli.ts", name: "[name]-cli" },
      root,
      { release: "dist/bin/release.mjs" },
      "./dist/bin/[name].mjs",
    );
    assert.deepEqual(entries, { release: join(root, "src/release-cli.ts") });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("matches prefix, suffix and repeated name templates literally", async () => {
  const root = await mkdtemp(join(tmpdir(), "package-bin-"));
  try {
    await mkdir(join(root, "src"), { recursive: true });
    await writeFile(join(root, "src/cli-release-command.ts"), "export {};");
    await writeFile(join(root, "src/doctor.command.ts"), "export {};");
    await writeFile(join(root, "src/a$&-a$&.ts"), "export {};");
    const entries = await discoverCliEntries(
      [
        { pattern: "src/**/*.ts", name: "cli-[name]-command" },
        { pattern: "src/**/*.ts", name: "[name].command" },
        { pattern: "src/**/*.ts", name: "[name]-[name]" },
      ],
      root,
      {
        release: "./bin/release.mjs",
        doctor: "./bin/doctor.mjs",
        "a$&": "./bin/a$&.mjs",
      },
    );
    assert.deepEqual(entries, {
      release: join(root, "src/cli-release-command.ts"),
      doctor: join(root, "src/doctor.command.ts"),
      "a$&": join(root, "src/a$&-a$&.ts"),
    });
    await assert.rejects(
      () =>
        discoverCliEntries({ pattern: "src/**/*.ts", name: "fixed" }, root, {
          release: "./bin/release.mjs",
        }),
      /Source name template must include/i,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("combines named and default discovery rules with shell bins", async () => {
  const root = await mkdtemp(join(tmpdir(), "package-bin-"));
  try {
    await mkdir(join(root, "src"), { recursive: true });
    await mkdir(join(root, "scripts"), { recursive: true });
    await writeFile(join(root, "src/release-cli.ts"), "export {};");
    await writeFile(join(root, "src/publish.ts"), "export {};");
    await writeFile(join(root, "scripts/setup.sh"), "#!/bin/sh\n");
    const entries = await discoverCliEntries(
      [
        { pattern: "src/**/*-cli.ts", name: "[name]-cli" },
        { pattern: "src/**/*.ts" },
        { pattern: "scripts/**/*.sh", bin: "./dist/bin/[name].sh" },
      ],
      root,
      {
        release: "dist/bin/release.mjs",
        publish: "dist/bin/publish.mjs",
        setup: "dist/bin/setup.sh",
      },
      "./dist/bin/[name].mjs",
    );
    assert.deepEqual(entries, {
      release: join(root, "src/release-cli.ts"),
      publish: join(root, "src/publish.ts"),
      setup: join(root, "scripts/setup.sh"),
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("explicit sources override both named and default discovery rules", async () => {
  const root = await mkdtemp(join(tmpdir(), "package-bin-"));
  try {
    await mkdir(join(root, "src"), { recursive: true });
    await writeFile(join(root, "src/release-cli.ts"), "export {};");
    await writeFile(join(root, "src/release.ts"), "export {};");
    await writeFile(join(root, "src/publish.ts"), "export {};");
    await writeFile(join(root, "src/main.ts"), "export {};");
    const rules = [
      { pattern: "src/**/*-cli.ts", name: "[name]-cli" },
      { pattern: "src/**/*.ts" },
    ];
    const bins = {
      release: "./bin/release.mjs",
      publish: "./bin/publish.mjs",
    };

    await assert.rejects(
      () => discoverCliEntries(rules, root, bins),
      /Package bin source collision for "release"/,
    );

    const entries = await discoverCliEntries(
      rules,
      root,
      bins,
      "./bin/[name].mjs",
      { release: "src/main.ts" },
    );
    assert.deepEqual(entries, {
      release: join(root, "src/main.ts"),
      publish: join(root, "src/publish.ts"),
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("shares Vite-style naming with standalone discovery and checks destinations", async () => {
  const root = await mkdtemp(join(tmpdir(), "package-bin-"));
  try {
    await mkdir(join(root, "src/release-cli.ts"), { recursive: true });
    await mkdir(join(root, "scripts"), { recursive: true });
    await writeFile(join(root, "scripts/release-cli.ts"), "export {};");
    await writeFile(join(root, "scripts/release-cli.sh"), "#!/bin/sh\n");
    const bins = { release: "dist/release.mjs" };
    const entries = await discoverCliEntries(
      [
        { pattern: "src/**/*.ts", name: "[name]-cli", bin: "dist/[name].mjs" },
        { pattern: "scripts/**/*.ts", name: "[name]-cli", bin: "dist/[name].mjs" },
        { pattern: "scripts/**/*.sh", name: "[name]-cli", bin: "dist/[name].sh" },
      ],
      root,
      bins,
    );
    assert.deepEqual(entries, {
      release: join(root, "scripts/release-cli.ts"),
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("rejects legacy destination placeholders", async () => {
  await assert.rejects(
    () =>
      discoverCliEntries(
        { pattern: "src/**/*.ts", bin: "./bin/{name}.mjs" },
        process.cwd(),
        { release: "./bin/release.mjs" },
      ),
    /Bin destination templates use/,
  );
});
