import { afterEach, beforeEach, expect, test, vi } from "vitest";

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

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "info").mockImplementation(() => {});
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
});

afterEach(() => vi.restoreAllMocks());

test("builds Node package bins and copies shell package bins", async () => {
  const plugin = packageBin({
    input: ["src/release.ts", "src/cli/install.sh"],
    emptyOutDir: true,
    outDir: "dist/bin",
    validate: false,
  });
  const configResolved =
    typeof plugin.configResolved === "function"
      ? plugin.configResolved
      : plugin.configResolved?.handler;
  expect(configResolved).toBeTypeOf("function");
  await configResolved?.call(
    {} as never,
    {
      root: "/repo",
      logLevel: "silent",
    } as ResolvedConfig,
  );

  const buildStart =
    typeof plugin.buildStart === "function"
      ? plugin.buildStart
      : plugin.buildStart?.handler;
  expect(buildStart).toBeTypeOf("function");
  await buildStart?.call({} as never, {} as never);

  expect(rm).toHaveBeenCalledWith("/repo/dist/bin", {
    recursive: true,
    force: true,
  });
  expect(build).toHaveBeenCalledTimes(1);
  expect(build).toHaveBeenCalledWith(
    expect.objectContaining({
      logLevel: "silent",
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

test("does not write an empty coordinator build to Vite's default dist", async () => {
  const plugin = packageBin({
    input: ["src/release.ts", "src/cli/install.sh"],
    emptyOutDir: true,
    outDir: "dist/bin",
    validate: false,
  });
  const config =
    typeof plugin.config === "function"
      ? plugin.config
      : plugin.config?.handler;
  expect(config).toBeTypeOf("function");
  const result = await config?.call({} as never, {} as never, {} as never);
  expect(result).toEqual(
    expect.objectContaining({
      build: expect.objectContaining({ write: false, emptyOutDir: false }),
    }),
  );
});

async function runPlugin(options: Parameters<typeof packageBin>[0]) {
  const plugin = packageBin(options);
  const resolved = typeof plugin.configResolved === "function"
    ? plugin.configResolved : plugin.configResolved?.handler;
  await resolved?.call({} as never, { root: "/repo", logLevel: "silent" } as ResolvedConfig);
  const start = typeof plugin.buildStart === "function"
    ? plugin.buildStart : plugin.buildStart?.handler;
  await start?.call({} as never, {} as never);
}

test("builds multiple configurations with individual settings and one cleanup", async () => {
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

test("rejects duplicate configuration ownership before cleanup", async () => {
  await expect(runPlugin([
    { outDir: "dist/bin", input: "src/release.ts", emptyOutDir: true },
    { outDir: "dist/bin", input: "src/release.ts", emptyOutDir: true },
  ])).rejects.toThrow(/multiple configurations/);
  expect(rm).not.toHaveBeenCalled();
  expect(build).not.toHaveBeenCalled();
});

test("rejects missing explicit input at configuration time", () => {
  expect(() => packageBin({} as never)).toThrow(/requires an explicit input/);
  expect(() => packageBin(undefined as never)).toThrow(/requires an explicit input/);
  expect(() => packageBin([{ input: "src/release.ts" }, {} as never])).toThrow(/requires an explicit input/);
});

test("supports separate output directories and rejects missing commands before cleanup", async () => {
  readFile.mockResolvedValue(JSON.stringify({ bin: {
    release: "dist/bin/release.mjs",
    install: "scripts/bin/install.sh",
  } }));
  await runPlugin([
    { outDir: "dist/bin", input: "src/release.ts", emptyOutDir: true, validate: false },
    { outDir: "scripts/bin", input: "src/cli/install.sh", emptyOutDir: true, validate: false },
  ]);
  expect(rm).toHaveBeenCalledTimes(2);
  expect(copyFile).toHaveBeenCalledWith("/repo/src/cli/install.sh", "/repo/scripts/bin/install.sh");
  vi.clearAllMocks();
  await expect(runPlugin([
    { outDir: "dist/bin", input: "src/release.ts", emptyOutDir: true, validate: false },
    { outDir: "other", input: {}, emptyOutDir: true, validate: false },
  ])).rejects.toThrow(/No source entry matched package bin "install"/);
  expect(rm).not.toHaveBeenCalled();
});

test("rejects undeclared explicit inputs before cleanup even with validation disabled", async () => {
  await expect(runPlugin({
    input: { helper: "src/helper.ts" },
    outDir: "dist/bin",
    emptyOutDir: true,
    validate: false,
  })).rejects.toThrow(/not declared in package.json#bin/);
  expect(rm).not.toHaveBeenCalled();
});

test("rejects missing declared commands collectively", async () => {
  await expect(runPlugin({ input: "src/release.ts", validate: false }))
    .rejects.toThrow(/No source entry matched package bin "install"/);
  expect(build).not.toHaveBeenCalled();
});

test("requires a nonempty manifest bin", async () => {
  readFile.mockResolvedValue(JSON.stringify({ name: "example" }));
  await expect(runPlugin({ input: ["src/release.ts"], validate: false }))
    .rejects.toThrow(/package.json#bin must declare/);
  expect(build).not.toHaveBeenCalled();
});

test("accepts native path arrays and basename-derived names", async () => {
  await runPlugin({ input: ["src/release.ts", "src/cli/install.sh"], validate: false });
  expect(build).toHaveBeenCalledTimes(1);
  expect(copyFile).toHaveBeenCalledTimes(1);
});

function expectedManifest() {
  const calls = vi.mocked(console.info).mock.calls;
  expect(calls).toHaveLength(1);
  const message = String(calls[0][0]);
  return JSON.parse(message.slice(message.indexOf("\n") + 1));
}

test("prints expected manifest even on successful builds", async () => {
  await runPlugin({ input: ["src/release.ts", "src/cli/install.sh"], validate: false });
  expect(expectedManifest()).toEqual({ bin: {
    install: "./dist/bin/install.sh",
    release: "./dist/bin/release.mjs",
  } });
});

test("prints combined manifest suggestions before out-of-sync failure", async () => {
  readFile.mockResolvedValue(JSON.stringify({ bin: {
    release: "./dist/bin/custom.cjs",
    obsolete: "./bin/obsolete.mjs",
  } }));
  await expect(runPlugin([
    { input: "src/release.ts", outDir: "dist/bin", emptyOutDir: true },
    { input: "src/cli/install.sh", outDir: "scripts/bin", emptyOutDir: true },
  ])).rejects.toThrow(/not declared/);
  expect(expectedManifest()).toEqual({ bin: {
    install: "./scripts/bin/install.sh",
    release: "./dist/bin/custom.cjs",
  } });
  expect(rm).not.toHaveBeenCalled();
});

test("prints defaults when the manifest has no bin declaration", async () => {
  readFile.mockResolvedValue(JSON.stringify({ name: "example" }));
  await expect(runPlugin({ input: ["src/release.ts", "src/cli/install.sh"] }))
    .rejects.toThrow(/package.json#bin must declare/);
  expect(expectedManifest()).toEqual({ bin: {
    install: "./bin/install.sh",
    release: "./bin/release.mjs",
  } });
});

test("prints a corrected destination for an invalid extension", async () => {
  readFile.mockResolvedValue(JSON.stringify({ bin: { release: "./dist/bin/release.txt" } }));
  await expect(runPlugin({ input: "src/release.ts", outDir: "dist/bin" }))
    .rejects.toThrow(/needs a/);
  expect(expectedManifest()).toEqual({ bin: { release: "./dist/bin/release.mjs" } });
});
