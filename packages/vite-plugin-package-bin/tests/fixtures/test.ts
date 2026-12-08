import { execFileSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createBuilder } from "vite";
import { test as baseTest, vi } from "vitest";
import { packageBin, type PackageBinOptions } from "../../src/index.ts";

export const test = baseTest
  .extend("root", async ({}, { onCleanup }) => {
    const root = await mkdtemp(join(tmpdir(), "package-bin-"));
    onCleanup(() => rm(root, { recursive: true, force: true }));
    return root;
  })
  .extend("project", async ({ root }) => {
    await cp(resolve(import.meta.dirname, "project"), root, { recursive: true });
    return root;
  })
  .extend("manifest", ({ project }) => {
    return async (bin: Record<string, string> | string | undefined) => {
      const path = join(project, "package.json");
      const pkg = JSON.parse(await readFile(path, "utf8"));
      const text = JSON.stringify({ ...pkg, bin }, null, 2);
      await writeFile(path, text);
      return text;
    };
  })
  .extend("compile", ({ root }) => {
    return (options: PackageBinOptions) => createBuilder({
        root,
        configFile: false,
        logLevel: "silent",
        plugins: [packageBin(options)],
      }).then((builder) => builder.buildApp());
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
