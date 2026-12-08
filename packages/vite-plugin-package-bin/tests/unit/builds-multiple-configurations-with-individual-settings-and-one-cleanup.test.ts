import { expect, test as baseTest, vi } from "vitest";

const { build, chmod, copyFile, mkdir, readFile, rm } = vi.hoisted(
  () => ({
    build: vi.fn(),
    chmod: vi.fn(),
    copyFile: vi.fn(),
    mkdir: vi.fn(),
    readFile: vi.fn(),
    rm: vi.fn(),
  }),
);

vi.mock("node:fs/promises", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:fs/promises")>()),
  chmod,
  copyFile,
  mkdir,
  readFile,
  rm,
  stat: async () => ({ isFile: () => true }),
}));

vi.mock("vite", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vite")>()),
  build,
}));

import type { ResolvedConfig } from "vite";
import { packageBin } from "../../src/packageBin.ts";

const test = baseTest
  .extend("mocks", ({}, { onCleanup }) => {
    vi.resetAllMocks();
    const diagnostics = vi.spyOn(console, "info").mockImplementation(() => {});
    onCleanup(() => { diagnostics.mockRestore(); });
    readFile.mockImplementation(async (path: unknown) => {
      const value = String(path);
      if (value.endsWith("package.json")) {
        return JSON.stringify({
          bin: {
            release: "./dist/bin/release.mjs",
            install: "./dist/bin/install.sh",
          },
        });
      }
      if (value.endsWith("src/release.ts")) {
        return "#!/usr/bin/env node\nconsole.log('release');\n";
      }
      throw new Error(`Unexpected read: ${value}`);
    });
    build.mockResolvedValue({});
    copyFile.mockResolvedValue(undefined);
    mkdir.mockResolvedValue(undefined);
    rm.mockResolvedValue(undefined);
    return { build, chmod, copyFile, mkdir, readFile, rm, diagnostics };
  })
  .extend("runPlugin", ({ mocks }) => {
    // Resolve the mock fixture before invoking plugin hooks.
    void mocks;
    return async function(options: Parameters<typeof packageBin>[0]) {
      const plugin = packageBin(options);
      const resolved = typeof plugin.configResolved === "function"
        ? plugin.configResolved : plugin.configResolved?.handler;
      await resolved?.call({} as never, { root: "/repo", logLevel: "silent" } as ResolvedConfig);
      const start = typeof plugin.buildStart === "function"
        ? plugin.buildStart : plugin.buildStart?.handler;
      await start?.call({} as never, {} as never);
    };
  })
  .extend("expectedManifest", ({ mocks }) => {
    return () => {
      const calls = mocks.diagnostics.mock.calls;
      expect(calls).toHaveLength(1);
      const message = String(calls[0][0]);
      return JSON.parse(message.slice(message.indexOf("\n") + 1));
    };
  });

test("builds multiple configurations with individual settings and one cleanup", async ({ mocks: { build, copyFile, rm }, runPlugin }) => {
  await runPlugin([
    { outDir: "dist/bin", input: { release: "src/release.ts" }, emptyOutDir: true, target: "node22", validate: false },
    { outDir: "dist/bin", input: { install: "src/cli/install.sh" }, emptyOutDir: true, validate: false },
  ]);
  expect(rm).toHaveBeenCalledTimes(1);
  expect(build).toHaveBeenCalledWith(expect.objectContaining({
    build: expect.objectContaining({ target: "node22" }),
  }));
  expect(copyFile).toHaveBeenCalledTimes(1);
});
