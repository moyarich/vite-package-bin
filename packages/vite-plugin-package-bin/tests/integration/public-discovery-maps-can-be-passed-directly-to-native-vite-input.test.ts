import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "vite";
import { expect } from "vitest";
import { test } from "../fixtures/test.ts";
import {
  discoverEntries,
} from "../../src/index.ts";

test("public discovery maps can be passed directly to native Vite input", async ({ project: root }) => {
  const input = discoverEntries([
    { root, pattern: "src/cli/**/*-cli.ts", name: "*-cli" },
    { root, pattern: "src/tools/**/*-cli.ts", name: /^(?<name>.+)-cli$/ },
  ]);
  expect(input).toEqual({
    release: join(root, "src/cli/release-cli.ts"),
    inspect: join(root, "src/tools/inspect-cli.ts"),
  });
  await build({
    root,
    configFile: false,
    logLevel: "silent",
    build: {
      ssr: true,
      outDir: "native",
      rolldownOptions: { input, output: { entryFileNames: "[name].mjs" } },
    },
  });
  for (const name of ["release", "inspect"]) {
    expect(execFileSync(process.execPath, [join(root, "native", name + ".mjs")], { encoding: "utf8" }).trim()).toBe(name + " CLI");
  }
}, 30_000);
