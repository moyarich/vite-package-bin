import { execFileSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "vite";
import { expect, test } from "vitest";
import singleConfig from "./fixtures/single-command/vite.config.ts";
import multiConfig from "./fixtures/multi-command/vite.config.ts";

const fixtures = resolve(import.meta.dirname, "fixtures");

const cases = [
  {
    name: "single-command",
    config: singleConfig,
    commands: { "hello-cli": "Hello from hello-cli" },
  },
  {
    name: "multi-command",
    config: multiConfig,
    commands: { toolkit: "toolkit CLI", "check-dist": "check-dist CLI" },
  },
];

for (const { name, config, commands } of cases) {
  test(`builds and runs the ${name} fixture`, async () => {
    const root = await mkdtemp(join(tmpdir(), "package-bin-"));
    try {
      await cp(join(fixtures, name), root, { recursive: true });
      await build({ ...config, root, configFile: false, logLevel: "silent" });
      const manifest = JSON.parse(
        await readFile(join(root, "package.json"), "utf8"),
      ) as { bin: Record<string, string> };
      expect(Object.keys(manifest.bin).sort()).toEqual(
        Object.keys(commands).sort(),
      );
      for (const [command, output] of Object.entries(commands)) {
        expect(
          execFileSync(process.execPath, [join(root, manifest.bin[command])], {
            encoding: "utf8",
          }).trim(),
        ).toBe(output);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 30_000);
}
