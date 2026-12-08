import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";
import { test as baseTest, vi } from "vitest";
import { packageBin, type PackageBinOptions } from "../../src/index.ts";

export const test = baseTest
  .extend("root", async ({}, { onCleanup }) => {
    const root = await mkdtemp(join(tmpdir(), "package-bin-"));
    onCleanup(() => rm(root, { recursive: true, force: true }));
    return root;
  })
  .extend("compile", ({ root }) => {
    return (options: PackageBinOptions | PackageBinOptions[]) =>
      build({
        root,
        configFile: false,
        logLevel: "silent",
        plugins: [packageBin(options)],
      });
  })
  .extend("diagnostics", ({}, { onCleanup }) => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    onCleanup(() => { spy.mockRestore(); });
    return spy;
  })
  .extend("npm", () => {
    return (cwd: string, args: string[]) => {
      const cli = process.env.npm_execpath;
      if (!cli) throw new Error("Run npm integration tests through npm test");
      const env = {
        ...process.env,
        npm_config_offline: "true",
        npm_config_audit: "false",
        npm_config_fund: "false",
        npm_config_update_notifier: "false",
      };
      return execFileSync(process.execPath, [cli, ...args], {
        cwd, env, encoding: "utf8", timeout: 30_000,
      });
    };
  });
