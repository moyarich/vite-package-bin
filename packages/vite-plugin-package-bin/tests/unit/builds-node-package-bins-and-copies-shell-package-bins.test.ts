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

import type { UserConfig, ViteBuilder } from "vite";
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
      const configure = typeof plugin.config === "function"
        ? plugin.config : plugin.config?.handler;
      const config = await configure?.call({} as never, { root: "/repo" }, { command: "build", mode: "production" }) as UserConfig;
      await config.builder!.buildApp!({
        environments: config.environments,
        build: mocks.build,
      } as unknown as ViteBuilder);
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

test("builds Node package bins and copies shell package bins", async ({ mocks: { build, chmod, copyFile, mkdir, rm }, runPlugin }) => {
  await runPlugin({
    outDir: "dist/bin",
    emptyOutDir: true,
    builds: [{ input: ["src/release.ts", "src/cli/install.sh"], validate: false }],
  });

  expect(rm).toHaveBeenCalledWith("/repo/dist/bin", {
    recursive: true,
    force: true,
  });
  expect(build).toHaveBeenCalledTimes(1);
  expect(build).toHaveBeenCalledWith(
    expect.objectContaining({
      build: expect.objectContaining({ outDir: "/repo/dist/bin" }),
    }),
  );
  expect(chmod).toHaveBeenCalledWith("/repo/dist/bin/release.mjs", 0o755);
  expect(mkdir).toHaveBeenCalledWith("/repo/dist/bin", { recursive: true });
  expect(copyFile).toHaveBeenCalledWith(
    "/repo/src/cli/install.sh",
    "/repo/dist/bin/install.sh",
  );
  expect(chmod).toHaveBeenCalledWith("/repo/dist/bin/install.sh", 0o755);
});
