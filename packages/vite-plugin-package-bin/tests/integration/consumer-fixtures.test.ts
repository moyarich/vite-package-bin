import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "../fixtures/test.ts";

const cases = [
  {
    name: "single command",
    input: { "hello-cli": "src/cli/release-cli.ts" },
    bin: { "hello-cli": "./dist/bin/hello-cli.mjs" },
    commands: { "hello-cli": "release CLI" },
  },
  {
    name: "multiple commands",
    input: {
      toolkit: "src/cli/release-cli.ts",
      "check-dist": "src/tools/inspect-cli.ts",
    },
    bin: {
      toolkit: "./dist/bin/toolkit.mjs",
      "check-dist": "./dist/bin/check-dist.mjs",
    },
    commands: { toolkit: "release CLI", "check-dist": "inspect CLI" },
  },
] satisfies Array<{
  name: string;
  input: Record<string, string>;
  bin: Record<string, string>;
  commands: Record<string, string>;
}>;

for (const { name, input, bin, commands } of cases) {
  test(`builds and runs ${name} from the shared project`, async ({
    project: root, manifest, compile, expect,
  }) => {
    const original = await manifest(bin);
    await compile({ input, outDir: "dist/bin", emptyOutDir: true });
    expect(await readFile(join(root, "package.json"), "utf8")).toBe(original);
    for (const [command, output] of Object.entries(commands)) {
      expect(execFileSync(process.execPath, [join(root, (bin as Record<string, string>)[command])], {
        encoding: "utf8",
      }).trim()).toBe(output);
    }
  }, 30_000);
}
